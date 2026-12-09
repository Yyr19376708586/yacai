'use strict';

/**
 * 第三方登录（OAuth 2.0）
 *
 * 四个渠道：Google / LinkedIn / Facebook / 微信（微信开放平台·网站应用）
 *
 * 需要的环境变量（没配的渠道按钮会自动置灰）：
 *   OAUTH_BASE_URL          站点对外地址，如 https://yacai.cc
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 *   LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET
 *   FACEBOOK_APP_ID / FACEBOOK_APP_SECRET
 *   WECHAT_APP_ID / WECHAT_APP_SECRET
 *
 * 回调地址固定为：${OAUTH_BASE_URL}/api/auth/oauth/{provider}/callback
 */

const crypto = require('crypto');
const env = require('./env');

const BASE = (process.env.OAUTH_BASE_URL || ('http://localhost:' + env.port)).replace(/\/+$/, '');

function cfg(id, secret) { return { id: process.env[id] || '', secret: process.env[secret] || '' }; }

function qs(obj) {
  return Object.keys(obj)
    .filter(function (k) { return obj[k] !== undefined && obj[k] !== ''; })
    .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]); })
    .join('&');
}

async function getJson(url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
  if (!res.ok) {
    const msg = (data && (data.error_description || data.error || data.errmsg)) || ('HTTP ' + res.status);
    throw new Error(String(msg));
  }
  return data;
}

async function postForm(url, body) {
  return getJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: qs(body)
  });
}

/* 直接从 id_token（JWT）里读用户信息，避免再请求被墙的 userinfo 接口
   id_token 由 Google 的 token 接口通过 TLS 直接返回，内容可信 */
function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(Buffer.from(pad, 'base64').toString('utf8'));
  } catch (e) {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Google                                                              */
/* ------------------------------------------------------------------ */
const googleCfg = cfg('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET');

const google = {
  label: 'Google',
  column: 'google_id',
  configured: function () { return !!(googleCfg.id && googleCfg.secret); },
  authUrl: function (redirectUri, state) {
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + qs({
      client_id: googleCfg.id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: state,
      prompt: 'select_account'
    });
  },
  profile: async function (code, redirectUri) {
    const token = await postForm('https://oauth2.googleapis.com/token', {
      code: code,
      client_id: googleCfg.id,
      client_secret: googleCfg.secret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    });
    // 优先用 id_token 解析，避免请求国内无法访问的 www.googleapis.com
    let me = decodeJwtPayload(token.id_token);

    // 兜底：没有 id_token 时才去请求 userinfo（海外服务器可用）
    if (!me || !me.sub) {
      me = await getJson('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: 'Bearer ' + token.access_token }
      });
    }

    return { uid: me.sub, name: me.name, email: me.email, avatar: me.picture, emailVerified: me.email_verified === true };
  }
};

/* ------------------------------------------------------------------ */
/* LinkedIn（OpenID Connect）                                          */
/* ------------------------------------------------------------------ */
const liCfg = cfg('LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET');

const linkedin = {
  label: 'LinkedIn',
  column: 'linkedin_id',
  configured: function () { return !!(liCfg.id && liCfg.secret); },
  authUrl: function (redirectUri, state) {
    return 'https://www.linkedin.com/oauth/v2/authorization?' + qs({
      response_type: 'code',
      client_id: liCfg.id,
      redirect_uri: redirectUri,
      state: state,
      scope: 'openid profile email'
    });
  },
  profile: async function (code, redirectUri) {
    const token = await postForm('https://www.linkedin.com/oauth/v2/accessToken', {
      grant_type: 'authorization_code',
      code: code,
      client_id: liCfg.id,
      client_secret: liCfg.secret,
      redirect_uri: redirectUri
    });
    const me = await getJson('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: 'Bearer ' + token.access_token }
    });
    return { uid: me.sub, name: me.name, email: me.email, avatar: me.picture, emailVerified: me.email_verified === true };
  }
};

/* ------------------------------------------------------------------ */
/* Facebook                                                            */
/* ------------------------------------------------------------------ */
const fbCfg = cfg('FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET');

const facebook = {
  label: 'Facebook',
  column: 'facebook_id',
  configured: function () { return !!(fbCfg.id && fbCfg.secret); },
  authUrl: function (redirectUri, state) {
    return 'https://www.facebook.com/v19.0/dialog/oauth?' + qs({
      client_id: fbCfg.id,
      redirect_uri: redirectUri,
      state: state,
      scope: 'email,public_profile'
    });
  },
  profile: async function (code, redirectUri) {
    const token = await getJson('https://graph.facebook.com/v19.0/oauth/access_token?' + qs({
      client_id: fbCfg.id,
      client_secret: fbCfg.secret,
      redirect_uri: redirectUri,
      code: code
    }));
    const me = await getJson('https://graph.facebook.com/v19.0/me?' + qs({
      fields: 'id,name,email,picture.type(large)',
      access_token: token.access_token
    }));
    return {
      uid: me.id,
      name: me.name,
      email: me.email,
      avatar: me.picture && me.picture.data ? me.picture.data.url : null
    };
  }
};

/* ------------------------------------------------------------------ */
/* 微信（开放平台网站应用，扫码登录）                                    */
/* ------------------------------------------------------------------ */
const wxCfg = cfg('WECHAT_APP_ID', 'WECHAT_APP_SECRET');

const wechat = {
  label: '微信',
  column: 'wechat',
  configured: function () { return !!(wxCfg.id && wxCfg.secret); },
  authUrl: function (redirectUri, state) {
    return 'https://open.weixin.qq.com/connect/qrconnect?' + qs({
      appid: wxCfg.id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'snsapi_login',
      state: state
    }) + '#wechat_redirect';
  },
  profile: async function (code) {
    const token = await getJson('https://api.weixin.qq.com/sns/oauth2/access_token?' + qs({
      appid: wxCfg.id,
      secret: wxCfg.secret,
      code: code,
      grant_type: 'authorization_code'
    }));
    if (!token.access_token) throw new Error(token.errmsg || '微信授权失败');

    const me = await getJson('https://api.weixin.qq.com/sns/userinfo?' + qs({
      access_token: token.access_token,
      openid: token.openid,
      lang: 'zh_CN'
    }));
    return {
      uid: me.unionid || me.openid || token.openid,
      name: me.nickname,
      email: null,           // 微信不返回邮箱
      avatar: me.headimgurl
    };
  }
};

/* ------------------------------------------------------------------ */
/* 本地联调用的假渠道（生产环境永远关闭）                                 */
/* ------------------------------------------------------------------ */
const mock = {
  label: '模拟登录',
  column: null,
  configured: function () {
    return env.env !== 'production' && String(process.env.OAUTH_ALLOW_MOCK) === 'true';
  },
  authUrl: function (redirectUri, state) {
    return '/api/auth/oauth/mock/callback?state=' + encodeURIComponent(state) + '&code=mock';
  },
  profile: async function () {
    return {
      uid: 'mock-' + crypto.randomBytes(4).toString('hex'),
      name: 'OAuth 测试用户',
      email: null,
      avatar: null
    };
  }
};

const PROVIDERS = { google: google, linkedin: linkedin, facebook: facebook, wechat: wechat, mock: mock };

function get(name) {
  const p = PROVIDERS[name];
  if (!p) return null;
  if (name === 'mock' && !p.configured()) return null;
  return p;
}

function redirectUri(name) {
  return BASE + '/api/auth/oauth/' + name + '/callback';
}

function availability() {
  const out = {};
  Object.keys(PROVIDERS).forEach(function (k) {
    if (k === 'mock') return;
    out[k] = { label: PROVIDERS[k].label, ready: PROVIDERS[k].configured() };
  });
  return out;
}

module.exports = { get, redirectUri, availability, PROVIDERS, BASE };
