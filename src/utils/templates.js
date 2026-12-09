'use strict';

/**
 * 消息模板（短信 / 邮件）
 *
 * 文案存在 message_templates 表，后台「消息模板」可改，
 * 代码里用 load(channel, code) 取模板 + render(body, vars) 渲染。
 */

const db = require('../config/db');

/** 缓存 60 秒，避免每次发短信都查库；后台改完最多一分钟生效 */
const cache = new Map();
const TTL = 60 * 1000;

async function load(channel, code) {
  const key = channel + ':' + code;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const row = await db.queryOne(
    'SELECT * FROM message_templates WHERE channel = ? AND code = ? LIMIT 1',
    [channel, code]
  );
  cache.set(key, { at: Date.now(), value: row });
  return row;
}

/** 后台保存后清缓存 */
function clearCache() { cache.clear(); }

/** 把 {{name}} 替换成变量值 */
function render(text, vars) {
  if (!text) return '';
  return String(text).replace(/\{\{\s*([\w.]+)\s*\}\}/g, function (m, key) {
    const v = vars && vars[key];
    return v === undefined || v === null ? '' : String(v);
  });
}

/** 取模板并渲染，返回 {subject, body, providerTemplate, enabled} */
async function build(channel, code, vars) {
  const tpl = await load(channel, code);
  if (!tpl) return null;
  return {
    enabled: !!tpl.enabled,
    subject: render(tpl.subject, vars),
    body: render(tpl.body, vars),
    providerTemplate: tpl.provider_template,
    name: tpl.name
  };
}

module.exports = { load, build, render, clearCache };
