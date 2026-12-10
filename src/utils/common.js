'use strict';

/**
 * 通用小工具
 */

/** 分页参数 */
function pagination(query, defaultSize) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize, 10) || defaultSize || 20));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/** 只取白名单字段，忽略 undefined */
function pick(source, keys) {
  const out = {};
  keys.forEach(function (k) {
    if (source[k] !== undefined) out[k] = source[k];
  });
  return out;
}

function requireFields(body, fields) {
  const missing = fields.filter(function (f) {
    const v = body[f];
    return v === undefined || v === null || String(v).trim() === '';
  });
  return missing;
}

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
}

function isPhone(v) {
  // 允许国际格式：+14155551234 / 14155551234 / 13800001111
  return /^\+?\d{6,15}$/.test(String(v || ''));
}

/** 今天的日期字符串 YYYY-MM-DD（本地时区） */
function today() {
  const d = new Date();
  const p = function (n) { return n < 10 ? '0' + n : '' + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/** 生成订单号 YC + yyyyMMdd + 6 位序号 */
function orderNo(seq) {
  const d = new Date();
  const p = function (n) { return n < 10 ? '0' + n : '' + n; };
  const stamp = '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  return 'YC' + stamp + String(seq).padStart(6, '0');
}

/** 从 UA 粗判爬虫 */
function isBot(ua) {
  return /bot|spider|crawl|slurp|bingpreview|headless|phantom|python-requests|curl|wget/i.test(String(ua || ''));
}

/** 客户端 IP */
function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress) || '';
}

/** 简单的 LIKE 参数 */
function like(keyword) {
  return '%' + String(keyword).replace(/[%_]/g, '\\$&') + '%';
}

module.exports = { pagination, pick, requireFields, isEmail, isPhone, today, orderNo, isBot, clientIp, like };
