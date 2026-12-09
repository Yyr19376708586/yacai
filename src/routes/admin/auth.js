'use strict';

/**
 * 后台登录 / 登出 / 当前管理员
 *
 * 账号体系与前台完全一致：用 users 表校验账号密码，
 * 再看这个用户有没有在 admins 表被授予后台权限。
 */
const express = require('express');
const db = require('../../config/db');
const { ok, fail, wrap } = require('../../utils/respond');
const U = require('../../utils/common');
const password = require('../../utils/password');
const { requireAdmin } = require('../../middlewares/auth');

const router = express.Router();

router.post('/login', wrap(async function (req, res) {
  const b = req.body || {};
  const account = String(b.username || b.account || '').trim();
  const pwd = String(b.password || '');
  if (!account || !pwd) return fail(res, '请输入账号和密码');

  // ① 先按前台用户校验
  const user = await db.queryOne(
    'SELECT * FROM users WHERE username = ? OR phone = ? OR email = ? LIMIT 1',
    [account, account, account]
  );
  if (!user) return fail(res, '账号或密码错误', 401);

  const okPwd = await password.compare(pwd, user.password_hash);
  if (!okPwd) return fail(res, '账号或密码错误', 401);

  // ② 再看有没有后台权限
  const admin = await db.queryOne(
    `SELECT a.id, a.user_id, a.level_id, a.status,
            l.name AS level_name, l.code AS level_code, l.can_write, l.can_delete
       FROM admins a JOIN admin_levels l ON l.id = a.level_id
      WHERE a.user_id = ? LIMIT 1`,
    [user.id]
  );
  if (!admin) return fail(res, '该账号没有后台权限', 403, 'NO_ADMIN_RIGHT');
  if (!admin.status) return fail(res, '后台权限已被停用，请联系管理员', 403, 'ADMIN_DISABLED');

  // ③ 登录态与前台共用
  req.session.userId = user.id;

  await db.execute('UPDATE admins SET last_login_at = NOW(), login_count = login_count + 1 WHERE id = ?', [admin.id]);
  await db.execute(
    'INSERT INTO admin_login_logs (admin_id, ip, ua, success) VALUES (?,?,?,1)',
    [admin.id, U.clientIp(req), String(req.headers['user-agent'] || '').slice(0, 255)]
  );
  await db.execute('UPDATE users SET last_login_at = NOW(), login_count = login_count + 1 WHERE id = ?', [user.id]);

  ok(res, {
    id: admin.id,
    user_id: user.id,
    username: user.username,
    real_name: user.nickname,
    level: admin.level_id,
    level_name: admin.level_name,
    level_code: admin.level_code,
    canWrite: !!admin.can_write,
    canDelete: !!admin.can_delete
  });
}));

router.post('/logout', wrap(async function (req, res) {
  req.session.destroy(function () {
    res.clearCookie('yacai.sid');
    ok(res, { loggedOut: true });
  });
}));

router.get('/me', requireAdmin, wrap(async function (req, res) {
  const a = req.admin;
  ok(res, {
    id: a.id,
    user_id: a.user_id,
    username: a.username,
    real_name: a.real_name,
    phone: a.phone,
    level: a.level_id,
    level_name: a.level_name,
    level_code: a.level_code,
    canWrite: a.can_write,
    canDelete: a.can_delete
  });
}));

module.exports = router;
