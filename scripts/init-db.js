'use strict';

/**
 * 初始化数据库：建库建表 + 可选演示数据
 *   npm run db:init            仅建表
 *   npm run db:init -- --seed  建表并写入演示数据（会清空原有数据）
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const withSeed = process.argv.includes('--seed');
const forceSeed = process.argv.includes('--force');
const isProd = process.env.NODE_ENV === 'production';

// 演示数据里包含公开密码的账号，生产环境必须显式 --force 才写入
if (withSeed && isProd && !forceSeed) {
  console.error('[db] 生产环境默认不写入演示数据（里面是 admin/admin123 这类公开密码的账号）');
  console.error('[db] 确实需要请加 --force');
  process.exit(1);
}
const root = path.join(__dirname, '..');
const dbName = process.env.DB_NAME || 'yacai';

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset: 'utf8mb4'
  });

  console.log('[db] 已连接 MySQL');

  // 先建库并切过去，schema.sql 里不再写死库名
  await conn.query('CREATE DATABASE IF NOT EXISTS `' + dbName + '` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await conn.changeUser({ database: dbName });
  console.log('[db] 使用数据库: ' + dbName);

  const schema = fs.readFileSync(path.join(root, 'sql', 'schema.sql'), 'utf8');
  await conn.query(schema);
  console.log('[db] schema.sql 执行完成（21 张表）');

  if (withSeed) {
    const seed = fs.readFileSync(path.join(root, 'sql', 'seed.sql'), 'utf8');
    await conn.query(seed);
    console.log('[db] seed.sql 执行完成（演示数据）');
  }

  await conn.changeUser({ database: dbName });

  const [tables] = await conn.query('SHOW TABLES');
  const names = tables.map(function (t) { return Object.values(t)[0]; });
  console.log('[db] 共 ' + names.length + ' 张表');

  for (const name of ['users', 'admins', 'products', 'orders', 'news', 'page_views']) {
    if (names.indexOf(name) >= 0) {
      const [rows] = await conn.query('SELECT COUNT(*) AS n FROM `' + name + '`');
      console.log('     ' + name.padEnd(12) + rows[0].n + ' 行');
    }
  }

  await conn.end();
  console.log('[db] 完成 ✔');
  if (withSeed) {
    if (!isProd) console.log('[db] 演示账号已写入（仅限本地使用，上线前请删除）');
  }
}

main().catch(function (err) {
  console.error('[db] 失败：', err.message);
  process.exit(1);
});
