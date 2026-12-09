'use strict';

/**
 * 后台运营管理：订单 / 用户 / 预约 / 联系通道 / 管理员 / 站点设置
 */
const express = require('express');
const db = require('../../config/db');
const { ok, fail, page, wrap } = require('../../utils/respond');
const U = require('../../utils/common');
const password = require('../../utils/password');
const { requireAdmin, requireWrite, requireDelete, logOperation } = require('../../middlewares/auth');

const router = express.Router();
router.use(requireAdmin);

const ORDER_STATUS = ['待处理', '已确认', '已发货', '已收货', '已结款', '已取消'];

/* ================= 订单 ================= */
router.get('/orders', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 10);
  const where = ['1=1'];
  const params = [];
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('o.status = ?'); params.push(Number(req.query.status));
  }
  if (req.query.keyword) {
    where.push('(o.order_no LIKE ? OR o.contact_name LIKE ? OR o.phone LIKE ?)');
    const kw = U.like(req.query.keyword);
    params.push(kw, kw, kw);
  }
  const whereSql = ' WHERE ' + where.join(' AND ');

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM orders o' + whereSql, params);
  const list = await db.query(
    `SELECT o.*, u.nickname FROM orders o LEFT JOIN users u ON u.id = o.user_id
     ${whereSql} ORDER BY o.id DESC LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  if (list.length) {
    const ids = list.map(function (o) { return o.id; });
    const items = await db.query('SELECT * FROM order_items WHERE order_id IN (?)', [ids]);
    const map = {};
    items.forEach(function (i) { (map[i.order_id] = map[i.order_id] || []).push(i); });
    list.forEach(function (o) { o.items = map[o.id] || []; o.status_text = ORDER_STATUS[o.status] || ''; });
  }
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/orders/:id', wrap(async function (req, res) {
  const o = await db.queryOne('SELECT * FROM orders WHERE id = ? LIMIT 1', [req.params.id]);
  if (!o) return fail(res, '订单不存在', 404);
  o.items = await db.query('SELECT * FROM order_items WHERE order_id = ?', [o.id]);
  o.logs = await db.query('SELECT * FROM order_status_logs WHERE order_id = ? ORDER BY id ASC', [o.id]);
  o.status_text = ORDER_STATUS[o.status] || '';
  ok(res, o);
}));

/* 订单备注（用户在前台「我的订单」里能看到） */
router.put('/orders/:id/note', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const note = String((req.body || {}).note || '').trim().slice(0, 255);

  const o = await db.queryOne('SELECT id FROM orders WHERE id = ? LIMIT 1', [id]);
  if (!o) return fail(res, '订单不存在', 404);

  await db.execute(
    'UPDATE orders SET admin_note = ?, admin_note_at = NOW() WHERE id = ?',
    [note || null, id]
  );
  await logOperation(req.admin.id, 'orders', 'note', id, { note }, req);
  ok(res, { id, admin_note: note, admin_note_at: new Date().toISOString() });
}));
async function changeStatus(orderId, status, adminId, remark, conn) {
  const runner = conn || db;
  const order = await runner.queryOne
    ? await runner.queryOne('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId])
    : (await runner.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]))[0][0];
  if (!order) return false;
  await (conn ? conn.query('UPDATE orders SET status = ? WHERE id = ?', [status, orderId])
              : db.execute('UPDATE orders SET status = ? WHERE id = ?', [status, orderId]));
  await (conn ? conn.query('INSERT INTO order_status_logs (order_id, from_status, to_status, admin_id, remark) VALUES (?,?,?,?,?)',
                            [orderId, order.status, status, adminId, remark || null])
              : db.execute('INSERT INTO order_status_logs (order_id, from_status, to_status, admin_id, remark) VALUES (?,?,?,?,?)',
                            [orderId, order.status, status, adminId, remark || null]));
  return true;
}

router.put('/orders/:id/status', requireWrite, wrap(async function (req, res) {
  const status = Number((req.body || {}).status);
  if (!(status >= 0 && status <= 5)) return fail(res, '状态不合法');
  const done = await changeStatus(Number(req.params.id), status, req.admin.id, (req.body || {}).remark);
  if (!done) return fail(res, '订单不存在', 404);
  await logOperation(req.admin.id, 'orders', 'update', req.params.id, { status }, req);
  ok(res, { id: Number(req.params.id), status, status_text: ORDER_STATUS[status] });
}));

router.post('/orders/batch-status', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const ids = (b.ids || []).map(Number).filter(Boolean);
  const status = Number(b.status);
  if (!ids.length) return fail(res, '请选择订单');
  if (!(status >= 0 && status <= 5)) return fail(res, '状态不合法');

  const today = await db.query('SELECT COUNT(*) AS n FROM orders WHERE DATE(created_at) = CURDATE()');
  void today;
  for (const id of ids) {
    await changeStatus(id, status, req.admin.id, b.remark);
  }
  await logOperation(req.admin.id, 'orders', 'batch-update', ids.join(','), { status, count: ids.length }, req);
  ok(res, { updated: ids.length, status });
}));

router.post('/orders/batch-delete', requireDelete, wrap(async function (req, res) {
  const ids = ((req.body || {}).ids || []).map(Number).filter(Boolean);
  if (!ids.length) return fail(res, '请选择订单');
  await db.execute('DELETE FROM orders WHERE id IN (?)', [ids]);
  await logOperation(req.admin.id, 'orders', 'batch-delete', ids.join(','), { count: ids.length }, req);
  ok(res, { deleted: ids.length });
}));

router.delete('/orders/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM orders WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'orders', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 用户 ================= */
router.get('/users', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 10);
  const where = ['1=1'];
  const params = [];
  if (req.query.status === 'banned') where.push('u.status = 0');
  if (req.query.status === 'active') where.push('u.status = 1');
  if (req.query.keyword) {
    where.push('(u.nickname LIKE ? OR u.phone LIKE ? OR u.company LIKE ?)');
    const kw = U.like(req.query.keyword);
    params.push(kw, kw, kw);
  }
  const whereSql = ' WHERE ' + where.join(' AND ');

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM users u' + whereSql, params);
  const list = await db.query(
    `SELECT id, username, nickname, phone, email, company, region, status, ban_type, ban_until,
            ban_reason, admin_note, activity, orders_count, total_amount, last_login_at, login_count, created_at
       FROM users u ${whereSql} ORDER BY u.id ASC LIMIT ? OFFSET ?`,
    params.concat([pageSize, offset])
  );
  page(res, list, totalRow.n, pageNo, pageSize);
}));

router.get('/users/:id', wrap(async function (req, res) {
  const u = await db.queryOne('SELECT * FROM users WHERE id = ? LIMIT 1', [req.params.id]);
  if (!u) return fail(res, '用户不存在', 404);
  delete u.password_hash;
  u.orders = await db.query(
    'SELECT id, order_no, amount, status, created_at FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 10',
    [u.id]
  );
  u.admin = await db.queryOne('SELECT a.id, a.level_id, l.name AS level_name FROM admins a JOIN admin_levels l ON l.id = a.level_id WHERE a.user_id = ? LIMIT 1', [u.id]);
  ok(res, u);
}));

router.put('/users/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const u = await db.queryOne('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
  if (!u) return fail(res, '用户不存在', 404);
  const b = req.body || {};
  const fields = U.pick(b, ['nickname', 'company', 'region', 'email', 'admin_note', 'activity']);
  if (!Object.keys(fields).length) return fail(res, '没有需要修改的内容');
  const sets = Object.keys(fields).map(function (k) { return k + ' = ?'; });
  await db.execute('UPDATE users SET ' + sets.join(', ') + ' WHERE id = ?',
    Object.keys(fields).map(function (k) { return fields[k]; }).concat([id]));
  await logOperation(req.admin.id, 'users', 'update', id, fields, req);
  ok(res, { id });
}));

router.put('/users/:id/ban', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const b = req.body || {};
  const type = b.type === 'temp' ? 'temp' : 'permanent';
  const reason = String(b.reason || '违反平台规则').slice(0, 100);

  let until = null;
  if (type === 'temp') {
    const days = Number(b.days) > 0 ? Number(b.days) : 7;
    const d = new Date(Date.now() + days * 86400000);
    const p = function (n) { return n < 10 ? '0' + n : '' + n; };
    until = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  const result = await db.execute(
    "UPDATE users SET status = 0, ban_type = ?, ban_until = ?, ban_reason = ? WHERE id = ?",
    [type, until, reason, id]
  );
  if (!result.affectedRows) return fail(res, '用户不存在', 404);
  await logOperation(req.admin.id, 'users', 'ban', id, { type, until, reason }, req);
  ok(res, { id, type, until, reason });
}));

router.put('/users/:id/unban', requireWrite, wrap(async function (req, res) {
  const result = await db.execute(
    'UPDATE users SET status = 1, ban_type = NULL, ban_until = NULL, ban_reason = NULL WHERE id = ?',
    [req.params.id]
  );
  if (!result.affectedRows) return fail(res, '用户不存在', 404);
  await logOperation(req.admin.id, 'users', 'unban', req.params.id, null, req);
  ok(res, { id: Number(req.params.id), status: 1 });
}));

router.post('/users/batch-ban', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const ids = (b.ids || []).map(Number).filter(Boolean);
  if (!ids.length) return fail(res, '请选择用户');
  const type = b.type === 'temp' ? 'temp' : 'permanent';
  const reason = String(b.reason || '违反平台规则').slice(0, 100);
  let until = null;
  if (type === 'temp') {
    const days = Number(b.days) > 0 ? Number(b.days) : 7;
    const d = new Date(Date.now() + days * 86400000);
    const p = function (n) { return n < 10 ? '0' + n : '' + n; };
    until = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  await db.execute("UPDATE users SET status = 0, ban_type = ?, ban_until = ?, ban_reason = ? WHERE id IN (?)",
    [type, until, reason, ids]);
  await logOperation(req.admin.id, 'users', 'batch-ban', ids.join(','), { type, reason }, req);
  ok(res, { updated: ids.length, type, until });
}));

router.post('/users/batch-unban', requireWrite, wrap(async function (req, res) {
  const ids = ((req.body || {}).ids || []).map(Number).filter(Boolean);
  if (!ids.length) return fail(res, '请选择用户');
  await db.execute('UPDATE users SET status = 1, ban_type = NULL, ban_until = NULL, ban_reason = NULL WHERE id IN (?)', [ids]);
  await logOperation(req.admin.id, 'users', 'batch-unban', ids.join(','), null, req);
  ok(res, { updated: ids.length });
}));

router.post('/users/batch-delete', requireDelete, wrap(async function (req, res) {
  const ids = ((req.body || {}).ids || []).map(Number).filter(Boolean);
  if (!ids.length) return fail(res, '请选择用户');
  await db.execute('DELETE FROM users WHERE id IN (?)', [ids]);
  await logOperation(req.admin.id, 'users', 'batch-delete', ids.join(','), null, req);
  ok(res, { deleted: ids.length });
}));

router.delete('/users/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM users WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'users', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 在线预约 ================= */
router.get('/appointments', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 20);
  const where = ['1=1'];
  const params = [];
  if (req.query.status !== undefined && req.query.status !== '') {
    where.push('status = ?'); params.push(Number(req.query.status));
  }
  const whereSql = ' WHERE ' + where.join(' AND ');
  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM appointments' + whereSql, params);
  // 未处理的（status = 0）置顶，其余按时间倒序
  const list = await db.query(
    'SELECT * FROM appointments' + whereSql
    + ' ORDER BY CASE WHEN status = 0 THEN 0 ELSE 1 END ASC, status ASC, created_at DESC LIMIT ? OFFSET ?',
    params.concat([pageSize, offset])
  );
  page(res, list, totalRow.n, pageNo, pageSize);
}));

/* 批量删除预约 */
router.post('/appointments/batch-delete', requireDelete, wrap(async function (req, res) {
  const ids = (req.body || {}).ids;
  if (!Array.isArray(ids) || !ids.length) return fail(res, '请选择要删除的预约');
  const clean = ids.map(Number).filter(function (n) { return n > 0; });
  if (!clean.length) return fail(res, '请选择要删除的预约');

  const result = await db.execute(
    'DELETE FROM appointments WHERE id IN (' + clean.map(function () { return '?'; }).join(',') + ')',
    clean
  );
  await logOperation(req.admin.id, 'appointments', 'batch-delete', null, { ids: clean }, req);
  ok(res, { deleted: result.affectedRows });
}));

router.put('/appointments/:id/status', requireWrite, wrap(async function (req, res) {
  const status = Number((req.body || {}).status);
  if (!(status >= 0 && status <= 3)) return fail(res, '状态不合法');
  const result = await db.execute('UPDATE appointments SET status = ?, handled_by = ? WHERE id = ?',
    [status, req.admin.real_name, req.params.id]);
  if (!result.affectedRows) return fail(res, '预约不存在', 404);
  await logOperation(req.admin.id, 'appointments', 'update', req.params.id, { status }, req);
  ok(res, { id: Number(req.params.id), status });
}));

router.delete('/appointments/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM appointments WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'appointments', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 联系通道 ================= */
router.get('/contacts', wrap(async function (req, res) {
  ok(res, await db.query('SELECT * FROM contact_channels ORDER BY sort ASC, id ASC'));
}));

/** 图标库：扫描 assets/images/icons 目录 */
router.get('/icons', wrap(async function (req, res) {
  const fs = require('fs');
  const path = require('path');
  const env = require('../../config/env');
  const dir = path.join(env.siteDir, 'assets', 'images', 'icons');

  let files = [];
  try {
    files = fs.readdirSync(dir).filter(function (f) { return /\.(svg|png|webp|jpg|jpeg)$/i.test(f); });
  } catch (e) { files = []; }

  const list = files.sort().map(function (f) {
    return {
      name: f.replace(/\.[^.]+$/, ''),
      file: f,
      path: 'assets/images/icons/' + f
    };
  });
  ok(res, list);
}));

router.post('/contacts', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  if (!b.title || !b.channel_value) return fail(res, '名称和内容不能为空');
  const result = await db.execute(
    'INSERT INTO contact_channels (type, title, channel_value, icon, visible, sort) VALUES (?,?,?,?,?,?)',
    [b.type || 'phone', String(b.title).slice(0, 50), String(b.channel_value).slice(0, 255),
     b.icon ? String(b.icon).slice(0, 255) : null,
     b.visible === undefined ? 1 : Number(b.visible), Number(b.sort) || 0]
  );
  await logOperation(req.admin.id, 'contacts', 'create', result.insertId, { title: b.title }, req);
  ok(res, { id: result.insertId }, 201);
}));

router.put('/contacts/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const old = await db.queryOne('SELECT * FROM contact_channels WHERE id = ? LIMIT 1', [id]);
  if (!old) return fail(res, '通道不存在', 404);
  const b = req.body || {};
  await db.execute(
    'UPDATE contact_channels SET type=?, title=?, channel_value=?, icon=?, visible=?, sort=? WHERE id=?',
    [b.type || old.type, b.title === undefined ? old.title : b.title,
     b.channel_value === undefined ? old.channel_value : b.channel_value,
     b.icon === undefined ? old.icon : (b.icon ? String(b.icon).slice(0, 255) : null),
     b.visible === undefined ? old.visible : Number(b.visible),
     b.sort === undefined ? old.sort : Number(b.sort) || 0,
     id]
  );
  await logOperation(req.admin.id, 'contacts', 'update', id, null, req);
  ok(res, { id });
}));

router.delete('/contacts/:id', requireDelete, wrap(async function (req, res) {
  await db.execute('DELETE FROM contact_channels WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'contacts', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 管理员 ================= */
router.get('/levels', wrap(async function (req, res) {
  ok(res, await db.query('SELECT * FROM admin_levels ORDER BY id ASC'));
}));

router.get('/admins', wrap(async function (req, res) {
  const rows = await db.query(
    `SELECT a.id, a.user_id, a.level_id, a.status, a.last_login_at, a.login_count,
            u.username, u.nickname AS real_name, u.phone, u.email,
            l.name AS level_name
       FROM admins a
       JOIN admin_levels l ON l.id = a.level_id
       JOIN users u ON u.id = a.user_id
      ORDER BY a.id ASC`
  );
  ok(res, rows);
}));

router.post('/admins', requireWrite, wrap(async function (req, res) {
  if (req.admin.level_id !== 1) return fail(res, '只有「管理」等级可以添加管理员', 403);
  const b = req.body || {};
  const userId = Number(b.userId);
  const level = Number(b.level) || 2;
  if (!userId) return fail(res, '请选择用户');

  const user = await db.queryOne('SELECT id, username, nickname FROM users WHERE id = ? LIMIT 1', [userId]);
  if (!user) return fail(res, '用户不存在', 404);

  const exists = await db.queryOne('SELECT id FROM admins WHERE user_id = ? LIMIT 1', [userId]);
  if (exists) return fail(res, '该用户已经是管理员了');

  const result = await db.execute(
    'INSERT INTO admins (user_id, level_id, status) VALUES (?,?,1)',
    [userId, level]
  );
  await logOperation(req.admin.id, 'admins', 'create', result.insertId, { userId, level }, req);
  ok(res, { id: result.insertId }, 201);
}));

router.put('/admins/:id', requireWrite, wrap(async function (req, res) {
  if (req.admin.level_id !== 1) return fail(res, '只有「管理」等级可以修改管理员', 403);
  const id = Number(req.params.id);
  const b = req.body || {};
  const old = await db.queryOne('SELECT * FROM admins WHERE id = ? LIMIT 1', [id]);
  if (!old) return fail(res, '管理员不存在', 404);

  await db.execute(
    'UPDATE admins SET level_id = ?, status = ? WHERE id = ?',
    [b.level === undefined ? old.level_id : Number(b.level),
     b.status === undefined ? old.status : Number(b.status),
     id]
  );
  await logOperation(req.admin.id, 'admins', 'update', id, b, req);
  ok(res, { id });
}));

router.delete('/admins/:id', requireDelete, wrap(async function (req, res) {
  if (req.admin.level_id !== 1) return fail(res, '只有「管理」等级可以删除管理员', 403);
  if (Number(req.params.id) === req.admin.id) return fail(res, '不能删除自己');
  await db.execute('DELETE FROM admins WHERE id = ?', [req.params.id]);
  await logOperation(req.admin.id, 'admins', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* ================= 站点设置 ================= */
router.get('/settings', wrap(async function (req, res) {
  const rows = await db.query('SELECT skey, svalue FROM settings');
  const obj = {};
  rows.forEach(function (r) { obj[r.skey] = r.svalue; });
  ok(res, obj);
}));

router.put('/settings', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const keys = Object.keys(b);
  if (!keys.length) return fail(res, '没有需要保存的内容');
  for (const k of keys) {
    await db.execute(
      'INSERT INTO settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)',
      [k, String(b[k] == null ? '' : b[k])]
    );
  }
  require('../../utils/settings').clear();

  // 站点设置里的电话/邮箱/地址改了之后，同步到「联系通道」里同类目的第一条，
  // 避免出现"后台改了号，联系我们页面还是旧的"
  const SYNC = [
    ['site_phone', 'phone'],
    ['site_email', 'email'],
    ['site_address', 'address'],
    ['footer_hours', 'hours']
  ];
  for (const [key, type] of SYNC) {
    if (b[key] === undefined) continue;
    const val = String(b[key] || '').trim();
    if (!val) continue;
    await db.execute(
      'UPDATE contact_channels SET channel_value = ? WHERE type = ? ORDER BY sort ASC, id ASC LIMIT 1',
      [val, type]
    );
  }

  await logOperation(req.admin.id, 'settings', 'update', null, keys, req);
  ok(res, { updated: keys.length });
}));

module.exports = router;
