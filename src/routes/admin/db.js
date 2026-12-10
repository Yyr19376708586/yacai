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

/* 查外键关系：本表指向别人（出）、别人指向本表（入） */
async function relationsOf(table) {
  const outbound = await db.query(
    'SELECT k.COLUMN_NAME AS col, k.REFERENCED_TABLE_NAME AS refTable, k.REFERENCED_COLUMN_NAME AS refCol ' +
    'FROM information_schema.KEY_COLUMN_USAGE k ' +
    'WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL',
    [table]
  );
  const inbound = await db.query(
    'SELECT k.TABLE_NAME AS tbl, k.COLUMN_NAME AS col ' +
    'FROM information_schema.KEY_COLUMN_USAGE k ' +
    'WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME = ? AND k.TABLE_NAME <> ?',
    [table, table]
  );
  return { outbound: outbound, inbound: inbound };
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

  const rel = await relationsOf(table);

  /* 标出哪些列是外键，前端要显示关联提示 */
  rel.outbound.forEach(function (r) {
    cols.forEach(function (c) {
      if (c.name === r.col) { c.fk = { table: r.refTable, column: r.refCol }; }
    });
  });

  ok(res, {
    table: table,
    pk: pk,
    relations: rel,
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

  /* 外键校验：填的值必须在被引用的表里存在 */
  const rel = await relationsOf(table);
  for (const r of rel.outbound) {
    if (names.indexOf(r.col) < 0) continue;
    const v = values[r.col];
    if (v === null || v === '') continue;              // 置空放行（字段可空时）
    const hit = await db.queryOne(
      'SELECT 1 AS ok FROM ' + ident(r.refTable) + ' WHERE ' + ident(r.refCol) + ' = ? LIMIT 1',
      [v]
    );
    if (!hit) {
      return fail(res, '字段 ' + r.col + ' 的值 ' + v + ' 在 ' + r.refTable + '.' + r.refCol + ' 里不存在', 400, 'FK_INVALID');
    }
  }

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

/* GET /admin/db/:table/:id/refs —— 删除前查这一行被谁引用 */
router.get('/:table/:id/refs', wrap(async function (req, res) {
  if (!onlyTop(req, res)) return;
  const table = String(req.params.table || '');
  const id = String(req.params.id || '');
  if (!(await tableExists(table))) return fail(res, '表不存在', 404, 'NO_TABLE');

  const rel = await relationsOf(table);
  const refs = [];
  for (const r of rel.inbound) {
    const c = await db.queryOne(
      'SELECT COUNT(*) AS n FROM ' + ident(r.tbl) + ' WHERE ' + ident(r.col) + ' = ?',
      [id]
    );
    const n = c ? Number(c.n) : 0;
    if (n > 0) refs.push({ table: r.tbl, column: r.col, rows: n });
  }
  ok(res, { table: table, id: id, refs: refs });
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

  /* 删除前检查有没有别的表引用这一行 */
  const force = String(req.query.force || '') === '1';
  if (!force) {
    const rel = await relationsOf(table);
    const refs = [];
    for (const r of rel.inbound) {
      const c = await db.queryOne(
        'SELECT COUNT(*) AS n FROM ' + ident(r.tbl) + ' WHERE ' + ident(r.col) + ' = ?',
        [id]
      );
      const n = c ? Number(c.n) : 0;
      if (n > 0) refs.push({ table: r.tbl, column: r.col, rows: n });
    }
    if (refs.length) {
      return res.status(409).json({
        ok: false,
        error: '这一行还被其他数据引用，直接删除会留下孤儿数据',
        code: 'FK_CONFLICT',
        data: { relations: refs }
      });
    }
  }

  const r = await db.execute('DELETE FROM ' + ident(table) + ' WHERE ' + ident(pk) + ' = ? LIMIT 1', [id]);
  try {
    await logOperation(req.admin.id, 'db', 'delete', null, table + '#' + id, req);
  } catch (e) { /* 忽略 */ }

  ok(res, { deleted: r.affectedRows || 0 });
}));

module.exports = router;
