'use strict';

/**
 * 前台用户中心：资料、我的订单、下单
 */
const express = require('express');
const db = require('../config/db');
const env = require('../config/env');
const { ok, fail, page, wrap } = require('../utils/respond');
const U = require('../utils/common');
const settings = require('../utils/settings');
const rateLimit = require('../utils/rate-limit');
const { requireUser } = require('../middlewares/auth');

const router = express.Router();
router.use(requireUser);

/* ---------------- 资料 ---------------- */
router.get('/profile', wrap(async function (req, res) {
  ok(res, req.user);
}));

router.put('/profile', wrap(async function (req, res) {
  const b = req.body || {};
  const fields = U.pick(b, ['nickname', 'company', 'email', 'region', 'wechat']);
  if (fields.email && !U.isEmail(fields.email)) return fail(res, '邮箱格式不正确');
  if (!Object.keys(fields).length) return fail(res, '没有需要修改的内容');

  // 邮箱、微信用作登录身份，必须全局唯一
  if (fields.email) {
    const dupEmail = await db.queryOne('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1', [fields.email, req.user.id]);
    if (dupEmail) return fail(res, '该邮箱已被其他账号使用', 409, 'EMAIL_TAKEN');
  }
  if (fields.wechat) {
    const dupWx = await db.queryOne('SELECT id FROM users WHERE wechat = ? AND id <> ? LIMIT 1', [fields.wechat, req.user.id]);
    if (dupWx) return fail(res, '该微信号已被其他账号绑定', 409, 'WECHAT_TAKEN');
  }

  const sets = Object.keys(fields).map(function (k) { return k + ' = ?'; });
  await db.execute('UPDATE users SET ' + sets.join(', ') + ' WHERE id = ?',
    Object.keys(fields).map(function (k) { return fields[k]; }).concat([req.user.id]));

  ok(res, await db.queryOne('SELECT * FROM users WHERE id = ?', [req.user.id]));
}));

/* ---------------- 我的订单 ---------------- */
router.get('/orders', wrap(async function (req, res) {
  const { page: pageNo, pageSize, offset } = U.pagination(req.query, 10);
  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM orders WHERE user_id = ?', [req.user.id]);
  const list = await db.query(
    `SELECT id, order_no, contact_name, phone, region, address, remark, admin_note, admin_note_at, amount, status, pay_method, created_at
       FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
    [req.user.id, pageSize, offset]
  );
  if (list.length) {
    const ids = list.map(function (o) { return o.id; });
    const items = await db.query('SELECT order_id, title, price, qty_kg, subtotal FROM order_items WHERE order_id IN (?)', [ids]);
    const map = {};
    items.forEach(function (i) { (map[i.order_id] = map[i.order_id] || []).push(i); });
    list.forEach(function (o) { o.items = map[o.id] || []; });
  }
  page(res, list, totalRow.n, pageNo, pageSize);
}));

/* ---------------- 订单详情（含状态记录） ---------------- */
router.get('/orders/:id(\\d+)', wrap(async function (req, res) {
  const o = await db.queryOne(
    'SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1',
    [req.params.id, req.user.id]
  );
  if (!o) return fail(res, '订单不存在', 404);

  o.items = await db.query('SELECT * FROM order_items WHERE order_id = ?', [o.id]);
  o.logs = await db.query(
    'SELECT from_status, to_status, remark, created_at FROM order_status_logs WHERE order_id = ? ORDER BY id ASC',
    [o.id]
  );
  ok(res, o);
}));

/* ---------------- 修改收货信息（未发货前可改） ---------------- */
router.put('/orders/:id(\\d+)/address', wrap(async function (req, res) {
  const o = await db.queryOne(
    'SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1',
    [req.params.id, req.user.id]
  );
  if (!o) return fail(res, '订单不存在', 404);
  if (o.status >= 2) return fail(res, '订单已发货，如需修改请联系客服', 400, 'NOT_EDITABLE');

  const b = req.body || {};
  const name = String(b.contactName || '').trim();
  const phone = String(b.phone || '').trim();
  const address = String(b.address || '').trim();

  if (!name) return fail(res, '请填写联系人');
  if (!U.isPhone(phone)) return fail(res, '请填写有效的手机号');
  if (address.length < 5) return fail(res, '请填写详细地址');

  await db.execute(
    'UPDATE orders SET contact_name = ?, phone = ?, address = ? WHERE id = ?',
    [name.slice(0, 50), phone, address.slice(0, 255), o.id]
  );
  await db.execute(
    'INSERT INTO order_status_logs (order_id, from_status, to_status, admin_id, remark) VALUES (?,?,?,NULL,?)',
    [o.id, o.status, o.status, '用户修改收货信息']
  );

  ok(res, { id: o.id, contact_name: name, phone: phone, address: address });
}));

/* ---------------- 取消订单（仅待处理） ---------------- */
router.post('/orders/:id(\\d+)/cancel', wrap(async function (req, res) {
  const o = await db.queryOne(
    'SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1',
    [req.params.id, req.user.id]
  );
  if (!o) return fail(res, '订单不存在', 404);
  // 已发货及之后的状态不允许自助取消
  if (o.status >= 2) return fail(res, '订单已发货，无法取消，如需帮助请联系客服', 400, 'NOT_CANCELABLE');

  await db.transaction(async function (conn) {
    await conn.query('UPDATE orders SET status = 5 WHERE id = ?', [o.id]);
    await conn.query(
      'INSERT INTO order_status_logs (order_id, from_status, to_status, admin_id, remark) VALUES (?,?,?,NULL,?)',
      [o.id, o.status, 5, '用户取消订单']
    );
  });

  ok(res, { id: o.id, status: 5 });
}));

/* ---------------- 下单 ---------------- */
router.post('/orders', wrap(async function (req, res) {
  const b = req.body || {};
  const user = req.user;

  // 总开关：后台「一键关闭订购」
  const orderEnabled = await settings.get('order_enabled', '1');
  if (String(orderEnabled) === '0') {
    return fail(res, '目前订购功能已关闭，请直接联系客服或在线预约', 403, 'ORDER_DISABLED');
  }

  // 限单校验
  if (user.status === 0) {
    let reason = user.ban_reason || '违反平台规则';
    let expired = false;
    if (user.ban_type === 'temp' && user.ban_until) {
      const end = new Date(String(user.ban_until) + 'T23:59:59');
      expired = Date.now() > end.getTime();
      if (!expired) reason += '，预计 ' + user.ban_until + ' 自动恢复';
    }
    if (!expired) {
      return fail(res, '该账号已被限制下单：' + reason, 403, 'ORDER_BLOCKED');
    }
  }

  const productId = Number(b.productId);
  const qtyKg = Number(b.qtyKg);
  const region = b.region === 'intl' ? 'intl' : 'cn';
  if (!productId) return fail(res, '请选择产品');
  if (!qtyKg || qtyKg < 25) return fail(res, '起订量 25 kg');

  const quantityLimitText = '';
  void quantityLimitText;
  const product = await db.queryOne('SELECT * FROM products WHERE id = ? AND status = 1 LIMIT 1', [productId]);
  if (!product) return fail(res, '产品不存在或已下架', 404);

  // 限购：商品单独设置优先，没设就用后台的全局默认
  const globalCn = await settings.getNumber('order_limit_cn', 500);
  const globalIntl = await settings.getNumber('order_limit_intl', 100);
  const limit = region === 'cn'
    ? (Number(product.limit_cn) || globalCn)
    : (Number(product.limit_intl) || globalIntl);

  if (qtyKg > limit) {
    return fail(res, (region === 'cn' ? '国内' : '海外') + '单笔限购 ' + limit + ' kg，大批量请在线预约', 400, 'OVER_LIMIT');
  }

  const name = String(b.contactName || user.nickname || '').trim();
  const phone = String(b.phone || user.phone || '').trim();
  if (!name) return fail(res, '请填写联系人');
  if (!U.isPhone(phone)) return fail(res, '请填写有效手机号');

  const amount = Math.round(product.price * qtyKg / 1000 * 100) / 100;
  const todayCount = await db.queryOne('SELECT COUNT(*) AS n FROM orders WHERE DATE(created_at) = CURDATE()');
  const orderNo = U.orderNo(todayCount.n + 1);

  const orderId = await db.transaction(async function (conn) {
    const [result] = await conn.query(
      `INSERT INTO orders (order_no, user_id, contact_name, phone, region, address, remark, amount, status, pay_method)
       VALUES (?,?,?,?,?,?,?,?,0,?)`,
      [orderNo, user.id, name, phone, region,
       String(b.address || '').slice(0, 255), String(b.remark || '').slice(0, 255),
       amount, String(b.payMethod || '').slice(0, 30)]
    );
    await conn.query(
      'INSERT INTO order_items (order_id, product_id, title, price, qty_kg, subtotal) VALUES (?,?,?,?,?,?)',
      [result.insertId, product.id, product.title, product.price, qtyKg, amount]
    );
    await conn.query(
      'INSERT INTO order_status_logs (order_id, from_status, to_status, remark) VALUES (?,NULL,0,?)',
      [result.insertId, '用户下单']
    );
    await conn.query('UPDATE products SET sales = sales + ? WHERE id = ?', [qtyKg, product.id]);
    await conn.query(
      'UPDATE users SET orders_count = orders_count + 1, total_amount = total_amount + ? WHERE id = ?',
      [amount, user.id]
    );
    return result.insertId;
  });

  ok(res, { id: orderId, orderNo, amount, qtyKg }, 201);
}));

/* ---------------- 社交账号绑定 ---------------- */
const BIND_FIELDS = {
  wechat: { column: 'wechat', label: '微信', max: 50 },
  google: { column: 'google_id', label: 'Google', max: 80 },
  facebook: { column: 'facebook_id', label: 'Facebook', max: 80 }
};

/* 绑定前查重：前端输入时实时提示，避免提交后才报错 */
router.get('/bindings/check', wrap(async function (req, res) {
  const type = String(req.query.type || '');
  const value = String(req.query.value || '').trim();

  const conf = BIND_FIELDS[type] ||
    (type === 'email' ? { column: 'email', label: '邮箱' } :
     type === 'phone' ? { column: 'phone', label: '手机号' } : null);
  if (!conf) return fail(res, '不支持的类型');
  if (!value) return fail(res, '请填写账号');

  // 简单限流，防止被用来批量探测哪些账号已被占用
  const key = 'bindcheck:' + req.user.id;
  const gate = rateLimit.check(key, 30, 60 * 1000);
  if (!gate.ok) return fail(res, '查询过于频繁，请稍后再试', 429, 'TOO_MANY');
  rateLimit.record(key);

  const dup = await db.queryOne(
    'SELECT id FROM users WHERE ' + conf.column + ' = ? AND id <> ? LIMIT 1',
    [value, req.user.id]
  );

  ok(res, { available: !dup, type: type, label: conf.label });
}));
router.put('/bindings/:type', wrap(async function (req, res) {
  const type = req.params.type;
  const conf = BIND_FIELDS[type];
  if (!conf) return fail(res, '不支持绑定该类型');

  const value = String((req.body || {}).value || '').trim();
  if (!value) return fail(res, '请填写账号');
  if (value.length > conf.max) return fail(res, conf.label + ' 账号太长');

  // 所有第三方身份都必须全局唯一（微信用作登录凭据，同样不允许重复）
  const dup = await db.queryOne(
    'SELECT id FROM users WHERE ' + conf.column + ' = ? AND id <> ? LIMIT 1',
    [value, req.user.id]
  );
  if (dup) return fail(res, '该 ' + conf.label + ' 账号已被其他用户绑定', 409, 'IDENTITY_TAKEN');

  await db.execute('UPDATE users SET ' + conf.column + ' = ? WHERE id = ?', [value, req.user.id]);
  ok(res, { type, value });
}));

router.delete('/bindings/:type', wrap(async function (req, res) {
  const type = req.params.type;
  const conf = BIND_FIELDS[type];
  if (!conf) return fail(res, '不支持该类型');

  await db.execute('UPDATE users SET ' + conf.column + ' = NULL WHERE id = ?', [req.user.id]);
  ok(res, { type, unbound: true });
}));

/* ---------------- 收货地址 ---------------- */
router.get('/addresses', wrap(async function (req, res) {
  const list = await db.query(
    'SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
    [req.user.id]
  );
  ok(res, list);
}));

function cleanAddress(body) {
  return {
    receiver: String(body.receiver || '').trim().slice(0, 50),
    phone: String(body.phone || '').trim(),
    province: String(body.province || '').trim().slice(0, 50) || null,
    city: String(body.city || '').trim().slice(0, 50) || null,
    district: String(body.district || '').trim().slice(0, 50) || null,
    detail: String(body.detail || '').trim().slice(0, 255)
  };
}

router.post('/addresses', wrap(async function (req, res) {
  const count = await db.queryOne('SELECT COUNT(*) AS n FROM user_addresses WHERE user_id = ?', [req.user.id]);
  if (count.n >= 10) return fail(res, '最多保存 10 个地址');

  const a = cleanAddress(req.body || {});
  if (!a.receiver) return fail(res, '请填写收货人');
  if (!U.isPhone(a.phone)) return fail(res, '请填写有效的手机号');
  if (!a.detail) return fail(res, '请填写详细地址');

  const isDefault = count.n === 0 ? 1 : (Number((req.body || {}).is_default) ? 1 : 0);
  if (isDefault) await db.execute('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);

  const result = await db.execute(
    `INSERT INTO user_addresses (user_id, receiver, phone, province, city, district, detail, is_default)
     VALUES (?,?,?,?,?,?,?,?)`,
    [req.user.id, a.receiver, a.phone, a.province, a.city, a.district, a.detail, isDefault]
  );
  ok(res, { id: result.insertId }, 201);
}));

router.put('/addresses/:id', wrap(async function (req, res) {
  const id = Number(req.params.id);
  const old = await db.queryOne('SELECT * FROM user_addresses WHERE id = ? AND user_id = ? LIMIT 1', [id, req.user.id]);
  if (!old) return fail(res, '地址不存在', 404);

  const a = cleanAddress(Object.assign({}, old, req.body || {}));
  if (!a.receiver) return fail(res, '请填写收货人');
  if (!U.isPhone(a.phone)) return fail(res, '请填写有效的手机号');
  if (!a.detail) return fail(res, '请填写详细地址');

  const isDefault = (req.body || {}).is_default === undefined ? old.is_default : (Number(req.body.is_default) ? 1 : 0);
  if (isDefault) await db.execute('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);

  await db.execute(
    `UPDATE user_addresses SET receiver=?, phone=?, province=?, city=?, district=?, detail=?, is_default=? WHERE id=?`,
    [a.receiver, a.phone, a.province, a.city, a.district, a.detail, isDefault, id]
  );
  ok(res, { id });
}));

router.put('/addresses/:id/default', wrap(async function (req, res) {
  const id = Number(req.params.id);
  const hit = await db.queryOne('SELECT id FROM user_addresses WHERE id = ? AND user_id = ? LIMIT 1', [id, req.user.id]);
  if (!hit) return fail(res, '地址不存在', 404);

  await db.execute('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
  await db.execute('UPDATE user_addresses SET is_default = 1 WHERE id = ?', [id]);
  ok(res, { id, is_default: 1 });
}));

router.delete('/addresses/:id', wrap(async function (req, res) {
  const id = Number(req.params.id);
  const old = await db.queryOne('SELECT * FROM user_addresses WHERE id = ? AND user_id = ? LIMIT 1', [id, req.user.id]);
  if (!old) return fail(res, '地址不存在', 404);

  await db.execute('DELETE FROM user_addresses WHERE id = ?', [id]);

  // 删掉的是默认地址，把剩下的第一个设为默认
  if (old.is_default) {
    const next = await db.queryOne(
      'SELECT id FROM user_addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.user.id]
    );
    if (next) await db.execute('UPDATE user_addresses SET is_default = 1 WHERE id = ?', [next.id]);
  }
  ok(res, { deleted: true });
}));

module.exports = router;
