'use strict';

/**
 * 基于 MySQL 的会话存储
 *
 * 为什么不用默认的 MemoryStore：
 *   1. 内存存储只在本进程里，服务一重启所有人都要重新登录
 *   2. 内存会随访问量增长，且无法多进程共享
 *
 * 表结构见 sql/schema.sql 里的 `sessions`：
 *   sid     会话 ID
 *   data    序列化后的 session JSON
 *   expires 过期时间（毫秒时间戳）
 */

const session = require('express-session');
const db = require('./db');

class MySQLSessionStore extends session.Store {
  constructor(options) {
    super();
    this.ttl = (options && options.ttl) || 7 * 24 * 60 * 60 * 1000;
    this.cleanTimer = null;
    this.cleanup();
    this.startCleanup();
  }

  /** 取会话 */
  get(sid, callback) {
    db.queryOne('SELECT data, expires FROM sessions WHERE sid = ? LIMIT 1', [sid])
      .then((row) => {
        if (!row) return callback(null, null);
        if (Number(row.expires) && Number(row.expires) < Date.now()) {
          // 过期了顺手删掉
          db.execute('DELETE FROM sessions WHERE sid = ?', [sid]).catch(() => {});
          return callback(null, null);
        }
        let data = null;
        try { data = JSON.parse(row.data); } catch (e) { data = null; }
        callback(null, data);
      })
      .catch((err) => callback(err));
  }

  /** 写入 / 更新会话 */
  set(sid, sess, callback) {
    const expires = sess && sess.cookie && sess.cookie.expires
      ? new Date(sess.cookie.expires).getTime()
      : Date.now() + this.ttl;

    let data = '{}';
    try { data = JSON.stringify(sess); } catch (e) { data = '{}'; }

    db.execute(
      `INSERT INTO sessions (sid, data, expires) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE data = VALUES(data), expires = VALUES(expires)`,
      [sid, data, expires]
    ).then(() => callback && callback(null)).catch((err) => callback && callback(err));
  }

  /** 续期（滑动过期） */
  touch(sid, sess, callback) {
    const expires = sess && sess.cookie && sess.cookie.expires
      ? new Date(sess.cookie.expires).getTime()
      : Date.now() + this.ttl;

    db.execute('UPDATE sessions SET expires = ? WHERE sid = ?', [expires, sid])
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  /** 销毁会话 */
  destroy(sid, callback) {
    db.execute('DELETE FROM sessions WHERE sid = ?', [sid])
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  /** 清一次过期会话 */
  cleanup() {
    db.execute('DELETE FROM sessions WHERE expires < ?', [Date.now()]).catch(() => {});
  }

  /** 每 30 分钟清一次过期会话 */
  startCleanup() {
    this.cleanTimer = setInterval(() => this.cleanup(), 30 * 60 * 1000);
    if (this.cleanTimer.unref) this.cleanTimer.unref();
  }
}

module.exports = MySQLSessionStore;
