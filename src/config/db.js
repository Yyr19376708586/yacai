'use strict';

/**
 * MySQL 连接池
 */
const mysql = require('mysql2/promise');
const env = require('./env');

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,
  timezone: 'local'
});

/** 查询（返回行） */
async function query(sql, params) {
  const [rows] = await pool.query(sql, params || []);
  return rows;
}

/** 查询单行 */
async function queryOne(sql, params) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/** 执行（返回 { insertId, affectedRows }） */
async function execute(sql, params) {
  const [result] = await pool.query(sql, params || []);
  return result;
}

/** 事务 */
async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, query, queryOne, execute, transaction };
