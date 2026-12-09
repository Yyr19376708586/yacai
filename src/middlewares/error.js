'use strict';

/**
 * 全局错误处理
 */

function notFound(req, res, next) {
  if (req.path.indexOf('/api/') === 0 || req.path === '/api') {
    return res.status(404).json({ ok: false, error: '接口不存在', code: 'NOT_FOUND' });
  }
  next();
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[error]', err && err.stack ? err.stack : err);
  }
  if (res.headersSent) return;
  res.status(status).json({
    ok: false,
    error: status >= 500 ? '服务器开小差了，请稍后再试' : (err.message || '请求失败'),
    code: err.code || undefined
  });
}

module.exports = { notFound, errorHandler };
