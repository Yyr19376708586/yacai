/* 短信 / 邮件收发记录
   写日志永远不能影响主流程：所有异常吞掉 */
'use strict';

const db = require('../config/db');

function cut(v, n) {
  const s = String(v == null ? '' : v);
  return s.length > n ? s.slice(0, n) : s;
}

/* 验证码打码，避免把可用验证码写进库 */
function maskCode(text) {
  return String(text || '').replace(/\b\d{6}\b/g, '******');
}

function log(entry) {
  const e = entry || {};
  if (!e.channel) return;
  const row = [
    e.channel,
    cut(e.scene, 40),
    cut(e.account, 120),
    e.subject ? cut(e.subject, 200) : null,
    e.content ? cut(maskCode(e.content), 2000) : null,
    e.status === 'fail' ? 'fail' : 'ok',
    e.provider ? cut(e.provider, 40) : null,
    e.bizId ? cut(e.bizId, 80) : null,
    e.error ? cut(e.error, 255) : null,
    e.ip ? cut(e.ip, 64) : null,
    e.userId || null
  ];

  db.execute(
    'INSERT INTO message_logs (channel, scene, account, subject, content, status, provider, biz_id, error, ip, user_id) ' +
    'VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    row
  ).catch(function () { /* 忽略：日志失败不影响业务 */ });
}

module.exports = { log: log };
