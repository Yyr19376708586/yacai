'use strict';

/**
 * 后台内容管理：分类 / 商品 / 新闻 / 案例 / 轮播 / 媒体库
 */
const express = require('express');
const db = require('../../config/db');
const { ok, fail, page, wrap } = require('../../utils/respond');
const U = require('../../utils/common');
const { requireAdmin, requireWrite, requireDelete, logOperation } = require('../../middlewares/auth');

const router = express.Router();
router.use(requireAdmin);

/* ================= 分类 ================= */
router.get('/categories', wrap(async function (req, res) {
  const type = req.query.type;
  const rows = type
    ? await db.query('SELECT * FROM categories WHERE type = ? ORDER BY sort ASC, id ASC', [type])
    : await db.query('SELECT * FROM categories ORDER BY type ASC, sort ASC, id ASC');

  // 带使用数量
  const usage = await db.query(
    `SELECT 'product' AS t, category_id AS cid, COUNT(*) n FROM products WHERE category_id IS NOT NULL GROUP BY category_id
     UNION ALL SELECT 'news', category_id, COUNT(*) FROM news WHERE category_id IS NOT NULL GROUP BY category_id
     UNION ALL SELECT 'case', category_id, COUNT(*) FROM cases WHERE category_id IS NOT NULL GROUP BY category_id`
  );
  const map = {};
  usage.forEach(function (u) { map[u.t + ':' + u.cid] = u.n; });
  rows.forEach(function (c) { c.used = map[c.type + ':' + c.id] || 0; });

  ok(res, rows);
}));

router.post('/categories', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const types = ['product', 'news', 'case', 'banner'];
  if (types.indexOf(b.type) < 0) return fail(res, '分类类型不合法');
  const name = String(b.name || '').trim();
  if (!name) return fail(res, '请填写分类名称');

  const exists = await db.queryOne('SELECT id FROM categories WHERE type = ? AND name = ? LIMIT 1', [b.type, name]);
  if (exists) return fail(res, '该分类已存在');

  const result = await db.execute(
    'INSERT INTO categories (type, name, sort) VALUES (?,?,?)',
    [b.type, name, Number(b.sort) || 0]
  );
  await logOperation(req.admin.id, 'categories', 'create', result.insertId, { type: b.type, name }, req);
  ok(res, { id: result.insertId, type: b.type, name, sort: Number(b.sort) || 0 }, 201);
}));

router.put('/categories/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const b = req.body || {};
  const cat = await db.queryOne('SELECT * FROM categories WHERE id = ? LIMIT 1', [id]);
  if (!cat) return fail(res, '分类不存在', 404);

  const name = b.name === undefined ? cat.name : String(b.name).trim();
  if (!name) return fail(res, '请填写分类名称');
  if (name !== cat.name) {
    const dup = await db.queryOne('SELECT id FROM categories WHERE type = ? AND name = ? AND id <> ? LIMIT 1', [cat.type, name, id]);
    if (dup) return fail(res, '该分类已存在');
  }
  const sort = b.sort === undefined ? cat.sort : Number(b.sort) || 0;

  // 改名同步到业务表
  if (name !== cat.name) {
    if (cat.type === 'product') await db.execute('UPDATE products SET category_id = ? WHERE category_id = ?', [cat.id, cat.id]);
    // 业务表用的是 category_id，名称由 join 得出，无需额外同步
  }

  await db.execute('UPDATE categories SET name = ?, sort = ? WHERE id = ?', [name, sort, id]);
  await logOperation(req.admin.id, 'categories', 'update', id, { name, sort }, req);
  ok(res, { id, name, sort });
}));

router.delete('/categories/:id', requireDelete, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const cat = await db.queryOne('SELECT * FROM categories WHERE id = ? LIMIT 1', [id]);
  if (!cat) return fail(res, '分类不存在', 404);

  const used = await db.queryOne(
    `SELECT (SELECT COUNT(*) FROM products WHERE category_id = ?)
          + (SELECT COUNT(*) FROM news WHERE category_id = ?)
          + (SELECT COUNT(*) FROM cases WHERE category_id = ?) AS n`,
    [id, id, id]
  );
  if (used.n > 0) return fail(res, '该分类下还有 ' + used.n + ' 条数据，不能删除', 400, 'IN_USE');

  await db.execute('DELETE FROM categories WHERE id = ?', [id]);
  await logOperation(req.admin.id, 'categories', 'delete', id, { name: cat.name }, req);
  ok(res, { deleted: true });
}));

/* ================= 商品 ================= */
async function attachImages(list) {
  if (!list.length) return list;
  const ids = list.map(function (p) { return p.id; });
  const imgs = await db.query('SELECT product_id, path FROM product_images WHERE product_id IN (?) ORDER BY sort ASC, id ASC', [ids]);
  const map = {};
  imgs.forEach(function (i) { (map[i.product_id] = map[i.product_id] || []).push(i.path); });
  list.forEach(function (p) { p.images = map[p.id] || []; });
  return list;
}

async function attachVideos(list) {
  if (!list.length) return list;
  const ids = list.map(function (p) { return p.id; });
  const rows = await db.query(
    'SELECT id, product_id, platform, title, url, cover, file, sort FROM videos WHERE product_id IN (?) ORDER BY sort ASC, id ASC',
    [ids]
  );
  const map = {};
  rows.forEach(function (v) { (map[v.product_id] = map[v.product_id] || []).push(v); });
  list.forEach(function (p) { p.videos = map[p.id] || []; });
  return list;
}

async function saveVideos(productId, videos) {
  await db.execute('DELETE FROM videos WHERE product_id = ?', [productId]);
  const clean = (videos || [])
    .map(function (v) {
      return {
        url: String((v && v.url) || '').trim(),
        title: String((v && v.title) || '').trim().slice(0, 120),
        cover: String((v && v.cover) || '').trim().slice(0, 255),
        file: String((v && v.file) || '').trim().slice(0, 255),
        platform: String((v && v.platform) || 'tiktok').trim().slice(0, 20)
      };
    })
    .filter(function (v) { return v.url; })
    .slice(0, 20);
  for (let i = 0; i < clean.length; i++) {
    await db.execute(
      'INSERT INTO videos (product_id, platform, title, url, cover, file, sort) VALUES (?,?,?,?,?,?,?)',
      [productId, clean[i].platform, clean[i].title || null, clean[i].url, clean[i].cover || null, clean[i].file || null, i]
    );
  }
}

router.get('/products', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 20);
  const where = ['1=1'];
  const params = [];
  if (req.query.keyword) { where.push('p.title LIKE ?'); params.push(U.like(req.query.keyword)); }
  if (req.query.category) { where.push('c.name = ?'); params.push(req.query.category); }
  const whereSql = ' WHERE ' + where.join(' AND ');

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM products p LEFT JOIN categories c ON c.id = p.category_id' + whereSql, params);
  const list = await db.query(
    `SELECT p.*, c.name AS category FROM products p LEFT JOIN categories c ON c.id = p.category_id
     ${whereSql} ORDER BY p.sort ASC, p.id ASC LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  await attachImages(list);
  await attachVideos(list);
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/products/:id', wrap(async function (req, res) {
  const p = await db.queryOne(
    `SELECT p.*, c.name AS category FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = ? LIMIT 1`,
    [req.params.id]
  );
  if (!p) return fail(res, '产品不存在', 404);
  await attachImages([p]);
  await attachVideos([p]);
  ok(res, p);
}));

async function resolveCategory(type, body) {
  if (body.categoryId) return Number(body.categoryId);
  if (body.category) {
    const row = await db.queryOne('SELECT id FROM categories WHERE type = ? AND name = ? LIMIT 1', [type, body.category]);
    if (row) return row.id;
  }
  return null;
}

router.post('/products', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  if (!String(b.title || '').trim()) return fail(res, '请填写产品名称');
  const categoryId = await resolveCategory('product', b);

  const result = await db.execute(
    `INSERT INTO products (category_id, title, subtitle, price, limit_cn, limit_intl, unit, cover, detail, status, sort)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [categoryId, String(b.title).trim(), b.subtitle || null, Number(b.price) || 0,
     b.limit_cn ? Number(b.limit_cn) : null, b.limit_intl ? Number(b.limit_intl) : null,
     b.unit || '吨', b.cover || null, b.detail || null,
     b.status === undefined ? 1 : Number(b.status), Number(b.sort) || 0]
  );

  if (Array.isArray(b.images)) await saveImages(result.insertId, b.images);
  if (Array.isArray(b.videos)) await saveVideos(result.insertId, b.videos);
  await logOperation(req.admin.id, 'products', 'create', result.insertId, { title: b.title }, req);
  ok(res, { id: result.insertId }, 201);
}));

async function saveImages(productId, images) {
  await db.execute('DELETE FROM product_images WHERE product_id = ?', [productId]);
  const clean = images.map(function (p) { return String(p || '').trim(); }).filter(Boolean).slice(0, 12);
  for (let i = 0; i < clean.length; i++) {
    await db.execute('INSERT INTO product_images (product_id, path, sort) VALUES (?,?,?)', [productId, clean[i], i]);
  }
}

router.put('/products/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const p = await db.queryOne('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
  if (!p) return fail(res, '产品不存在', 404);

  const b = req.body || {};
  const categoryId = b.categoryId !== undefined || b.category !== undefined
    ? await resolveCategory('product', b)
    : p.category_id;

  await db.execute(
    `UPDATE products SET category_id=?, title=?, subtitle=?, price=?, limit_cn=?, limit_intl=?, unit=?, cover=?, detail=?, status=?, sort=?
      WHERE id = ?`,
    [
      categoryId,
      b.title === undefined ? p.title : String(b.title).trim(),
      b.subtitle === undefined ? p.subtitle : b.subtitle,
      b.price === undefined ? p.price : Number(b.price) || 0,
      b.limit_cn === undefined ? p.limit_cn : (b.limit_cn ? Number(b.limit_cn) : null),
      b.limit_intl === undefined ? p.limit_intl : (b.limit_intl ? Number(b.limit_intl) : null),
      b.unit === undefined ? p.unit : b.unit,
      b.cover === undefined ? p.cover : b.cover,
      b.detail === undefined ? p.detail : b.detail,
      b.status === undefined ? p.status : Number(b.status),
      b.sort === undefined ? p.sort : Number(b.sort) || 0,
      id
    ]
  );
  if (Array.isArray(b.images)) await saveImages(id, b.images);
  if (Array.isArray(b.videos)) await saveVideos(id, b.videos);
  await logOperation(req.admin.id, 'products', 'update', id, { title: b.title }, req);
  ok(res, { id });
}));

router.delete('/products/:id', requireDelete, wrap(async function (req, res) {
  const id = Number(req.params.id);
  await db.execute('DELETE FROM products WHERE id = ?', [id]);
  await logOperation(req.admin.id, 'products', 'delete', id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 新闻 ================= */
router.get('/news', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 20);
  const where = ['1=1'];
  const params = [];
  if (req.query.keyword) { where.push('n.title LIKE ?'); params.push(U.like(req.query.keyword)); }
  if (req.query.category) { where.push('c.name = ?'); params.push(req.query.category); }
  const whereSql = ' WHERE ' + where.join(' AND ');

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM news n LEFT JOIN categories c ON c.id = n.category_id' + whereSql, params);
  const list = await db.query(
    `SELECT n.id, n.category_id, c.name AS category, n.title, n.cover, n.summary, n.status,
            n.is_top, n.views, n.published_at, n.created_at
       FROM news n LEFT JOIN categories c ON c.id = n.category_id
     ${whereSql} ORDER BY n.is_top DESC, n.published_at DESC, n.id DESC LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/news/:id', wrap(async function (req, res) {
  const n = await db.queryOne('SELECT * FROM news WHERE id = ? LIMIT 1', [req.params.id]);
  if (!n) return fail(res, '文章不存在', 404);
  ok(res, n);
}));

router.post('/news', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  if (!String(b.title || '').trim()) return fail(res, '请填写标题');
  const categoryId = await resolveCategory('news', b);

  const result = await db.execute(
    `INSERT INTO news (category_id, title, cover, summary, source, source_url, content, status, is_top, published_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [categoryId, String(b.title).trim(), b.cover || null, b.summary || null,
     b.source ? String(b.source).slice(0, 120) : null,
     b.source_url ? String(b.source_url).slice(0, 500) : null,
     b.content || null,
     b.status === undefined ? 1 : Number(b.status), Number(b.is_top) || 0,
     b.published_at || U.today()]
  );
  await logOperation(req.admin.id, 'news', 'create', result.insertId, { title: b.title }, req);
  ok(res, { id: result.insertId }, 201);
}));

router.put('/news/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const n = await db.queryOne('SELECT * FROM news WHERE id = ? LIMIT 1', [id]);
  if (!n) return fail(res, '文章不存在', 404);
  const b = req.body || {};
  const categoryId = b.categoryId !== undefined || b.category !== undefined ? await resolveCategory('news', b) : n.category_id;

  await db.execute(
    `UPDATE news SET category_id=?, title=?, cover=?, summary=?, source=?, source_url=?, content=?, status=?, is_top=?, published_at=? WHERE id=?`,
    [categoryId,
     b.title === undefined ? n.title : String(b.title).trim(),
     b.cover === undefined ? n.cover : b.cover,
     b.summary === undefined ? n.summary : b.summary,
     b.source === undefined ? n.source : (b.source ? String(b.source).slice(0, 120) : null),
     b.source_url === undefined ? n.source_url : (b.source_url ? String(b.source_url).slice(0, 500) : null),
     b.content === undefined ? n.content : b.content,
     b.status === undefined ? n.status : Number(b.status),
     b.is_top === undefined ? n.is_top : Number(b.is_top) || 0,
     b.published_at === undefined ? n.published_at : b.published_at,
     id]
  );
  await logOperation(req.admin.id, 'news', 'update', id, { title: b.title }, req);
  ok(res, { id });
}));

router.delete('/news/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM news WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'news', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 案例 ================= */
router.get('/cases', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 20);
  const where = ['1=1'];
  const params = [];
  if (req.query.category) { where.push('c.name = ?'); params.push(req.query.category); }
  const whereSql = ' WHERE ' + where.join(' AND ');

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM cases k LEFT JOIN categories c ON c.id = k.category_id' + whereSql, params);
  const list = await db.query(
    `SELECT k.*, c.name AS category FROM cases k LEFT JOIN categories c ON c.id = k.category_id
     ${whereSql} ORDER BY k.sort ASC, k.id ASC LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.post('/cases', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  if (!String(b.title || '').trim()) return fail(res, '请填写标题');
  const categoryId = await resolveCategory('case', b);
  const result = await db.execute(
    'INSERT INTO cases (category_id, title, client, cover, summary, content, status, sort) VALUES (?,?,?,?,?,?,?,?)',
    [categoryId, String(b.title).trim(), b.client || null, b.cover || null, b.summary || null,
     b.content || null, b.status === undefined ? 1 : Number(b.status), Number(b.sort) || 0]
  );
  await logOperation(req.admin.id, 'cases', 'create', result.insertId, { title: b.title }, req);
  ok(res, { id: result.insertId }, 201);
}));

router.put('/cases/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const c = await db.queryOne('SELECT * FROM cases WHERE id = ? LIMIT 1', [id]);
  if (!c) return fail(res, '案例不存在', 404);
  const b = req.body || {};
  const categoryId = b.categoryId !== undefined || b.category !== undefined ? await resolveCategory('case', b) : c.category_id;

  await db.execute(
    'UPDATE cases SET category_id=?, title=?, client=?, cover=?, summary=?, content=?, status=?, sort=? WHERE id=?',
    [categoryId,
     b.title === undefined ? c.title : String(b.title).trim(),
     b.client === undefined ? c.client : b.client,
     b.cover === undefined ? c.cover : b.cover,
     b.summary === undefined ? c.summary : b.summary,
     b.content === undefined ? c.content : b.content,
     b.status === undefined ? c.status : Number(b.status),
     b.sort === undefined ? c.sort : Number(b.sort) || 0,
     id]
  );
  await logOperation(req.admin.id, 'cases', 'update', id, { title: b.title }, req);
  ok(res, { id });
}));

router.delete('/cases/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM cases WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'cases', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 轮播 ================= */
router.get('/banners', wrap(async function (req, res) {
  const params = [];
  let sql = 'SELECT * FROM banners';
  if (req.query.position) { sql += ' WHERE position = ?'; params.push(req.query.position); }
  sql += ' ORDER BY sort ASC, id ASC';
  ok(res, await db.query(sql, params));
}));

router.post('/banners', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  if (!b.image) return fail(res, '请选择图片');
  const result = await db.execute(
    'INSERT INTO banners (title, position, image, link, sort, active) VALUES (?,?,?,?,?,?)',
    [String(b.title || '').slice(0, 100), b.position || '首页首屏', b.image, b.link || null,
     Number(b.sort) || 0, b.active === undefined ? 1 : Number(b.active)]
  );
  await logOperation(req.admin.id, 'banners', 'create', result.insertId, null, req);
  ok(res, { id: result.insertId }, 201);
}));

router.put('/banners/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const old = await db.queryOne('SELECT * FROM banners WHERE id = ? LIMIT 1', [id]);
  if (!old) return fail(res, '轮播不存在', 404);
  const b = req.body || {};
  await db.execute(
    'UPDATE banners SET title=?, position=?, image=?, link=?, sort=?, active=? WHERE id=?',
    [b.title === undefined ? old.title : String(b.title).slice(0, 100),
     b.position === undefined ? old.position : b.position,
     b.image === undefined ? old.image : b.image,
     b.link === undefined ? old.link : b.link,
     b.sort === undefined ? old.sort : Number(b.sort) || 0,
     b.active === undefined ? old.active : Number(b.active),
     id]
  );
  await logOperation(req.admin.id, 'banners', 'update', id, null, req);
  ok(res, { id });
}));

router.delete('/banners/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM banners WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'banners', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 媒体库 ================= */
router.get('/media', wrap(async function (req, res) {
  const params = [];
  const where = [];

  if (req.query.folder === 'none') where.push('folder_id IS NULL');
  else if (req.query.folder) { where.push('folder_id = ?'); params.push(Number(req.query.folder)); }

  if (req.query.keyword) { where.push('name LIKE ?'); params.push(U.like(req.query.keyword)); }

  let sql = 'SELECT * FROM media';
  if (where.length) sql += ' WHERE ' + where.join(' AND ');
  sql += ' ORDER BY id DESC';

  ok(res, await db.query(sql, params));
}));

/* 文件夹列表（带文件数） */
router.get('/media/folders', wrap(async function (req, res) {
  const rows = await db.query(
    `SELECT f.id, f.name, f.sort,
            (SELECT COUNT(*) FROM media m WHERE m.folder_id = f.id) AS count
       FROM media_folders f
      ORDER BY f.sort ASC, f.id ASC`
  );
  const uncat = await db.queryOne('SELECT COUNT(*) AS n FROM media WHERE folder_id IS NULL');
  const all = await db.queryOne('SELECT COUNT(*) AS n FROM media');
  ok(res, { folders: rows, uncategorized: uncat.n, total: all.n });
}));

router.post('/media/folders', requireWrite, wrap(async function (req, res) {
  const name = String((req.body || {}).name || '').trim().slice(0, 50);
  if (!name) return fail(res, '请填写文件夹名称');

  const exists = await db.queryOne('SELECT id FROM media_folders WHERE name = ? LIMIT 1', [name]);
  if (exists) return fail(res, '已有同名文件夹');

  const maxSort = await db.queryOne('SELECT IFNULL(MAX(sort), 0) AS m FROM media_folders');
  const result = await db.execute(
    'INSERT INTO media_folders (name, sort) VALUES (?,?)',
    [name, Number(maxSort.m) + 1]
  );
  await logOperation(req.admin.id, 'media', 'folder-create', result.insertId, { name }, req);
  ok(res, { id: result.insertId, name }, 201);
}));

router.put('/media/folders/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const name = String((req.body || {}).name || '').trim().slice(0, 50);
  if (!name) return fail(res, '请填写文件夹名称');

  const dup = await db.queryOne('SELECT id FROM media_folders WHERE name = ? AND id <> ? LIMIT 1', [name, id]);
  if (dup) return fail(res, '已有同名文件夹');

  const r = await db.execute('UPDATE media_folders SET name = ? WHERE id = ?', [name, id]);
  if (!r.affectedRows) return fail(res, '文件夹不存在', 404);
  await logOperation(req.admin.id, 'media', 'folder-rename', id, { name }, req);
  ok(res, { id, name });
}));

router.delete('/media/folders/:id', requireDelete, wrap(async function (req, res) {
  const id = Number(req.params.id);
  await db.execute('UPDATE media SET folder_id = NULL WHERE folder_id = ?', [id]);
  const r = await db.execute('DELETE FROM media_folders WHERE id = ?', [id]);
  if (!r.affectedRows) return fail(res, '文件夹不存在', 404);
  await logOperation(req.admin.id, 'media', 'folder-delete', id, null, req);
  ok(res, { deleted: true });
}));

/* 单个文件：改名 / 移动 */
router.put('/media/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const b = req.body || {};
  const old = await db.queryOne('SELECT * FROM media WHERE id = ? LIMIT 1', [id]);
  if (!old) return fail(res, '文件不存在', 404);

  const name = b.name === undefined ? old.name : String(b.name).trim().slice(0, 120);
  if (!name) return fail(res, '文件名不能为空');

  const folderId = b.folderId === undefined
    ? old.folder_id
    : (b.folderId === null || b.folderId === '' ? null : Number(b.folderId));

  await db.execute('UPDATE media SET name = ?, folder_id = ? WHERE id = ?', [name, folderId, id]);
  await logOperation(req.admin.id, 'media', 'update', id, { name, folderId }, req);
  ok(res, { id, name, folder_id: folderId });
}));

/* 批量移动 */
router.post('/media/batch', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(function (n) { return n > 0; }) : [];
  if (!ids.length) return fail(res, '请选择文件');

  const folderId = b.folderId === null || b.folderId === '' || b.folderId === undefined
    ? null : Number(b.folderId);

  const result = await db.execute(
    'UPDATE media SET folder_id = ? WHERE id IN (' + ids.map(function () { return '?'; }).join(',') + ')',
    [folderId].concat(ids)
  );
  await logOperation(req.admin.id, 'media', 'batch-move', null, { ids, folderId }, req);
  ok(res, { moved: result.affectedRows });
}));

router.delete('/media/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM media WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'media', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

module.exports = router;
