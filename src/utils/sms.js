'use strict';

/**
 * 短信发送（国内 + 国际双通道）
 *
 * provider：
 *   console  —— 本地开发用，验证码打到控制台，不发真实短信
 *   aliyun   —— 阿里云短信（国内消息 / 国际·港澳台消息）
 *
 * .env 配置：
 *   SMS_PROVIDER=aliyun
 *   ALIYUN_ACCESS_KEY_ID=xxx
 *   ALIYUN_ACCESS_KEY_SECRET=xxx
 *   ALIYUN_SMS_REGION=cn-hangzhou
 *
 *   # 国内（+86）
 *   ALIYUN_SMS_SIGN_NAME=上海上雅塑料
 *   ALIYUN_SMS_TEMPLATE_CODE=SMS_123456789
 *
 *   # 国际（港澳台及海外，需单独开通「国际/港澳台消息」并单独申请签名模板）
 *   ALIYUN_SMS_SIGN_NAME_INTL=Shanghai Yacai
 *   ALIYUN_SMS_TEMPLATE_CODE_INTL=SMS_987654321
 *
 * 说明：
 *   阿里云国内短信只能发 +86 号码；海外号码必须走国际短信产品，
 *   两套签名/模板互相独立，资费也不同（国际约 0.2~1 元/条起）。
 */

const crypto = require('crypto');
const env = require('../config/env');

const PROVIDER = (process.env.SMS_PROVIDER || 'console').toLowerCase();

const AK_ID = process.env.ALIYUN_ACCESS_KEY_ID || '';
const AK_SECRET = process.env.ALIYUN_ACCESS_KEY_SECRET || '';
const REGION = process.env.ALIYUN_SMS_REGION || 'cn-hangzhou';

// 国内
const SIGN_NAME = process.env.ALIYUN_SMS_SIGN_NAME || '';
const TEMPLATE_CODE = process.env.ALIYUN_SMS_TEMPLATE_CODE || '';

// 国际
const SIGN_NAME_INTL = process.env.ALIYUN_SMS_SIGN_NAME_INTL || '';
const TEMPLATE_CODE_INTL = process.env.ALIYUN_SMS_TEMPLATE_CODE_INTL || '';

/* 号码认证服务（短信认证）：平台自带签名模板，不需要备案 */
const PNVS_SIGN = process.env.ALIYUN_PNVS_SIGN_NAME || '';
const PNVS_TPL = process.env.ALIYUN_PNVS_TEMPLATE_CODE || '';

/** 阿里云要求的百分号编码（RFC 3986） */
function percentEncode(str) {
  return encodeURIComponent(String(str))
    .replace(/\+/g, '%20')
    .replace(/\*/g, '%2A')
    .replace(/%7E/g, '~');
}

/**
 * 规范化号码并判断归属
 *   +86 138... / 86138... / 138...      → 国内，返回 11 位号码
 *   +1 415... / 001415... / 1415...     → 国际，返回带国家码的纯数字
 * @returns {{number:string, isCN:boolean}}
 */
function classify(input) {
  let raw = String(input || '').trim().replace(/[\s\-()]/g, '');
  // 是否显式写了国际前缀（+ 或 00），这决定了 1 开头号码的归属
  const explicitIntl = raw.startsWith('+') || raw.startsWith('00');

  if (raw.startsWith('+')) raw = raw.slice(1);
  if (raw.startsWith('00')) raw = raw.slice(2);
  const s = raw.replace(/\D/g, '');

  // 带 86 前缀 → 国内
  if (/^86\d{11}$/.test(s)) return { number: s.slice(2), isCN: true };

  // 显式国际前缀：+86 也算国内，其余一律国际（+1、+44 等）
  if (explicitIntl) {
    if (/^86\d{11}$/.test(s)) return { number: s.slice(2), isCN: true };
    return { number: s, isCN: false };
  }

  // 无前缀的 11 位 1 开头 → 按国内手机号处理（外贸站默认国内更常见）
  if (/^1\d{10}$/.test(s)) return { number: s, isCN: true };

  // 其余按国际处理（必须带国家码，长度 8~15）
  return { number: s, isCN: false };
}

async function sendAliyun(phone, code, opts) {
  const conf = opts || {};
  const signName = conf.signName || (conf.intl ? SIGN_NAME_INTL : SIGN_NAME);
  const templateCode = conf.templateCode || (conf.intl ? TEMPLATE_CODE_INTL : TEMPLATE_CODE);

  // 国际/港澳台短信必须走新加坡地域（ap-southeast-1），国内走默认地域
  const region = conf.intl ? 'ap-southeast-1' : REGION;
  const endpoint = conf.intl ? 'https://dysmsapi.ap-southeast-1.aliyuncs.com/' : 'https://dysmsapi.aliyuncs.com/';

  const params = {
    AccessKeyId: AK_ID,
    Action: 'SendSms',
    Format: 'JSON',
    PhoneNumbers: String(phone),
    RegionId: region,
    SignName: signName,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomUUID(),
    SignatureVersion: '1.0',
    TemplateCode: templateCode,
    TemplateParam: JSON.stringify({ code: String(code) }),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    Version: '2017-05-25'
  };

  const canonical = Object.keys(params)
    .sort()
    .map(function (k) { return percentEncode(k) + '=' + percentEncode(params[k]); })
    .join('&');

  const stringToSign = 'POST&' + percentEncode('/') + '&' + percentEncode(canonical);
  const signature = crypto
    .createHmac('sha1', AK_SECRET + '&')
    .update(stringToSign)
    .digest('base64');

  const body = canonical + '&Signature=' + percentEncode(signature);

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: body
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }

  if (!res.ok || data.Code !== 'OK') {
    throw new Error('阿里云短信：' + (data.Message || data.Code || ('HTTP ' + res.status)));
  }
  return { provider: 'aliyun', bizId: data.BizId || null, intl: !!conf.intl };
}

/**
 * 号码认证服务（短信认证）发送：平台自带签名和模板，不需要备案
 * 文档：SendSmsVerifyCode
 */
async function sendPNVS(phone, code, opts) {
  const conf = opts || {};
  const signName = conf.signName || PNVS_SIGN;
  const templateCode = conf.templateCode || PNVS_TPL;
  if (!signName) throw new Error('号码认证签名未配置（ALIYUN_PNVS_SIGN_NAME）');

  const cc = conf.countryCode || '86';
  const params = {
    AccessKeyId: AK_ID,
    Action: 'SendSmsVerifyCode',
    CountryCode: cc,
    Format: 'JSON',
    PhoneNumber: String(phone),
    RegionId: 'cn-hangzhou',
    SignName: signName,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomUUID(),
    SignatureVersion: '1.0',
    TemplateParam: JSON.stringify({ code: String(code), min: '5' }),
    CodeLength: 6,
    ValidTime: 300,
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    Version: '2017-05-25'
  };
  if (templateCode) params.TemplateCode = templateCode;

  const canonical = Object.keys(params)
    .sort()
    .map(function (k) { return percentEncode(k) + '=' + percentEncode(params[k]); })
    .join('&');
  const stringToSign = 'POST&' + percentEncode('/') + '&' + percentEncode(canonical);
  const signature = crypto.createHmac('sha1', AK_SECRET + '&').update(stringToSign).digest('base64');
  const body = canonical + '&Signature=' + percentEncode(signature);

  const res = await fetch('https://dypnsapi.aliyuncs.com/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: body
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
  if (!res.ok || data.Code !== 'OK') {
    if (data.Code === 'isv.OUT_OF_SERVICE' || /insufficient balance/i.test(data.Message || '')) {
      throw new Error('短信账户余额不足');
    }
    if (data.Code === 'biz.FREQUENCY') {
      throw new Error('发送太频繁，请稍后再试');
    }
    throw new Error('短信认证：' + (data.Message || data.Code || ('HTTP ' + res.status)));
  }
  return { provider: 'aliyun-pnvs', bizId: data.RequestId || null, intl: false };
}

/** 短信认证是否已配置 */
function readyPNVS() {
  return PROVIDER === 'aliyun_pnvs' && !!(AK_ID && AK_SECRET && PNVS_SIGN);
}

/** 国内短信是否已配置 */
function readyCN() {
  return PROVIDER === 'aliyun' && !!(AK_ID && AK_SECRET && SIGN_NAME && TEMPLATE_CODE);
}

/** 国际短信是否已配置 */
function readyINTL() {
  return PROVIDER === 'aliyun' && !!(AK_ID && AK_SECRET && SIGN_NAME_INTL && TEMPLATE_CODE_INTL);
}

function ready() {
  return readyCN() || readyINTL() || (typeof readyPNVS === 'function' && readyPNVS());
}

/**
 * 发送验证码短信（自动判断国内 / 国际）
 * @param {string} phone 号码，可带 + 或国家码
 * @param {string} code  验证码
 * @param {{templateCode?:string, signName?:string}} [options]
 */
async function sendCode(phone, code, options) {
  const c = classify(phone);

  if (!c.number || c.number.length < 8 || c.number.length > 15) {
    throw new Error('手机号格式不正确');
  }

  /* 演示模式：只对白名单号码生效，短信没开通时把验证码直接返回前端
     用法：SMS_DEMO=1 SMS_DEMO_PHONES=13560980816 */
  const demoList = String(process.env.SMS_DEMO_PHONES || '').split(',').map(function (s) { return s.trim().replace(/^\+?86/, ''); }).filter(Boolean);
  if (process.env.SMS_DEMO === '1' && demoList.indexOf(c.number) >= 0) {
    const configured = c.isCN ? (readyCN() || readyPNVS()) : readyINTL();
    if (!configured) {
      console.log('[sms:demo] 白名单号码 ' + c.number + ' 走演示模式，验证码：' + code);
      return { provider: 'demo', mock: true, intl: !c.isCN };
    }
  }

  // 国际号码必须单独开通
  if (!c.isCN && !readyINTL() && PROVIDER === 'aliyun') {
    throw new Error('国际短信未开通（缺少 ALIYUN_SMS_SIGN_NAME_INTL / ALIYUN_SMS_TEMPLATE_CODE_INTL）');
  }

  if (PROVIDER === 'aliyun_pnvs') {
    if (!c.isCN) throw new Error('短信认证服务仅支持中国大陆号码，国际号码请用短信服务');
    if (!readyPNVS()) throw new Error('短信认证未配置完整（检查 ALIYUN_PNVS_* 环境变量）');
    return sendPNVS(c.number, code, {});
  }

  if (PROVIDER === 'aliyun') {
    if (c.isCN && !readyCN()) throw new Error('短信服务未配置完整（检查 ALIYUN_* 环境变量）');
    return sendAliyun(c.number, code, {
      intl: !c.isCN,
      templateCode: (options && options.templateCode) || (c.isCN ? TEMPLATE_CODE : TEMPLATE_CODE_INTL),
      signName: c.isCN ? SIGN_NAME : SIGN_NAME_INTL
    });
  }

  if (PROVIDER === 'console') {
    if (env.isProd) throw new Error('生产环境未配置短信服务商（SMS_PROVIDER）');
    console.log('[sms:console] ' + (c.isCN ? '国内' : '国际') + ' 发给 ' + c.number + ' 的验证码：' + code);
    return { provider: 'console', mock: true, intl: !c.isCN };
  }

  throw new Error('不支持的短信服务商：' + PROVIDER);
}

module.exports = { sendCode, ready, readyCN, readyINTL, readyPNVS, classify, provider: PROVIDER };
