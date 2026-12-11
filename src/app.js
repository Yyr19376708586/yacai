'use strict';

/**
 * 雅彩官网 —— 后端服务
 * 静态站托管 + REST API
 *
 * 部署相关：
 *   - 会话存 MySQL，重启 / 发布不丢登录态
 *   - 反向代理后面跑时把 TRUST_PROXY 设为 1（Nginx 场景）
 *   - 走 HTTPS 时把 COOKIE_SECURE 设为 true
 *   - 收到 SIGTERM / SIGINT 时优雅退出，先停接收新请求再关连接池
 */

const express = require('express');
const session = require('express-session');
const compression = require('compression');
const path = require('path');

require('dotenv').config();

/* 出网代理：Node 的 fetch 默认不走系统代理，这里显式接管
   .env 里配 HTTPS_PROXY=http://127.0.0.1:7890 即可让 OAuth 等外网请求走代理 */
const OUTBOUND_PROXY = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
if (OUTBOUND_PROXY) {
  try {
    const { ProxyAgent, setGlobalDispatcher } = require('undici');
    setGlobalDispatcher(new ProxyAgent(OUTBOUND_PROXY));
    console.log('[proxy] 出网请求走代理:', OUTBOUND_PROXY);
  } catch (e) {
    console.warn('[proxy] 代理初始化失败（未安装 undici？）:', e.message);
  }
}

const env = require('./config/env');
const MySQLSessionStore = require('./config/session-store');
const db = require('./config/db');
const { notFound, errorHandler } = require('./middlewares/error');

const app = express();
app.set('etag', false); // API 不需要 ETag，避免 304 复用旧响应
const isProd = env.env === 'production';

app.disable('x-powered-by');

// 反向代理（Nginx / 负载均衡）后面需要它来拿真实 IP 和协议
if (env.trustProxy) app.set('trust proxy', env.trustProxy);

/* ---------------- 基础中间件 ---------------- */
app.use(compression());                            // gzip，文本类响应通常能压到 1/4
app.use(express.json({ limit: '8mb' }));          // 媒体上传用 base64，放宽体积
app.use(express.urlencoded({ extended: true, limit: '8mb' }));

/* 安全响应头（不引入 helmet，够用就好） */
app.use(function (req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (isProd) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
});

app.use(session({
  name: 'yacai.sid',
  secret: env.session.secret,
  resave: false,
  saveUninitialized: false,
  rolling: true,                   // 有访问就续期，常用的人不会掉线
  store: new MySQLSessionStore({ ttl: env.session.userMaxAge }),
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,      // 上线走 HTTPS 时设 COOKIE_SECURE=true
    maxAge: env.session.userMaxAge
  }
}));

/* 简单请求日志（只记 API） */
app.use('/api', function (req, res, next) {
  const start = Date.now();
  res.on('finish', function () {
    // 生产环境只记错误请求，避免 console.log 无限增长；需要全量日志时设 LOG_API=1
    const always = process.env.LOG_API === '1' || process.env.NODE_ENV !== 'production';
    if (process.env.NODE_ENV !== 'test' && (always || res.statusCode >= 400)) {
      console.log('[api]', req.method, req.originalUrl, res.statusCode, (Date.now() - start) + 'ms');
    }
  });
  next();
});

/* API 一律不缓存：避免浏览器缓存 401（未登录）导致登录后界面不刷新 */
app.use('/api', function (req, res, next) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.set('Pragma', 'no-cache');
  res.removeHeader('ETag');
  next();
});

/* ---------------- API ---------------- */
app.get('/api/health', function (req, res) {
  res.json({ ok: true, data: { status: 'up', time: new Date().toISOString(), env: env.env } });
});

app.use('/api/public', require('./routes/public'));
app.use('/api/auth/oauth', require('./routes/oauth'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/tiktok', require('./routes/tiktok'));
app.use('/api/admin', require('./routes/admin'));

/* ---------------- 静态站 ---------------- */
// HTML / JS / CSS 走协商缓存（no-cache = 每次校验，未改动返回 304），
// 图片、字体这类不会变的资源缓存久一点。
app.use(express.static(env.siteDir, {
  extensions: ['html'],
  index: 'index.html',
  etag: true,
  lastModified: true,
  maxAge: isProd ? '7d' : '1h',
  setHeaders: function (res, filePath) {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (/\.(png|jpe?g|webp|gif|svg|woff2?|ttf)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=' + (isProd ? 604800 : 3600));
    }
  }
}));

/* ---------------- 开发工具（仅非生产环境） ---------------- */
if (!isProd) {
  // 手机预览：真机尺寸外框里内嵌前台页面，方便看响应式效果
  app.get('/preview', function (req, res) {
    res.sendFile(path.join(env.root, 'docs', 'tools', 'mobile-frame.html'));
  });
}

/* ---------------- 404 ---------------- */
app.use(notFound);
app.use(function (req, res, next) {
  if (req.path.indexOf('/api') === 0) return next();
  res.status(404).sendFile(path.join(env.siteDir, '404.html'));
});
app.use(errorHandler);

/* ---------------- 启动 ---------------- */
let server = null;

function start() {
  server = app.listen(env.port, function () {
    console.log('');
    console.log('  雅彩官网已启动  [' + env.env + ']');
    console.log('  前台  http://localhost:' + env.port + '/');
    console.log('  后台  http://localhost:' + env.port + '/admin-login.html');
    console.log('  接口  http://localhost:' + env.port + '/api/health');
    console.log('  会话  存 MySQL' + (env.cookieSecure ? '（Cookie Secure 已开）' : ''));
    console.log('');
  });

  server.on('error', function (err) {
    if (err.code === 'EADDRINUSE') {
      console.error('端口 ' + env.port + ' 已被占用，先停掉旧进程再启动');
    } else {
      console.error('服务启动失败:', err);
    }
    process.exit(1);
  });

  return server;
}

/* 优雅退出：PM2 / systemd / docker 停止时都会发 SIGTERM */
function shutdown(signal) {
  console.log('\n收到 ' + signal + '，正在关闭服务…');
  if (!server) {
    db.pool.end().finally(function () { process.exit(0); });
    return;
  }
  server.close(function () {
    db.pool.end().finally(function () {
      console.log('已安全退出');
      process.exit(0);
    });
  });
  // 兜底：10 秒还没关完就强制退出
  setTimeout(function () { process.exit(1); }, 10000).unref();
}

process.on('SIGTERM', function () { shutdown('SIGTERM'); });
process.on('SIGINT', function () { shutdown('SIGINT'); });

process.on('unhandledRejection', function (reason) {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', function (err) {
  console.error('[uncaughtException]', err);
});

if (require.main === module) start();

module.exports = app;
module.exports.start = start;
