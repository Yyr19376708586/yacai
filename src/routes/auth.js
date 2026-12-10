'use strict';

/**
 * 前台用户认证：注册 / 登录 / 退出 / 当前用户 / 找回密码
 */
const express = require('express');
const db = require('../config/db');
const env = require('../config/env');
const { ok, fail, wrap } = require('../utils/respond');
const U = require('../utils/common');
const password = require('../utils/password');
const sms = require('../utils/sms');
const msglog = require('../utils/msglog');
const memTemplates = require('../utils/templates');
const mailer = require('../utils/mailer');
const rateLimit = require('../utils/rate-limit');
const { requireUser } = require('../middlewares/auth');

const router = express.Router();

/* 验证码：内存存储（生产环境应换成短信/邮件服务商） */
const codes = new Map();
const CODE_TTL = 5 * 60 * 1000;

function issueCode(account) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  codes.set(account, { code, expire: Date.now() + CODE_TTL });
  return code;
}

function checkCode(account, code) {
  const rec = codes.get(account);
  if (!rec) return '请先获取验证码';
  if (Date.now() > rec.expire) { codes.delete(account); return '验证码已过期'; }
  if (rec.code !== String(code || '').trim()) return '验证码不正确';
  return null;
}

/* ---------------- 发送验证码 ---------------- */
router.post('/send-code', wrap(async function (req, res) {
  let account = String((req.body || {}).account || '').trim();
  if (!account) return fail(res, '请填写手机号或邮箱');

  const isMail = U.isEmail(account);
  // 手机号统一成纯数字再校验/发码（+86、+1、00 前缀都在这里归一）
  if (!isMail) { const c = sms.classify(account); account = c.isCN ? c.number : ('+' + c.number); }
  if (!U.isPhone(account) && !isMail) return fail(res, '手机号或邮箱格式不正确');

  const isPhone = !isMail;

  // 防刷：同一账号 60 秒 1 条、1 小时 5 条；同一 IP 1 小时 20 条
  const ip = U.clientIp(req) || 'unknown';
  const checks = [
    { key: 'sms:acct:' + account, limit: 1, window: 60 * 1000, msg: '验证码发送太频繁，请 1 分钟后再试' },
    { key: 'sms:acct-hour:' + account, limit: 5, window: 60 * 60 * 1000, msg: '该账号 1 小时内发送次数过多，请稍后再试' },
    { key: 'sms:ip:' + ip, limit: 20, window: 60 * 60 * 1000, msg: '请求过于频繁，请稍后再试' }
  ];
  for (const c of checks) {
    const r = rateLimit.check(c.key, c.limit, c.window);
    if (!r.ok) return fail(res, c.msg + '（' + r.retryAfter + ' 秒后可重试）', 429, 'TOO_MANY');
  }

  const code = issueCode(account);
  const payload = { sent: true, channel: isPhone ? 'sms' : 'email' };

  if (isPhone) {
    try {
      const isCN = sms.classify(account).isCN;
      const tpl = await memTemplates.build('sms', 'verify_code', { code: code, minutes: 5, site: '上海上雅塑料' });
      if (!tpl) return fail(res, '短信模板缺失，请先在后台配置', 503, 'TPL_MISSING');
      if (!tpl.enabled) return fail(res, '短信验证码暂未开启，请使用其它方式', 503, 'TPL_DISABLED');
      // 国内用后台配置的模板；国际用 .env 里的国际模板
      const sent = await sms.sendCode(account, code, isCN ? { templateCode: tpl.providerTemplate } : {});
      payload.provider = sent.provider;
      if (sent.mock) payload.devCode = code;   // 只有 console 模式才有
      msglog.log({
        channel: 'sms', scene: 'verify_code', account: account,
        content: '验证码短信 · ' + (tpl.name || 'verify_code') + ' · 编号 ' + (tpl.providerTemplate || '-'),
        status: 'ok', provider: sent.provider, bizId: sent.bizId || null, ip: ip
      });
    } catch (e) {
      console.error('[sms] 发送失败:', e.message);
      codes.delete(account);
      msglog.log({
        channel: 'sms', scene: 'verify_code', account: account,
        content: '验证码短信发送失败', status: 'fail', provider: 'aliyun-pnvs',
        error: e.message, ip: ip
      });
      if (e.message.indexOf('余额不足') >= 0) {
        return fail(res, '短信通道余额不足，请改用邮箱注册或联系管理员', 503, 'SMS_NO_BALANCE');
      }
      if (e.message.indexOf('太频繁') >= 0) {
        return fail(res, e.message, 429, 'TOO_MANY');
      }
      if (e.message.indexOf('国际短信未开通') >= 0 || e.message.indexOf('仅支持中国大陆') >= 0) {
        return fail(res, '该国家/地区的短信暂未开通，请改用邮箱注册', 503, 'SMS_INTL_OFF');
      }
      return fail(res, e.message.indexOf('未配置') >= 0
        ? '短信服务暂未开通，请稍后再试'
        : '验证码发送失败，请稍后再试', 503, 'SMS_FAILED');
    }
  } else {
    // 邮件通道：配置了 SMTP 就真发，否则开发环境仅返回验证码
    if (mailer.ready()) {
      const tpl = await memTemplates.build('email', 'verify_code', { code: code, minutes: 5, site: '上海上雅塑料' });
      try {
        const mailSubject = tpl && tpl.subject ? tpl.subject : '【雅彩】您的验证码';
        const mailHtml = tpl && tpl.body ? tpl.body : ('<p>您的验证码是 <b>' + code + '</b>，5 分钟内有效。</p>');
        await mailer.send({ to: account, subject: mailSubject, html: mailHtml });
        payload.provider = 'smtp';
        msglog.log({
          channel: 'email', scene: 'verify_code', account: account,
          subject: mailSubject, content: String(mailHtml).replace(/<[^>]+>/g, ' ').slice(0, 300),
          status: 'ok', provider: 'smtp', ip: ip
        });
      } catch (e) {
        console.error('[mail] 发送失败:', e.message);
        codes.delete(account);
        msglog.log({
          channel: 'email', scene: 'verify_code', account: account,
          subject: '验证码邮件发送失败', status: 'fail', provider: 'smtp',
          error: e.message, ip: ip
        });
        return fail(res, '邮件发送失败，请稍后再试', 503, 'MAIL_FAILED');
      }
    } else if (env.env === 'development' && env.allowDevCode) {
      payload.devCode = code;
    } else {
      codes.delete(account);
      return fail(res, '邮箱验证码暂未开通，请使用手机号', 503, 'MAIL_NOT_READY');
    }
  }

  checks.forEach(function (c) { rateLimit.record(c.key); });
  ok(res, payload);
}));

/* ---------------- 注册 ---------------- */
router.post('/register', wrap(async function (req, res) {
  const b = req.body || {};
  let account = String(b.account || b.phone || '').trim();
  const pwd = String(b.password || '');
  const code = b.code;

  if (!account) return fail(res, '请填写手机号或邮箱');
  // 手机号统一成纯数字（+86/86 前缀去掉，国际号保留国家码）
  if (!U.isEmail(account)) { const c = sms.classify(account); account = c.isCN ? c.number : ('+' + c.number); }
  if (!U.isPhone(account) && !U.isEmail(account)) return fail(res, '手机号或邮箱格式不正确');
  if (pwd.length < 6) return fail(res, '密码至少 6 位');

  const codeErr = checkCode(account, code);
  if (codeErr) return fail(res, codeErr);

  const exists = await db.queryOne('SELECT id FROM users WHERE username = ? OR phone = ? OR email = ? LIMIT 1', [account, account, account]);
  if (exists) return fail(res, '该账号已注册，请直接登录');

  const isMail = U.isEmail(account);
  const nickname = String(b.nickname || '').trim() || (isMail ? account.split('@')[0] : '用户' + account.slice(-4));
  const hash = await password.hash(pwd);

  const result = await db.execute(
    `INSERT INTO users (username, password_hash, nickname, phone, email, company, region, last_login_at, login_count)
     VALUES (?,?,?,?,?,?,?,NOW(),1)`,
    [
      account, hash, nickname,
      isMail ? null : account,
      isMail ? account : null,
      String(b.company || '').slice(0, 100),
      String(b.region || '').slice(0, 50)
    ]
  );
  codes.delete(account);

  req.session.userId = result.insertId;
  ok(res, { id: result.insertId, nickname, account }, 201);

  // 邮箱注册：异步发一封欢迎邮件，失败不影响注册结果
  if (isMail && mailer.ready()) {
    (async function () {
      try {
        const tpl = await memTemplates.build('email', 'welcome', { nickname: nickname, site: '上海上雅塑料' });
        if (tpl && tpl.enabled) {
          const subj = tpl.subject || '【雅彩】欢迎注册';
          await mailer.send({ to: account, subject: subj, html: tpl.body });
          msglog.log({
            channel: 'email', scene: 'welcome', account: account,
            subject: subj, content: String(tpl.body || '').replace(/<[^>]+>/g, ' ').slice(0, 300),
            status: 'ok', provider: 'smtp', userId: result.insertId
          });
        }
      } catch (e) {
        console.error('[mail] 欢迎邮件发送失败:', e.message);
      }
    })();
  }
}));

/* ---------------- 登录 ---------------- */
router.post('/login', wrap(async function (req, res) {
  let account = String((req.body || {}).account || '').trim();
  let pwd = String((req.body || {}).password || '');
  if (!account || !pwd) return fail(res, '请填写账号和密码');

  // 手机号登录时同样归一化（+86 138... 与 138... 视为同一个账号）
  if (!U.isEmail(account)) {
    const c0 = sms.classify(account);
    const norm = c0.isCN ? c0.number : ('+' + c0.number);
    if (norm && norm !== account) {
      const byNorm = await db.queryOne('SELECT id FROM users WHERE phone = ? OR username = ? LIMIT 1', [norm, norm]);
      if (byNorm) account = norm;
    }
  }

  const user = await db.queryOne(
    'SELECT * FROM users WHERE username = ? OR phone = ? OR email = ? LIMIT 1',
    [account, account, account]
  );
  if (!user) return fail(res, '账号或密码错误', 401);

  const okPwd = await password.compare(pwd, user.password_hash);
  if (!okPwd) {
    await db.execute(
      'INSERT INTO user_login_logs (user_id, ip, ua, success) VALUES (?,?,?,0)',
      [user.id, U.clientIp(req), String(req.headers['user-agent'] || '').slice(0, 255)]
    );
    return fail(res, '账号或密码错误', 401);
  }

  await db.execute('UPDATE users SET last_login_at = NOW(), login_count = login_count + 1 WHERE id = ?', [user.id]);
  await db.execute(
    'INSERT INTO user_login_logs (user_id, ip, ua, success) VALUES (?,?,?,1)',
    [user.id, U.clientIp(req), String(req.headers['user-agent'] || '').slice(0, 255)]
  );

  req.session.userId = user.id;
  ok(res, {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
    phone: user.phone,
    email: user.email,
    status: user.status,
    ban_type: user.ban_type,
    ban_until: user.ban_until,
    ban_reason: user.ban_reason
  });
}));

/* ---------------- 退出 ---------------- */
router.post('/logout', wrap(async function (req, res) {
  req.session.destroy(function () {
    res.clearCookie('yacai.sid');
    ok(res, { loggedOut: true });
  });
}));

/* ---------------- 当前用户 ---------------- */
router.get('/me', requireUser, wrap(async function (req, res) {
  const u = req.user;
  const admin = await db.queryOne(
    `SELECT a.id, a.level_id, l.name AS level_name
       FROM admins a JOIN admin_levels l ON l.id = a.level_id
      WHERE a.user_id = ? AND a.status = 1
      LIMIT 1`,
    [u.id]
  );

  ok(res, {
    id: u.id,
    username: u.username,
    nickname: u.nickname,
    phone: u.phone,
    email: u.email,
    company: u.company,
    region: u.region,
    status: u.status,
    ban_type: u.ban_type,
    ban_until: u.ban_until,
    ban_reason: u.ban_reason,
    wechat: u.wechat,
    google_id: u.google_id,
    facebook_id: u.facebook_id,
    created_at: u.created_at,
    isAdmin: !!admin,
    admin_level: admin ? admin.level_id : null,
    admin_level_name: admin ? admin.level_name : null
  });
}));

/* ---------------- 重置密码 ---------------- */
router.post('/reset-password', wrap(async function (req, res) {
  const b = req.body || {};
  const account = String(b.account || '').trim();
  const pwd = String(b.newPassword || b.password || '');

  if (!account) return fail(res, '请填写手机号或邮箱');
  if (pwd.length < 6) return fail(res, '新密码至少 6 位');

  const codeErr = checkCode(account, b.code);
  if (codeErr) return fail(res, codeErr);

  const user = await db.queryOne('SELECT id FROM users WHERE username = ? OR phone = ? OR email = ? LIMIT 1', [account, account, account]);
  if (!user) return fail(res, '该账号不存在', 404);

  await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [await password.hash(pwd), user.id]);
  codes.delete(account);
  ok(res, { reset: true });
}));

module.exports = router;
