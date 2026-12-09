'use strict';

/**
 * 环境配置
 */
require('dotenv').config();

const path = require('path');

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

const DEFAULT_SECRET = 'yacai-dev-secret';
const SESSION_SECRET = process.env.SESSION_SECRET || DEFAULT_SECRET;

if (isProd && SESSION_SECRET === DEFAULT_SECRET) {
  console.warn('[warn] 生产环境请设置 SESSION_SECRET，否则会话密钥是公开的默认值');
}

module.exports = {
  env: NODE_ENV,
  isProd: isProd,
  port: Number(process.env.PORT || 3000),
  root: path.join(__dirname, '..', '..'),
  siteDir: path.join(__dirname, '..', '..', 'site'),

  // 反向代理层数：Nginx 反代填 1；直连填 0
  trustProxy: process.env.TRUST_PROXY !== undefined
    ? Number(process.env.TRUST_PROXY)
    : (isProd ? 0 : 1),

  // 本地开发时把验证码明文返回（生产环境绝不要开）
  allowDevCode: process.env.ALLOW_DEV_CODE === 'true',

  // 走 HTTPS 时开：未显式配置时，生产环境默认开启
  cookieSecure: process.env.COOKIE_SECURE !== undefined
    ? String(process.env.COOKIE_SECURE) === 'true'
    : isProd,

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'yacai'
  },

  session: {
    secret: SESSION_SECRET,
    userMaxAge: 7 * 24 * 60 * 60 * 1000,   // 7 天
    adminMaxAge: 8 * 60 * 60 * 1000        // 8 小时
  },

  upload: {
    dir: path.join(__dirname, '..', '..', 'site', 'assets', 'uploads'),
    urlPrefix: 'assets/uploads/',
    maxSize: 5 * 1024 * 1024
  },

  order: {
    // 单笔限购（kg）
    limitCn: 500,
    limitIntl: 100
  }
};
