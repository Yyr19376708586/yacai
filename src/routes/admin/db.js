/* 数据库可视化：表列表、分页浏览、行编辑、行删除
   仅最高管理员（level_id = 1）可用 */
'use strict';

const express = require('express');
const db = require('../../config/db');
const { ok, fail, wrap } = require('../../utils/respond');
const { logOperation } = require('../../middlewares/auth');

const router = express.Router();

/* 这些表不允许在这里改，避免把系统搞挂 */
const BLOCK_WRITE = ['sessions'];

function onlyTop(req, res) {
  if (!req.admin || Number(req.admin.level_id) !== 1) {
    fail(res, '只有最高管理员可以访问数据库', 403, 'FORBIDDEN');
    return false;
  }
  return true;
}

function ident(name) {
  return '`' + String(name).replace(/`/g, '') + '`';
}

async function tableExists(name) {
  const row = await db.queryOne(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND TABLE_TYPE = ?',
    [name, 'BASE TABLE']
  );
  return !!row;
}

async function columnsOf(name) {
  return db.query(
    'SELECT COLUMN_NAME AS name, DATA_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_KEY AS colKey, ' +
    'COLUMN_DEFAULT AS def, COLUMN_COMMENT AS comment, CHARACTER_MAXIMUM_LENGTH AS maxLen ' +
    'FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
    [name]
  );
}

/* GET /admin/db/tables */
router.get('/tables', wrap(async function (req, res) {
  if (!onlyTop(req, res)) return;

  const rows = await db.query(
    'SELECT TABLE_NAME AS name, TABLE_ROWS AS rowEst, TABLE_COMMENT AS comment ' +
    'FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = ? ORDER BY TABLE_NAME',
    ['BASE TABLE']
  );

  /* 精确行数（估算值不准） */
  const out = [];
  for (const r of rows) {
    let count = 0;
    try {
      const c = await db.queryOne('SELECT COUNT(*) AS n FROM ' + ident(r.name));
      count = c ? Number(c.n) : 0;
    } catch (e) { /* 忽略 */ }
    out.push({ name: r.name, rows: count, comment: r.comment || '', writable: BLOCK_WRITE.indexOf(r.name) < 0 });
  }
  ok(res, out);
}));

/* GET /admin/db/:table?page=1&pageSize=30&q=&order= */
router.get('/:table', wrap(async function (req, res) {
  if (!onlyTop(req, res)) return;
  const table = String(req.params.table || '');
  if (!(await tableExists(table))) return fail(res, '表不存在', 404, 'NO_TABLE');

  const cols = await columnsOf(table);
  const pk = (cols.filter(function (c) { return c.colKey === 'PRI'; })[0] || {}).name || 'id';
  const pkCol = cols.filter(function (c) { return c.name === pk; })[0];

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(10, parseInt(req.query.pageSize, 10) || 30));
  const q = String(req.query.q || '').trim();

  const where = [];
  const args = [];
  if (q) {
    /* 所有文本列都可搜 */
    const textCols = cols.filter(function (c) {
      return ['varchar', 'char', 'text', 'mediumtext', 'longtext', 'enum'].indexOf(c.type) >= 0;
    }).map(function (c) { return ident(c.name) + ' LIKE ?'; });
    if (textCols.length) {
      where.push('(' + textCols.join(' OR ') + ')');
      textCols.forEach(function () { args.push('%' + q + '%'); });
    }
  }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';

  const totalRow = await db.queryOne('SELECT COUNT(*) AS n FROM ' + ident(table) + w, args);
  const list = await db.query(
    'SELECT * FROM ' + ident(table) + w + ' ORDER BY ' + ident(pk) + ' DESC LIMIT ? OFFSET ?',
    args.concat([pageSize, (page - 1) * pageSize])
  );

  ok(res, {
    table: table,
    pk: pk,
    pkIsNumeric: pkCol ? ['int', 'bigint', 'smallint', 'tinyint', 'mediumint', 'decimal', 'float', 'double'].indexOf(pkCol.type) >= 0 : true,
    writable: BLOCK_WRITE.indexOf(table) < 0,
    columns: cols,
    list: list,
    total: totalRow ? Number(totalRow.n) : 0,
    page: page,
    pageSize: pageSize
  });
}));

/* PUT /admin/db/:table/:id  body: { values: { col: val } } */
router.put('/:table/:id', wrap(async function (req, res) {
  if (!onlyTop(req, res)) return;
  const table = String(req.params.table || '');
  const id = String(req.params.id || '');
  if (!(await tableExists(table))) return fail(res, '表不存在', 404, 'NO_TABLE');
  if (BLOCK_WRITE.indexOf(table) >= 0) return fail(res, '该表不允许在此修改', 403, 'READONLY');

  const cols = await columnsOf(table);
  const pk = (cols.filter(function (c) { return c.colKey === 'PRI'; })[0] || {}).name;
  if (!pk) return fail(res, '该表没有主键，无法定位行', 400, 'NO_PK');

  const values = (req.body || {}).values || {};
  const names = Object.keys(values).filter(function (n) {
    return n !== pk && cols.some(function (c) { return c.name === n; });
  });
  if (!names.length) return fail(res, '没有需要修改的字段', 400, 'EMPTY');

  const sets = names.map(function (n) { return ident(n) + ' = ?'; });
  const args = names.map(function (n) {
    const v = values[n];
    return (v === '' || v === undefined) ? null : v;
  });
  args.push(id);

  await db.execute(
    'UPDATE ' + ident(table) + ' SET ' + sets.join(', ') + ' WHERE ' + ident(pk) + ' = ? LIMIT 1',
    args
  );

  try {
    await logOperation(req.admin.id, 'db', 'update', null,
      table + '#' + id + ' 字段：' + names.join(','), req);
  } catch (e) { /* 忽略 */ }

  ok(res, { updated: names.length, table: table, id: id });
}));

/* DELETE /admin/db/:table/:id */
router.delete('/:table/:id', wrap(async function (req, res) {
  if (!onlyTop(req, res)) return;
  const table = String(req.params.table || '');
  const id = String(req.params.id || '');
  if (!(await tableExists(table))) return fail(res, '表不存在', 404, 'NO_TABLE');
  if (BLOCK_WRITE.indexOf(table) >= 0) return fail(res, '该表不允许在此修改', 403, 'READONLY');

  const cols = await columnsOf(table);
  const pk = (cols.filter(function (c) { return c.colKey === 'PRI'; })[0] || {}).name;
  if (!pk) return fail(res, '该表没有主键', 400, 'NO_PK');

  const r = await db.execute('DELETE FROM ' + ident(table) + ' WHERE ' + ident(pk) + ' = ? LIMIT 1', [id]);
  try {
    await logOperation(req.admin.id, 'db', 'delete', null, table + '#' + id, req);
  } catch (e) { /* 忽略 */ }

  ok(res, { deleted: r.affectedRows || 0 });
}));

module.exports = router;
