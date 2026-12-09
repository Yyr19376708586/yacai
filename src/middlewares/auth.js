'use strict';

/**
 * 权限中间件
 */
const db = require('../config/db');
const { fail } = require('../utils/respond');

/** 前台用户登录校验 */
async function requireUser(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return fail(res, '请先登录', 401, 'NO_USER');
    }
    const user = await db.queryOne(
      'SELECT id, username, nickname, phone, email, company, region, status, ban_type, ban_until, ban_reason, admin_note, wechat, google_id, facebook_id, created_at FROM users WHERE id = ? LIMIT 1',
      [req.session.userId]
    );
    if (!user) {
      req.session.userId = null;
      return fail(res, '账号不存在', 401, 'NO_USER');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * 后台管理校验
 *
 * 账号体系只有一套：登录态就是 req.session.userId（与前台登录共用）。
 * 这里检查该用户是否被授予后台权限，并把权限等级挂到 req.admin。
 */
async function requireAdmin(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      return fail(res, '请先登录', 401, 'NO_ADMIN');
    }
    const admin = await db.queryOne(
      `SELECT a.id, a.user_id, a.level_id, a.status,
              u.username, u.nickname AS real_name, u.phone, u.email,
              l.code AS level_code, l.name AS level_name, l.can_write, l.can_delete
         FROM admins a
         JOIN admin_levels l ON l.id = a.level_id
         JOIN users u        ON u.id = a.user_id
        WHERE a.user_id = ? LIMIT 1`,
      [req.session.userId]
    );
    if (!admin) {
      return fail(res, '该账号没有后台权限', 403, 'NO_ADMIN_RIGHT');
    }
    if (!admin.status) {
      return fail(res, '后台权限已被停用', 403, 'ADMIN_DISABLED');
    }
    admin.can_write = !!admin.can_write;
    admin.can_delete = !!admin.can_delete;
    req.admin = admin;
    next();
  } catch (err) {
    next(err);
  }
}

/** 需要新增/编辑权限 */
function requireWrite(req, res, next) {
  if (!req.admin) return fail(res, '未登录后台', 401, 'NO_ADMIN');
  if (!req.admin.can_write) return fail(res, '当前等级只能浏览，不能修改', 403, 'READONLY');
  next();
}

/** 需要删除权限 */
function requireDelete(req, res, next) {
  if (!req.admin) return fail(res, '未登录后台', 401, 'NO_ADMIN');
  if (!req.admin.can_delete) return fail(res, '当前等级不能删除数据', 403, 'NO_DELETE');
  next();
}

/** 记录后台操作日志（失败不影响主流程） */
async function logOperation(adminId, module, action, targetId, detail, req) {
  try {
    await db.execute(
      'INSERT INTO admin_operation_logs (admin_id, module, action, target_id, detail, ip) VALUES (?,?,?,?,?,?)',
      [adminId, module, action, targetId == null ? null : String(targetId),
       detail ? JSON.stringify(detail).slice(0, 2000) : null,
       req ? require('../utils/common').clientIp(req) : null]
    );
  } catch (e) { /* 忽略日志失败 */ }
}

module.exports = { requireUser, requireAdmin, requireWrite, requireDelete, logOperation };
