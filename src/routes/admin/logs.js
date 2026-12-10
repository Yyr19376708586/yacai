/* 日志中心：短信/邮件收发记录 + 服务器日志
   只有最高管理员（level 1）能看服务器日志 */
'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../../config/db');
const env = require('../../config/env');
const { ok, fail, wrap } = require('../../utils/respond');

const router = express.Router();

/* 短信单价（元/条），用于估算花费 */
const SMS_PRICE = 0.06;

/* GET /api/admin/logs/messages */
router.get('/messages', wrap(async function (req, res) {
  const q = req.query || {};
  const channel = (q.channel === 'sms' || q.channel === 'email') ? q.channel : null;
  const status = (q.status === 'ok' || q.status === 'fail') ? q.status : null;
  const keyword = String(q.q || '').trim();

  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(10, parseInt(q.pageSize, 10) || 30));

  const where = [];
  const args = [];
  if (channel) { where.push('channel = ?'); args.push(channel); }
  if (status) { where.push('status = ?'); args.push(status); }
  if (keyword) {
    where.push('(account LIKE ? OR subject LIKE ? OR content LIKE ? OR scene LIKE ?)');
    const like = '%' + keyword + '%';
    args.push(like, like, like, like);
  }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM message_logs' + w, args);
  const list = await db.query(
    'SELECT id, channel, scene, account, subject, content, status, provider, biz_id, error, ip, user_id, created_at ' +
    'FROM message_logs' + w + ' ORDER BY id DESC LIMIT ? OFFSET ?',
    args.concat([pageSize, (page - 1) * pageSize])
  );

  ok(res, { list: list, total: totalRow ? totalRow.n : 0, page: page, pageSize: pageSize });
}));

/* GET /api/admin/logs/stats */
router.get('/stats', wrap(async function (req, res) {
  const today = await db.queryOne(
    "SELECT " +
    " SUM(channel='sms' AND status='ok') AS smsOk, " +
    " SUM(channel='sms' AND status='fail') AS smsFail, " +
    " SUM(channel='email' AND status='ok') AS mailOk, " +
    " SUM(channel='email' AND status='fail') AS mailFail " +
    "FROM message_logs WHERE DATE(created_at) = CURDATE()"
  );

  const total = await db.queryOne(
    "SELECT SUM(channel='sms' AND status='ok') AS smsOkTotal, SUM(channel='email' AND status='ok') AS mailOkTotal FROM message_logs"
  );

  const n = function (v) { return Number(v || 0); };
  const smsToday = n(today && today.smsOk);
  const smsAll = n(total && total.smsOkTotal);

  ok(res, {
    today: {
      sms: smsToday,
      smsFail: n(today && today.smsFail),
      email: n(today && today.mailOk),
      emailFail: n(today && today.mailFail),
      smsCost: +(smsToday * SMS_PRICE).toFixed(2)
    },
    allTime: {
      sms: smsAll,
      email: n(total && total.mailOkTotal),
      smsCost: +(smsAll * SMS_PRICE).toFixed(2)
    },
    price: { sms: SMS_PRICE, email: 0 }
  });
}));

/* GET /api/admin/logs/server?lines=200 —— 只给最高管理员 */
router.get('/server', wrap(async function (req, res) {
  if (!req.admin || Number(req.admin.level_id) !== 1) {
    return fail(res, '只有最高管理员可以查看服务器日志', 403, 'FORBIDDEN');
  }
  const lines = Math.min(2000, Math.max(50, parseInt(req.query.lines, 10) || 300));
  const file = path.join(env.root, 'console.log');

  if (!fs.existsSync(file)) return ok(res, { text: '（还没有日志文件）', lines: 0 });

  /* 只读文件尾部，避免整文件载入内存 */
  const stat = fs.statSync(file);
  const size = Math.min(stat.size, 512 * 1024);
  const buf = Buffer.alloc(size);
  const fd = fs.openSync(file, 'r');
  fs.readSync(fd, buf, 0, size, stat.size - size);
  fs.closeSync(fd);

  const text = buf.toString('utf8');
  const arr = text.split('\n').filter(Boolean);
  ok(res, { text: arr.slice(-lines).join('\n'), lines: arr.length });
}));

/* DELETE /api/admin/logs/messages?before=30 —— 清理 N 天前记录 */
router.delete('/messages', wrap(async function (req, res) {
  const days = Math.min(365, Math.max(1, parseInt(req.query.before, 10) || 30));
  const r = await db.execute('DELETE FROM message_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [days]);
  ok(res, { deleted: r.affectedRows || 0 });
}));

module.exports = router;
