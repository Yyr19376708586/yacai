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

router.post('/media/upload', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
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
    [name, relPath, 'image', buf.length, req.admin.id, b.folderId ? Number(b.folderId) : null]
  );
  await logOperation(req.admin.id, 'media', 'upload', result.insertId, { name, size: buf.length }, req);

  ok(res, { id: result.insertId, name, path: relPath, size: buf.length }, 201);
}));

module.exports = router;
