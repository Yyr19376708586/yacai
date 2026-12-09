'use strict';

/**
 * 第三方登录路由
 *
 *   GET /api/auth/oauth/providers           各渠道是否已配置
 *   GET /api/auth/oauth/:provider           跳转到渠道授权页
 *   GET /api/auth/oauth/:provider/callback  渠道回调，换用户并登录
 *
 * 账号规则：
 *   1. 先按渠道 ID 找用户（google_id / linkedin_id / facebook_id / wechat）
 *   2. 找不到但有邮箱，且邮箱已存在 → 视为同一人，补绑
 *   3. 都没有 → 新建用户（随机密码，之后可通过「忘记密码」设密码）
 */

const express = require('express');
const crypto = require('crypto');
const db = require('../config/db');
const settings = require('../utils/settings');
const oauth = require('../config/oauth');
const password = require('../utils/password');
const U = require('../utils/common');
const { ok, fail, wrap } = require('../utils/respond');

const router = express.Router();

/* 站内相对路径，防止开放重定向 */
function safeNext(next) {
  const n = String(next || '');
  if (!n) return '/';
  if (n.charAt(0) !== '/') return '/';
  if (n.indexOf('//') === 0) return '/';
  return n;
}

function failRedirect(res, reason, provider) {
  res.redirect('/login.html?oauth=' + encodeURIComponent(reason) + (provider ? '&p=' + encodeURIComponent(provider) : ''));
}

/* ---------------- 可用渠道 ---------------- */
router.get('/providers', wrap(async function (req, res) {
  const list = oauth.availability();
  // 后台「登录方式」开关：关掉的渠道即使配好了也显示为不可用
  for (const name of Object.keys(list)) {
    const flag = await settings.get('oauth_' + name + '_enabled', '1');
    if (String(flag) === '0') {
      list[name].ready = false;
      list[name].disabled = true;
    }
  }
  ok(res, list);
}));

/* ---------------- 发起授权 ---------------- */
router.get('/:provider', wrap(async function (req, res) {
  const name = req.params.provider;
  const p = oauth.get(name);
  if (!p) return failRedirect(res, 'unsupported', name);
  const enabled = await settings.get('oauth_' + name + '_enabled', '1');
  if (String(enabled) === '0') return failRedirect(res, 'disabled', name);
  if (!p.configured()) return failRedirect(res, 'not_configured', name);

  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauth = {
    state: state,
    provider: name,
    next: safeNext(req.query.next),
    at: Date.now()
  };

  res.redirect(p.authUrl(oauth.redirectUri(name), state));
}));

/* ---------------- 回调 ---------------- */
router.get('/:provider/callback', wrap(async function (req, res) {
  const name = req.params.provider;
  const p = oauth.get(name);
  if (!p) return failRedirect(res, 'unsupported', name);

  const saved = req.session && req.session.oauth;
  if (!saved || saved.provider !== name) return failRedirect(res, 'state', name);
  if (!saved.state || saved.state !== req.query.state) return failRedirect(res, 'state', name);
  if (Date.now() - (saved.at || 0) > 10 * 60 * 1000) return failRedirect(res, 'timeout', name);

  if (req.query.error) return failRedirect(res, 'denied', name);
  if (!req.query.code) return failRedirect(res, 'nocode', name);

  let profile;
  try {
    profile = await p.profile(req.query.code, oauth.redirectUri(name));
  } catch (e) {
    console.error('[oauth] ' + name + ' 换取用户信息失败:', e.message);
    return failRedirect(res, 'provider', name);
  }
  if (!profile || !profile.uid) return failRedirect(res, 'profile', name);

  try {
    const user = await upsertUser(p, name, profile);
    req.session.userId = user.id;
    delete req.session.oauth;

    await db.execute('UPDATE users SET last_login_at = NOW(), login_count = login_count + 1 WHERE id = ?', [user.id]);
    await db.execute(
      'INSERT INTO user_login_logs (user_id, ip, ua, success) VALUES (?,?,?,1)',
      [user.id, U.clientIp(req), ('oauth:' + name + ' ' + String(req.headers['user-agent'] || '')).slice(0, 255)]
    );

    res.redirect(saved.next || '/');
  } catch (e) {
    console.error('[oauth] ' + name + ' 建立会话失败:', e.message);
    failRedirect(res, 'server', name);
  }
}));

/* ---------------- 查找 / 绑定 / 创建 ---------------- */
async function upsertUser(p, providerName, profile) {
  let user = null;

  // ① 已绑定过
  if (p.column) {
    user = await db.queryOne('SELECT * FROM users WHERE ' + p.column + ' = ? LIMIT 1', [profile.uid]);
  }

  // ② 邮箱相同视为同一人 —— 仅当服务商确认该邮箱已验证
  //    防止有人先把别人的邮箱填进自己账号，等对方用 Google 登录时被合并进来
  if (!user && profile.email && profile.emailVerified !== false) {
    user = await db.queryOne('SELECT * FROM users WHERE email = ? LIMIT 1', [profile.email]);
  }

  if (user) {
    if (p.column) {
      await db.execute(
        'UPDATE users SET ' + p.column + ' = COALESCE(' + p.column + ', ?), avatar = COALESCE(avatar, ?) WHERE id = ?',
        [profile.uid, profile.avatar || null, user.id]
      );
    }
    return user;
  }

  // ③ 新建账号
  const base = (profile.email ? profile.email.split('@')[0] : (providerName + '_' + profile.uid))
    .replace(/[^\w.-]/g, '').slice(0, 30) || (providerName + '_user');
  let username = base;
  let n = 0;
  while (await db.queryOne('SELECT id FROM users WHERE username = ? LIMIT 1', [username])) {
    n += 1;
    username = base + '_' + n;
  }

  const randomPwd = crypto.randomBytes(24).toString('hex');
  const hash = await password.hash(randomPwd);

  const cols = ['username', 'password_hash', 'nickname', 'email', 'avatar', 'status'];
  const vals = [username, hash, String(profile.name || username).slice(0, 50), profile.email || null, profile.avatar || null, 1];
  if (p.column) { cols.push(p.column); vals.push(profile.uid); }

  const result = await db.execute(
    'INSERT INTO users (' + cols.join(',') + ') VALUES (' + cols.map(function () { return '?'; }).join(',') + ')',
    vals
  );

  return db.queryOne('SELECT * FROM users WHERE id = ?', [result.insertId]);
}

module.exports = router;
