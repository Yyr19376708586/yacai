'use strict';

/**
 * 媒体上传（base64，免额外依赖）
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const env = require('../../config/env');
const db = require('../../config/db');
const { ok, fail, wrap } = require('../../utils/respond');
const { requireAdmin, requireWrite, logOperation } = require('../../middlewares/auth');

const router = express.Router();
router.use(requireAdmin);

const ALLOWED = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

/* ---- TikTok 元信息：用境外服务器代取标题与封面（国内无需翻墙）---- */
router.get('/media/tiktok-meta', requireWrite, wrap(async function (req, res) {
  let url = String(req.query.url || '').trim();
  if (!/^https?:\/\/([a-z0-9-]+\.)?tiktok\.com\//i.test(url)) {
    return fail(res, '只支持 TikTok 链接');
  }

  // 短链（vt.tiktok.com / vm.tiktok.com）或非帖子地址：跟随跳转拿到真实地址
  if (!/tiktok\.com\/.*\/(video|photo)\/\d+/i.test(url)) {
    try {
      const rr = await fetch(url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
        signal: AbortSignal.timeout(12000)
      });
      if (rr.url && /tiktok\.com\/.*\/(video|photo)\/\d+/i.test(rr.url)) url = rr.url.split('?')[0];
    } catch (e) { /* 解析失败就用原链接 */ }
  }

  let oe = null;
  try {
    const r = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(url), {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' },
      signal: AbortSignal.timeout(9000)
    });
    if (r.ok) oe = await r.json();
  } catch (e) { /* oEmbed 失败继续走页面抓取 */ }

  // 页面抓取（手机 UA 能拿到 SSR 数据：封面、标题、作者）
  let pageDesc = '';
  let pageCover = '';
  let pageAuthor = '';
  try {
    const pr = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(15000)
    });
    if (pr.ok) {
      const html = await pr.text();
      const pick = function (key) {
        const m = new RegExp('"' + key + '":"((?:[^"\\\\]|\\\\.)*)"').exec(html);
        if (!m) return '';
        try { return JSON.parse('"' + m[1] + '"'); } catch (e) { return ''; }
      };
      pageDesc = pick('desc');
      pageCover = pick('originCover') || pick('cover') || pick('dynamicCover');
      pageAuthor = pick('nickname');
      if (pageCover) pageCover = pageCover.replace(/&amp;/g, '&');
    }
  } catch (e) { /* 抓取失败用 oEmbed 兜底 */ }

  if (!oe && !pageCover && !pageDesc) {
    return ok(res, { url, title: '', cover: '', author: '', note: 'TikTok 没返回标题和封面，请手动填写' });
  }

  const author = String((oe && oe.author_name) || pageAuthor || '').trim();
  let title = String((oe && oe.title) || pageDesc || '').replace(/'s Creator Profile$/i, '').trim();
  if (title.length > 110) title = title.slice(0, 110);
  if (!title) title = author;

  let coverPath = '';
  const thumb = String((oe && oe.thumbnail_url) || pageCover || '').trim();
  if (thumb) {
    try {
      const img = await fetch(thumb, {
        headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15', 'Referer': 'https://www.tiktok.com/' },
        signal: AbortSignal.timeout(12000)
      });
      if (img.ok) {
        const buf = Buffer.from(await img.arrayBuffer());
        if (buf.length && buf.length <= env.upload.maxSize) {
          if (!fs.existsSync(env.upload.dir)) fs.mkdirSync(env.upload.dir, { recursive: true });
          const filename = 'tiktok-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex') + '.jpg';
          fs.writeFileSync(path.join(env.upload.dir, filename), buf);
          coverPath = env.upload.urlPrefix + filename;
          await db.execute(
            'INSERT INTO media (name, path, type, size, uploaded_by, folder_id) VALUES (?,?,?,?,?,?)',
            ['TikTok 封面 ' + (title || '').slice(0, 20), coverPath, 'image', buf.length, req.admin.id, null]
          );
        }
      }
    } catch (e) { /* 封面失败不影响主流程 */ }
  }

  ok(res, { url, title, cover: coverPath, author });
}));

router.post('/media/upload', requireWrite, wrap(async function (req, res) {  const b = req.body || {};
  const dataUrl = String(b.data || '');
  const name = String(b.name || '').slice(0, 120) || 'image';

  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!m) return fail(res, '文件格式不正确，请传 dataURL');
  const mime = m[1];
  if (!ALLOWED[mime]) return fail(res, '只支持 PNG / JPG / WebP / GIF');

  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > env.upload.maxSize) return fail(res, '文件超过 5MB');

  if (!fs.existsSync(env.upload.dir)) fs.mkdirSync(env.upload.dir, { recursive: true });

  const filename = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex') + ALLOWED[mime];
  fs.writeFileSync(path.join(env.upload.dir, filename), buf);

  const relPath = env.upload.urlPrefix + filename;
  const result = await db.execute(
    
    'INSERT INTO media (name, path, type, size, uploaded_by, folder_id) VALUES (?,?,?,?,?,?)',
    [name, relPath, mime.indexOf('video/') === 0 ? 'video' : 'image', buf.length, req.admin.id, b.folderId ? Number(b.folderId) : null]
  );
  await logOperation(req.admin.id, 'media', 'upload', result.insertId, { name, size: buf.length }, req);

  ok(res, { id: result.insertId, name, path: relPath, size: buf.length }, 201);
}));

module.exports = router;
