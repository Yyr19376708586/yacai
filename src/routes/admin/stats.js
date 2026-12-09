'use strict';

/**
 * 后台统计：仪表盘 / 流量 / 用户
 */
const express = require('express');
const db = require('../../config/db');
const { ok, wrap } = require('../../utils/respond');
const { requireAdmin } = require('../../middlewares/auth');

const router = express.Router();
router.use(requireAdmin);

const ORDER_STATUS = ['待处理', '已确认', '已发货', '已收货', '已结款', '已取消'];

/** 生成时间桶 */
function buckets(range) {
  const out = [];
  const now = new Date();
  const pad = function (n) { return n < 10 ? '0' + n : '' + n; };

  if (range === '3m') {
    for (let i = 2; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({
        key: d.getFullYear() + '-' + pad(d.getMonth() + 1),
        label: (d.getMonth() + 1) + ' 月'
      });
    }
    return out;
  }

  if (range === '1y') {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({
        key: d.getFullYear() + '-' + pad(d.getMonth() + 1),
        label: (d.getMonth() + 1) + '月'
      });
    }
    return out;
  }

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    out.push({
      key: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
      label: pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    });
  }
  return out;
}

function rangeParams(range) {
  if (range === '3m') return { by: 'month', since: 'DATE_SUB(CURDATE(), INTERVAL 3 MONTH)' };
  if (range === '1y') return { by: 'month', since: 'DATE_SUB(CURDATE(), INTERVAL 12 MONTH)' };
  return { by: 'day', since: 'DATE_SUB(CURDATE(), INTERVAL 6 DAY)' };
}

/** 流量序列（PV / UV） */
async function trafficSeries(range) {
  const r = rangeParams(range);
  const bucketList = buckets(range);
  const expr = r.by === 'day' ? 'DATE(created_at)' : "DATE_FORMAT(created_at, '%Y-%m')";
  const rows = await db.query(
    `SELECT ${expr} AS k, COUNT(*) AS pv, COUNT(DISTINCT visitor_id) AS uv
       FROM page_views
      WHERE is_bot = 0 AND created_at >= ${r.since}
      GROUP BY k`
  );
  const map = {};
  rows.forEach(function (row) { map[row.k] = row; });
  return bucketList.map(function (b) {
    const hit = map[b.key] || { pv: 0, uv: 0 };
    return { date: b.label, pv: Number(hit.pv) || 0, uv: Number(hit.uv) || 0 };
  });
}

/* ---------------- 仪表盘 ---------------- */
router.get('/dashboard', wrap(async function (req, res) {
  const range = ['7d', '3m', '1y'].indexOf(req.query.range) >= 0 ? req.query.range : '7d';

  const todayOrder = await db.queryOne('SELECT COUNT(*) AS n FROM orders WHERE DATE(created_at) = CURDATE()');
  const allOrders = await db.queryOne('SELECT COUNT(*) AS n FROM orders');
  const amount = await db.queryOne('SELECT IFNULL(SUM(amount),0) AS n FROM orders WHERE status <> 5');
  const pending = await db.queryOne('SELECT COUNT(*) AS n FROM appointments WHERE status = 0');
  const userCount = await db.queryOne('SELECT COUNT(*) AS n FROM users');
  const banned = await db.queryOne('SELECT COUNT(*) AS n FROM users WHERE status = 0');

  const statusRows = await db.query('SELECT status, COUNT(*) AS n FROM orders GROUP BY status');
  const statusMap = {};
  statusRows.forEach(function (r) { statusMap[r.status] = Number(r.n); });
  const orderStatus = ORDER_STATUS.map(function (name, i) {
    return { status: i, name, count: statusMap[i] || 0 };
  });

  const recentOrders = await db.query(
    'SELECT id, order_no, contact_name, amount, status, created_at FROM orders ORDER BY id DESC LIMIT 5'
  );
  const pendingList = await db.query(
    'SELECT id, name, phone, company, content, created_at FROM appointments WHERE status = 0 ORDER BY id DESC LIMIT 5'
  );

  ok(res, {
    range,
    cards: {
      todayOrders: todayOrder.n,
      totalOrders: allOrders.n,
      totalAmount: Number(amount.n),
      pendingAppointments: pending.n,
      users: userCount.n,
      bannedUsers: banned.n
    },
    traffic: await trafficSeries(range),
    orderStatus,
    recentOrders,
    pendingAppointments: pendingList
  });
}));

/* ---------------- 流量 ---------------- */
router.get('/traffic', wrap(async function (req, res) {
  const range = ['7d', '3m', '1y'].indexOf(req.query.range) >= 0 ? req.query.range : '7d';
  ok(res, { range, list: await trafficSeries(range) });
}));

/* ---------------- 用户分析 ---------------- */
router.get('/users', wrap(async function (req, res) {
  const range = ['7d', '3m', '1y'].indexOf(req.query.range) >= 0 ? req.query.range : '7d';
  const r = rangeParams(range);
  const bucketList = buckets(range);
  const expr = r.by === 'day' ? 'DATE(created_at)' : "DATE_FORMAT(created_at, '%Y-%m')";

  const rows = await db.query(
    `SELECT ${expr} AS k, COUNT(*) AS n FROM users WHERE created_at >= ${r.since} GROUP BY k`
  );
  const map = {};
  rows.forEach(function (x) { map[x.k] = Number(x.n); });
  const trend = bucketList.map(function (b) { return { date: b.label, count: map[b.key] || 0 }; });

  const activityRows = await db.query('SELECT activity, COUNT(*) AS n FROM users GROUP BY activity');
  const actMap = { 0: 0, 1: 0, 2: 0, 3: 0 };
  activityRows.forEach(function (x) { actMap[x.activity] = Number(x.n); });

  const top = await db.query(
    'SELECT id, nickname, total_amount FROM users ORDER BY total_amount DESC LIMIT 5'
  );

  ok(res, {
    range,
    trend,
    activity: [
      { name: '高活跃', value: actMap[3] },
      { name: '中活跃', value: actMap[2] },
      { name: '低活跃', value: actMap[1] },
      { name: '沉睡', value: actMap[0] }
    ],
    topSpenders: top
  });
}));

module.exports = router;
