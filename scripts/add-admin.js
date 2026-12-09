'use strict';

/**
 * 给已有的前台用户授予 / 调整后台权限
 *
 *   node scripts/add-admin.js <账号或手机号> [等级 1-3]
 *   node scripts/add-admin.js admin 1
 *   node scripts/add-admin.js 13900000002 2
 *
 * 账号必须先在前台注册（users 表），这里只加授权，不创建账号、不设密码。
 * 等级：1 = 管理（增删改查）  2 = 编辑（增改，不能删）  3 = 只读
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mysql = require('mysql2/promise');

const [account, levelArg] = process.argv.slice(2);
const LEVELS = { 1: '管理', 2: '编辑', 3: '只读' };

async function main() {
  if (!account) {
    console.log('用法: node scripts/add-admin.js <账号或手机号> [等级 1-3]');
    console.log('示例: node scripts/add-admin.js admin 1');
    process.exit(1);
  }

  const level = Number(levelArg || 1);
  if (!LEVELS[level]) {
    console.log('等级只能是 1、2、3');
    process.exit(1);
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'yacai',
    charset: 'utf8mb4'
  });

  const [users] = await conn.query(
    'SELECT id, username, nickname FROM users WHERE username = ? OR phone = ? OR email = ? LIMIT 1',
    [account, account, account]
  );

  if (!users.length) {
    console.log('找不到这个用户：' + account);
    console.log('请先在前台注册，或用 node scripts/add-user.js 创建。');
    await conn.end();
    process.exit(1);
  }

  const user = users[0];
  const [exists] = await conn.query('SELECT id FROM admins WHERE user_id = ? LIMIT 1', [user.id]);

  if (exists.length) {
    await conn.query('UPDATE admins SET level_id = ?, status = 1 WHERE user_id = ?', [level, user.id]);
    console.log('已更新权限: ' + user.username + '（' + user.nickname + '）→ 等级 ' + level + ' ' + LEVELS[level]);
  } else {
    await conn.query('INSERT INTO admins (user_id, level_id, status) VALUES (?,?,1)', [user.id, level]);
    console.log('已授权: ' + user.username + '（' + user.nickname + '）→ 等级 ' + level + ' ' + LEVELS[level]);
  }

  console.log('');
  console.log('这个用户现在可以用自己的账号密码登录后台：');
  console.log('http://localhost:3000/admin-login.html');
  console.log('账号: ' + user.username);

  await conn.end();
}

main().catch((err) => {
  console.error('失败:', err.message);
  process.exit(1);
});
