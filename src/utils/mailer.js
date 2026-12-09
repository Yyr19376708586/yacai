'use strict';

/**
 * 邮件发送（SMTP）
 *
 * .env 配置：
 *   SMTP_HOST=smtp.qq.com          // 或 smtp.gmail.com / smtp.exmail.qq.com
 *   SMTP_PORT=465
 *   SMTP_SECURE=true               // 465 用 true，587 用 false
 *   SMTP_USER=你的邮箱
 *   SMTP_PASS=授权码（不是登录密码）
 *   SMTP_FROM=上海上雅塑料 <你的邮箱>
 */

const nodemailer = require('nodemailer');

const HOST = process.env.SMTP_HOST || '';
const PORT = Number(process.env.SMTP_PORT || 465);
const SECURE = String(process.env.SMTP_SECURE || 'true') !== 'false';
const USER = process.env.SMTP_USER || '';
const PASS = process.env.SMTP_PASS || '';
const FROM = process.env.SMTP_FROM || (USER ? '"上海上雅塑料" <' + USER + '>' : '');

let transporter = null;

function ready() {
  return !!(HOST && USER && PASS && FROM);
}

function transport() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: HOST,
      port: PORT,
      secure: SECURE,
      auth: { user: USER, pass: PASS },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000
    });
  }
  return transporter;
}

/**
 * 发送一封邮件
 * @param {{to:string, subject:string, html?:string, text?:string}} opts
 */
async function send(opts) {
  if (!ready()) throw new Error('邮件服务未配置（缺少 SMTP_HOST / SMTP_USER / SMTP_PASS）');
  const info = await transport().sendMail({
    from: FROM,
    to: opts.to,
    subject: opts.subject || '通知',
    html: opts.html || undefined,
    text: opts.text || undefined
  });
  return { messageId: info.messageId, accepted: info.accepted };
}

/** 连通性自检：不真发信，只验证登录 */
async function verify() {
  if (!ready()) return { ok: false, error: '未配置 SMTP' };
  try {
    await transport().verify();
    return { ok: true, host: HOST, user: USER };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = { ready, send, verify };
