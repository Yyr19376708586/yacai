'use strict';

/**
 * 前台公开接口（无需登录）
 */
const express = require('express');
const db = require('../config/db');
const { ok, fail, page, HttpError, wrap } = require('../utils/respond');
const U = require('../utils/common');

const router = express.Router();

/* ---------------- 站点配置 + 联系通道 ---------------- */
router.get('/site', wrap(async function (req, res) {
  const rows = await db.query('SELECT skey, svalue FROM settings');
  const settings = {};
  rows.forEach(function (r) { settings[r.skey] = r.svalue; });

  const channels = await db.query(
    'SELECT id, type, title, channel_value AS value, channel_value, icon, sort FROM contact_channels WHERE visible = 1 ORDER BY sort ASC, id ASC'
  );
  ok(res, { settings, channels });
}));

/* ---------------- 分类 ---------------- */
router.get('/categories', wrap(async function (req, res) {
  const type = req.query.type;
  const types = ['product', 'news', 'case', 'banner'];
  if (type && types.indexOf(type) < 0) return fail(res, '分类类型不合法');

  const rows = type
    ? await db.query('SELECT id, type, name, sort FROM categories WHERE type = ? ORDER BY sort ASC, id ASC', [type])
    : await db.query('SELECT id, type, name, sort FROM categories ORDER BY type ASC, sort ASC, id ASC');
  ok(res, rows);
}));

/* ---------------- 产品 ---------------- */
router.get('/products', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 12);
  const where = ['p.status = 1'];
  const params = [];

  if (req.query.category) {
    where.push('c.name = ?');
    params.push(req.query.category);
  }
  if (req.query.keyword) {
    where.push('(p.title LIKE ? OR p.subtitle LIKE ?)');
    const kw = U.like(req.query.keyword);
    params.push(kw, kw);
  }

  const whereSql = ' WHERE ' + where.join(' AND ');
  const totalRow = await db.queryOne(
    'SELECT COUNT(*) AS n FROM products p LEFT JOIN categories c ON c.id = p.category_id' + whereSql,
    params
  );
  const list = await db.query(
    `SELECT p.id, p.title, p.subtitle, p.price, p.unit, p.cover, p.sales, p.sort,
            p.limit_cn, p.limit_intl,
            p.category_id, c.name AS category
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
     ${whereSql}
     ORDER BY p.sort ASC, p.id ASC
     LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );

  if (list.length) {
    const ids = list.map(function (p) { return p.id; });
    const images = await db.query(
      'SELECT product_id, path FROM product_images WHERE product_id IN (?) ORDER BY sort ASC, id ASC',
      [ids]
    );
    const map = {};
    images.forEach(function (img) {
      (map[img.product_id] = map[img.product_id] || []).push(img.path);
    });
    list.forEach(function (p) { p.images = map[p.id] || []; });
  }

  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/products/:id', wrap(async function (req, res) {
  const product = await db.queryOne(
    `SELECT p.*, c.name AS category
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = ? AND p.status = 1 LIMIT 1`,
    [req.params.id]
  );
  if (!product) return fail(res, '产品不存在', 404);
  product.images = (await db.query(
    'SELECT path FROM product_images WHERE product_id = ? ORDER BY sort ASC, id ASC',
    [product.id]
  )).map(function (r) { return r.path; });
  product.videos = await db.query(
    'SELECT id, platform, title, title_en, url, cover, file FROM videos WHERE product_id = ? AND status = 1 ORDER BY sort ASC, id ASC',
    [product.id]
  );
  ok(res, product);
}));

/* ---------------- 视频（社媒墙 / 商品视频聚合） ---------------- */
router.get('/videos', wrap(async function (req, res) {
  const where = ['v.status = 1'];
  const params = [];
  if (req.query.product) { where.push('v.product_id = ?'); params.push(Number(req.query.product)); }
  const limit = Math.min(Number(req.query.limit) || 60, 120);

  const list = await db.query(
    `SELECT v.id, v.product_id, v.platform, v.title, v.title_en, v.url, v.cover, v.file,
            p.title AS product_title, p.cover AS product_cover
       FROM videos v LEFT JOIN products p ON p.id = v.product_id
      WHERE ${where.join(' AND ')}
      ORDER BY v.sort ASC, v.id DESC LIMIT ?`,
    params.concat([limit])
  );
  ok(res, list);
}));

/* ---------------- 新闻 ---------------- */
router.get('/news', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 10);
  const where = ['n.status = 1'];
  const params = [];
  if (req.query.category) { where.push('c.name = ?'); params.push(req.query.category); }
  if (req.query.keyword) { where.push('n.title LIKE ?'); params.push(U.like(req.query.keyword)); }

  const whereSql = ' WHERE ' + where.join(' AND ');
  const totalRow = await db.queryOne(
    'SELECT COUNT(*) AS n FROM news n LEFT JOIN categories c ON c.id = n.category_id' + whereSql, params
  );
  const list = await db.query(
    `SELECT n.id, n.title, n.cover, n.summary, n.source, n.source_url, n.views, n.is_top, n.published_at,
            n.category_id, c.name AS category
       FROM news n LEFT JOIN categories c ON c.id = n.category_id
     ${whereSql}
     ORDER BY n.is_top DESC, n.published_at DESC, n.id DESC
     LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/news/:id', wrap(async function (req, res) {
  const item = await db.queryOne(
    `SELECT n.*, c.name AS category FROM news n LEFT JOIN categories c ON c.id = n.category_id
      WHERE n.id = ? AND n.status = 1 LIMIT 1`,
    [req.params.id]
  );
  if (!item) return fail(res, '文章不存在', 404);
  await db.execute('UPDATE news SET views = views + 1 WHERE id = ?', [item.id]);
  ok(res, item);
}));

/* ---------------- 案例 ---------------- */
router.get('/cases', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 12);
  const where = ['k.status = 1'];
  const params = [];
  if (req.query.category) { where.push('c.name = ?'); params.push(req.query.category); }

  const whereSql = ' WHERE ' + where.join(' AND ');
  const totalRow = await db.queryOne(
    'SELECT COUNT(*) AS n FROM cases k LEFT JOIN categories c ON c.id = k.category_id' + whereSql, params
  );
  const list = await db.query(
    `SELECT k.id, k.title, k.client, k.cover, k.summary, k.views, k.sort,
            k.category_id, c.name AS category
       FROM cases k LEFT JOIN categories c ON c.id = k.category_id
     ${whereSql}
     ORDER BY k.sort ASC, k.id ASC
     LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/cases/:id', wrap(async function (req, res) {
  const item = await db.queryOne('SELECT * FROM cases WHERE id = ? AND status = 1 LIMIT 1', [req.params.id]);
  if (!item) return fail(res, '案例不存在', 404);
  await db.execute('UPDATE cases SET views = views + 1 WHERE id = ?', [item.id]);
  ok(res, item);
}));

/* ---------------- 轮播 ---------------- */
router.get('/banners', wrap(async function (req, res) {
  const params = [];
  let sql = 'SELECT id, title, position, image, link, sort FROM banners WHERE active = 1';
  if (req.query.position) { sql += ' AND position = ?'; params.push(req.query.position); }
  sql += ' ORDER BY sort ASC, id ASC';
  ok(res, await db.query(sql, params));
}));

/* ---------------- 在线预约 / 留言 ---------------- */
router.post('/appointments', wrap(async function (req, res) {
  const b = req.body || {};
  const missing = U.requireFields(b, ['name', 'phone', 'content']);
  if (missing.length) return fail(res, '请填写：' + missing.join('、'));

  const name = String(b.name).trim().slice(0, 50);
  const phone = String(b.phone).trim();
  if (!U.isPhone(phone)) return fail(res, '手机号格式不正确');

  const source = b.source === 'contact' ? 'contact' : 'web';
  const result = await db.execute(
    'INSERT INTO appointments (name, phone, company, content, source) VALUES (?,?,?,?,?)',
    [name, phone, String(b.company || '').slice(0, 100), String(b.content).slice(0, 500), source]
  );
  ok(res, { id: result.insertId }, 201);
}));

/* ---------------- 访问统计埋点 ---------------- */
router.post('/track', wrap(async function (req, res) {
  const b = req.body || {};
  const visitorId = String(b.visitorId || b.visitor_id || '').slice(0, 36);
  const path = String(b.path || '').slice(0, 191);
  if (!visitorId || !path) return res.status(204).end();

  const ua = String(req.headers['user-agent'] || '').slice(0, 255);
  await db.execute(
    'INSERT INTO page_views (visitor_id, path, referrer, ua, ip, is_bot) VALUES (?,?,?,?,?,?)',
    [
      visitorId,
      path,
      String(b.referrer || '').slice(0, 255) || null,
      ua,
      U.clientIp(req),
      U.isBot(ua) ? 1 : 0
    ]
  );
  res.status(204).end();
}));

module.exports = router;
