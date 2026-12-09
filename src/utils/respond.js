'use strict';

/**
 * 统一响应格式
 * 成功：{ ok: true, data }
 * 失败：{ ok: false, error, code }
 */

function ok(res, data, status) {
  return res.status(status || 200).json({ ok: true, data: data === undefined ? null : data });
}

function fail(res, message, status, code) {
  return res.status(status || 400).json({ ok: false, error: message || '请求失败', code: code || undefined });
}

/** 分页结果 */
function page(res, list, total, pageNo, pageSize) {
  return res.json({
    ok: true,
    data: {
      list,
      total,
      page: pageNo,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize))
    }
  });
}

/** 业务异常，交给全局错误处理 */
class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** 包装 async 路由，统一捕获异常 */
function wrap(handler) {
  return function (req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

module.exports = { ok, fail, page, HttpError, wrap };
