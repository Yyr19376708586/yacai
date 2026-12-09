'use strict';
// 生成 docs/database.md —— 从 information_schema 读取并输出表结构文档
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

(async () => {
  const conn = await mysql.createConnection({
    host: '127.0.0.1', port: 3306, user: 'root',
    password: 'Yacai@2026', database: 'information_schema', charset: 'utf8mb4'
  });

  const [tables] = await conn.query(
    `SELECT TABLE_NAME n, TABLE_COMMENT c FROM TABLES
      WHERE TABLE_SCHEMA='yacai' AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME`);

  const [cols] = await conn.query(
    `SELECT TABLE_NAME t, COLUMN_NAME c, COLUMN_TYPE ty, IS_NULLABLE nu,
            COLUMN_KEY k, COLUMN_DEFAULT d, EXTRA e, COLUMN_COMMENT cm
       FROM COLUMNS WHERE TABLE_SCHEMA='yacai' ORDER BY TABLE_NAME, ORDINAL_POSITION`);

  const [fks] = await conn.query(
    `SELECT TABLE_NAME t, COLUMN_NAME c, REFERENCED_TABLE_NAME rt, REFERENCED_COLUMN_NAME rc
       FROM KEY_COLUMN_USAGE WHERE TABLE_SCHEMA='yacai' AND REFERENCED_TABLE_NAME IS NOT NULL`);

  let out = '# 雅彩官网 · 数据库结构\n\n';
  out += `> 共 **${tables.length}** 张表、**${cols.length}** 个字段、**${fks.length}** 条外键关系\n\n`;
  out += '数据库：`yacai`　字符集：`utf8mb4`　引擎：`InnoDB`\n\n---\n\n';

  for (const tb of tables) {
    out += `## ${tb.n}\n\n`;
    if (tb.c) out += `*${tb.c}*\n\n`;
    out += '| 字段 | 类型 | 空 | 键 | 默认 | 说明 |\n|---|---|---|---|---|---|\n';
    for (const c of cols.filter(x => x.t === tb.n)) {
      const key = c.k === 'PRI' ? 'PK' : c.k === 'UNI' ? 'UNI' : c.k === 'MUL' ? 'IDX' : '';
      const def = c.d === null ? '' : String(c.d).replace(/\|/g, '\\|');
      const cm = (c.cm || '').replace(/\|/g, '\\|');
      out += `| \`${c.c}\` | ${c.ty} | ${c.nu === 'YES' ? 'Y' : 'N'} | ${key} | ${def} | ${cm} |\n`;
    }
    const fk = fks.filter(x => x.t === tb.n);
    if (fk.length) {
      out += '\n**外键：** ' + fk.map(x => `\`${x.c}\` → \`${x.rt}.${x.rc}\``).join('；') + '\n';
    }
    out += '\n';
  }

  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'database.md'), out, 'utf8');
  console.log('已生成 docs/database.md，共', out.length, '字符');
  await conn.end();
})().catch(e => { console.error(e.message); process.exit(1); });
