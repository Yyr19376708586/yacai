'use strict';

/**
 * 新增 / 重置前台用户
 *
 *   node scripts/add-user.js <账号> <密码> [昵称] [手机号]
 *   node scripts/add-user.js 13800000000 123456 王总
 *   node scripts/add-user.js yacai Yacai@2026 总经理 13800000000
 *
 * 账号是纯数字时按手机号处理；已存在则重置密码。
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

const [account, password, nickname, phoneArg] = process.argv.slice(2);

async function main() {
  if (!account || !password) {
    console.log('用法: node scripts/add-user.js <账号> <密码> [昵称] [手机号]');
    console.log('示例: node scripts/add-user.js yacai Yacai@2026 总经理 13800000000');
    process.exit(1);
  }
  if (String(password).length < 6) {
    console.log('密码至少 6 位');
    process.exit(1);
  }

  const isPhone = /^\d{6,15}$/.test(account);
  const username = account;
  const phone = isPhone ? account : (phoneArg || null);
  const name = nickname || (isPhone ? '用户' + account.slice(-4) : account);

  if (phone && !/^\d{6,15}$/.test(phone)) {
    console.log('手机号格式不正确');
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

  const hash = await bcrypt.hash(String(password), 10);

  const [rows] = await conn.query('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);

  let userId;
  if (rows.length) {
    userId = rows[0].id;
    await conn.query(
      'UPDATE users SET password_hash = ?, nickname = ?, phone = COALESCE(?, phone) WHERE id = ?',
      [hash, name, phone, userId]
    );
    console.log('已重置前台用户: ' + username);
  } else {
    const [result] = await conn.query(
      'INSERT INTO users (username, password_hash, nickname, phone, status) VALUES (?,?,?,?,1)',
      [username, hash, name, phone]
    );
    userId = result.insertId;
    console.log('已创建前台用户: ' + username + '（id=' + userId + '）');
  }

  console.log('');
  console.log('前台登录: http://localhost:3000/login.html');
  console.log('账号: ' + username);
  console.log('密码: ' + password);

  await conn.end();
}

main().catch((err) => {
  console.error('失败:', err.message);
  process.exit(1);
});
