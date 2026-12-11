'use strict';

/**
 * 后台：TikTok 发布（草稿箱模式）
 *
 * 流程：填 Client Key/Secret → 点连接授权 → 选视频上传 → 视频进入 TikTok 草稿箱 → 手机 App 点发布
 * 视频只在本机临时落盘，上传完立刻删除
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const env = require('../../config/env');
const db = require('../../config/db');
const { ok, fail, wrap } = require('../../utils/respond');
const { requireWrite, logOperation } = require('../../middlewares/auth');

const router = express.Router();

const AUTH_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const INBOX_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';
const SCOPES = 'user.info.basic,video.upload';
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const STATE_TTL = 10 * 60 * 1000;

async function getRow() {
  let row = await db.queryOne('SELECT * FROM tiktok_auth WHERE id = 1 LIMIT 1');
  if (!row) {
    await db.execute('INSERT INTO tiktok_auth (id) VALUES (1)');
    row = await db.queryOne('SELECT * FROM tiktok_auth WHERE id = 1 LIMIT 1');
  }
  return row;
}

function signState() {
  const ts = Date.now();
  const secret = env.session.secret || 'yacai';
  const sig = crypto.createHmac('sha256', secret).update(String(ts)).digest('hex').slice(0, 32);
  return ts + '.' + sig;
}

function callbackUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return proto + '://' + host + '/api/tiktok/callback';
}

function mask(v) {
  const s = String(v || '');
  if (!s) return '';
  if (s.length <= 8) return '****';
  return s.slice(0, 4) + '****' + s.slice(-4);
}

router.get('/status', wrap(async function (req, res) {
  const row = await getRow();
  const expireAt = row.expires_at ? new Date(row.expires_at).getTime() : 0;
  ok(res, {
    configured: !!(row.client_key && row.client_secret),
    connected: !!row.access_token,
    expired: !!(row.access_token && expireAt && expireAt < Date.now()),
    clientKey: mask(row.client_key),
    displayName: row.display_name || '',
    scope: row.scope || '',
    expiresAt: row.expires_at || null,
    callbackUrl: callbackUrl(req)
  });
}));

router.post('/config', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const key = String(b.clientKey || '').trim();
  const secret = String(b.clientSecret || '').trim();
  if (!key || !secret) return fail(res, 'Client Key 和 Client Secret 都要填');
  await getRow();
  await db.execute('UPDATE tiktok_auth SET client_key=?, client_secret=? WHERE id=1', [key, secret]);
  await logOperation(req.admin.id, 'tiktok', 'config', 1, null, req);
  ok(res, { configured: true });
}));

router.get('/connect-url', requireWrite, wrap(async function (req, res) {
  const row = await getRow();
  if (!row.client_key || !row.client_secret) return fail(res, '请先填写 Client Key 和 Client Secret', 400);
  const url = AUTH_URL + '?' + new URLSearchParams({
    client_key: row.client_key,
    scope: SCOPES,
    response_type: 'code',
    redirect_uri: callbackUrl(req),
    state: signState()
  }).toString();
  ok(res, { url });
}));

router.post('/disconnect', requireWrite, wrap(async function (req, res) {
  await getRow();
  await db.execute('UPDATE tiktok_auth SET access_token=NULL, refresh_token=NULL, open_id=NULL, expires_at=NULL, display_name=NULL WHERE id=1');
  await logOperation(req.admin.id, 'tiktok', 'disconnect', 1, null, req);
  ok(res, { connected: false });
}));

/**
 * 上传视频到 TikTok 草稿箱
 * 请求体为原始二进制（application/octet-stream）
 */
router.post('/upload', requireWrite, wrap(async function (req, res) {
  const row = await getRow();
  if (!row.access_token) return fail(res, '还没连接 TikTok', 400);
  const expireAt = row.expires_at ? new Date(row.expires_at).getTime() : 0;
  if (expireAt && expireAt < Date.now()) return fail(res, 'TikTok 授权已过期，请重新连接', 401);

  const tmpPath = path.join(os.tmpdir(), 'tt-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex') + '.mp4');
  let size = 0;

  try {
    await new Promise(function (resolve, reject) {
      const ws = fs.createWriteStream(tmpPath);
      req.on('data', function (chunk) {
        size += chunk.length;
        if (size > MAX_VIDEO_BYTES) {
          req.destroy();
          ws.destroy();
          reject(new Error('视频超过 200MB'));
          return;
        }
        ws.write(chunk);
      });
      req.on('end', function () { ws.end(); });
      ws.on('finish', resolve);
      ws.on('error', reject);
      req.on('error', reject);
    });

    if (!size) { fs.unlink(tmpPath, function () {}); return fail(res, '没有收到文件'); }

    const chunkSize = Math.min(size, 10 * 1024 * 1024);
    const totalChunks = Math.ceil(size / chunkSize);

    const initRes = await fetch(INBOX_INIT_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + row.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunkSize, total_chunk_count: totalChunks }
      })
    });
    const initJson = await initRes.json();
    if (!initJson || !initJson.data || !initJson.data.upload_url) {
      fs.unlink(tmpPath, function () {});
      return fail(res, 'TikTok 初始化失败：' + JSON.stringify(initJson).slice(0, 220), 502);
    }

    const uploadUrl = initJson.data.upload_url;
    const fd = fs.openSync(tmpPath, 'r');
    try {
      for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, size) - 1;
        const len = end - start + 1;
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, start);
        const put = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': String(len),
            'Content-Range': 'bytes ' + start + '-' + end + '/' + size
          },
          body: buf
        });
        if (!put.ok) {
          const t = await put.text().catch(function () { return ''; });
          fs.unlink(tmpPath, function () {});
          return fail(res, '第 ' + (i + 1) + '/' + totalChunks + ' 块上传失败：' + (t || put.status), 502);
        }
      }
    } finally {
      fs.closeSync(fd);
    }

    fs.unlink(tmpPath, function () {});
    await logOperation(req.admin.id, 'tiktok', 'upload', 1, { size: size, publishId: initJson.data.publish_id }, req);
    ok(res, { publishId: initJson.data.publish_id, size: size, chunks: totalChunks });
  } catch (e) {
    fs.unlink(tmpPath, function () {});
    throw e;
  }
}));

module.exports = router;
