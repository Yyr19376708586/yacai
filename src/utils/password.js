'use strict';

/**
 * 密码工具
 */
const bcrypt = require('bcryptjs');

const ROUNDS = 10;

function hash(plain) {
  return bcrypt.hash(String(plain), ROUNDS);
}

function compare(plain, hashed) {
  if (!hashed) return Promise.resolve(false);
  return bcrypt.compare(String(plain), hashed);
}

module.exports = { hash, compare };
