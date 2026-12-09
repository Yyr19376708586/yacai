'use strict';

/**
 * 站点设置读写（带 60 秒缓存）
 *
 * 后台改完设置后调用 clear() 立即生效。
 */

const db = require('../config/db');

const cache = new Map();
const TTL = 60 * 1000;

async function get(key, fallback) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value === undefined ? fallback : hit.value;

  const row = await db.queryOne('SELECT svalue FROM settings WHERE skey = ? LIMIT 1', [key]);
  const val = row ? row.svalue : undefined;
  cache.set(key, { at: Date.now(), value: val });
  return val === undefined || val === null || val === '' ? fallback : val;
}

async function getNumber(key, fallback) {
  const v = await get(key, null);
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

async function set(key, value) {
  await db.execute(
    'INSERT INTO settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue = VALUES(svalue)',
    [key, String(value == null ? '' : value)]
  );
  cache.delete(key);
}

function clear() { cache.clear(); }

module.exports = { get, getNumber, set, clear };
