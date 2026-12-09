'use strict';

/**
 * 极简限流（内存版）
 *
 * 用来挡短信轰炸：同一手机号、同一 IP 各自的发送频率。
 * 单进程足够用；将来上多进程/多机时换成 Redis。
 */

const buckets = new Map();

function hit(key, windowMs) {
  const now = Date.now();
  const list = (buckets.get(key) || []).filter(function (t) { return now - t < windowMs; });
  list.push(now);
  buckets.set(key, list);
  return list.length;
}

/**
 * 检查是否超限
 * @param {string} key 维度，如 sms:phone:138...
 * @param {number} limit 窗口内最多次数
 * @param {number} windowMs 窗口长度
 * @returns {{ok:boolean, retryAfter?:number}}
 */
function check(key, limit, windowMs) {
  const now = Date.now();
  const list = (buckets.get(key) || []).filter(function (t) { return now - t < windowMs; });
  buckets.set(key, list);

  if (list.length >= limit) {
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - list[0])) / 1000) };
  }
  return { ok: true };
}

/** 记录一次 */
function record(key) { hit(key, 60 * 60 * 1000); }

/** 定期清理，避免内存无限增长 */
setInterval(function () {
  const now = Date.now();
  buckets.forEach(function (list, key) {
    const alive = list.filter(function (t) { return now - t < 60 * 60 * 1000; });
    if (alive.length) buckets.set(key, alive); else buckets.delete(key);
  });
}, 10 * 60 * 1000).unref();

module.exports = { check, record };
