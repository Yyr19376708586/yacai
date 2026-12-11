'use strict';

/**
 * TikTok OAuth 回调（公开路由，不需要管理员登录）
 * 授权完成后把 token 写库，再跳回后台
 */
const express = require('express');
const crypto = require('crypto');
const env = require('../config/env');
const db = require('../config/db');
const { wrap } = require('../utils/respond');

const router = express.Router();

const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const USERINFO_URL = 'https://open.tiktokapis.com/v2/user/info/?fields=display_name,open_id';
const STATE_TTL = 10 * 60 * 1000;

function verifyState(state) {
  const parts = String(state || '').split('.');
  if (parts.length !== 2) return false;
  const ts = Number(parts[0]);
  if (!ts || Date.now() - ts > STATE_TTL) return false;
  const secret = env.session.secret || 'yacai';
  const expect = crypto.createHmac('sha256', secret).update(String(ts)).digest('hex').slice(0, 32);
  return expect === parts[1];
}

function redirectUri(req) {
  const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return proto + '://' + host + '/api/tiktok/callback';
}

router.get('/callback', wrap(async function (req, res) {
  const { code, state, error } = req.query;
  function back(qs) {
    res.redirect('/admin.html#tiktok?' + qs);
  }
  if (error) return back('err=' + encodeURIComponent('授权被拒绝：' + error));
  if (!verifyState(state)) return back('err=' + encodeURIComponent('授权状态失效，请重新点击连接'));
  if (!code) return back('err=' + encodeURIComponent('没有拿到授权码'));

  const row = await db.queryOne('SELECT * FROM tiktok_auth WHERE id = 1 LIMIT 1');
  if (!row || !row.client_key || !row.client_secret) {
    return back('err=' + encodeURIComponent('还没填 Client Key / Secret'));
  }

  const body = new URLSearchParams({
    client_key: row.client_key,
    client_secret: row.client_secret,
    code: String(code),
    grant_type: 'authorization_code',
    redirect_uri: redirectUri(req)
  });

  let data;
  try {
    const r = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' },
      body: body.toString()
    });
    data = await r.json();
  } catch (e) {
    return back('err=' + encodeURIComponent('换取 token 失败：' + e.message));
  }

  if (!data || !data.access_token) {
    return back('err=' + encodeURIComponent('TikTok 返回：' + JSON.stringify(data).slice(0, 160)));
  }

  const expiresAt = new Date(Date.now() + (Number(data.expires_in) || 86400) * 1000);
  await db.execute(
    'UPDATE tiktok_auth SET access_token=?, refresh_token=?, open_id=?, scope=?, expires_at=? WHERE id=1',
    [data.access_token, data.refresh_token || null, data.open_id || null, data.scope || null, expiresAt]
  );

  try {
    const ur = await fetch(USERINFO_URL, { headers: { Authorization: 'Bearer ' + data.access_token } });
    const uj = await ur.json();
    const name = uj && uj.data && uj.data.user && uj.data.user.display_name;
    if (name) await db.execute('UPDATE tiktok_auth SET display_name=? WHERE id=1', [name]);
  } catch (e) { /* 忽略 */ }

  back('connected=1');
}));

module.exports = router;
