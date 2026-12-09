'use strict';

/**
 * 后台：消息模板管理（短信 / 邮件文案）
 */

const express = require('express');
const db = require('../../config/db');
const templates = require('../../utils/templates');
const { ok, fail, wrap } = require('../../utils/respond');
const { requireAdmin, requireWrite, requireDelete, logOperation } = require('../../middlewares/auth');

const router = express.Router();
router.use(requireAdmin);

const SAMPLE = {
  code: '123456',
  minutes: '5',
  site: '上海上雅塑料高分子材料有限公司',
  nickname: '张先生',
  name: '张先生',
  orderNo: 'YC20261130000001',
  amount: '4,200.00',
  product: '防水卷材专用母粒',
  qty: '500'
};

/* 列表 */
router.get('/', wrap(async function (req, res) {
  const where = [];
  const params = [];
  if (req.query.channel) { where.push('channel = ?'); params.push(req.query.channel); }

  const list = await db.query(
    'SELECT * FROM message_templates' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY channel DESC, id ASC',
    params
  );

  // 附带渲染后的预览，方便后台直接看效果
  list.forEach(function (t) {
    t.preview = templates.render(t.body, SAMPLE);
    t.preview_subject = templates.render(t.subject, SAMPLE);
    // 表格里用的纯文本版（去掉 HTML 标签）
    t.preview_text = String(t.preview || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  });

  ok(res, { list, sample: SAMPLE });
}));

/* 新建 */
router.post('/', requireWrite, wrap(async function (req, res) {
  const b = req.body || {};
  const channel = b.channel === 'email' ? 'email' : 'sms';
  const code = String(b.code || '').trim();
  if (!/^[a-z][a-z0-9_]{2,40}$/.test(code)) return fail(res, '调用标识要用小写字母、数字、下划线');
  if (!String(b.name || '').trim()) return fail(res, '请填写模板名称');
  if (!String(b.body || '').trim()) return fail(res, '请填写文案内容');

  const dup = await db.queryOne(
    'SELECT id FROM message_templates WHERE channel = ? AND code = ? LIMIT 1', [channel, code]
  );
  if (dup) return fail(res, '该渠道下已有同名标识');

  const r = await db.execute(
    `INSERT INTO message_templates (channel, code, name, subject, body, provider_template, enabled, remark)
     VALUES (?,?,?,?,?,?,?,?)`,
    [channel, code, String(b.name).slice(0, 80), b.subject ? String(b.subject).slice(0, 200) : null,
     String(b.body), b.provider_template ? String(b.provider_template).slice(0, 80) : null,
     b.enabled === undefined ? 1 : Number(b.enabled), b.remark ? String(b.remark).slice(0, 200) : null]
  );
  templates.clearCache();
  await logOperation(req.admin.id, 'templates', 'create', r.insertId, { channel, code }, req);
  ok(res, { id: r.insertId }, 201);
}));

/* 修改 */
router.put('/:id', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const old = await db.queryOne('SELECT * FROM message_templates WHERE id = ? LIMIT 1', [id]);
  if (!old) return fail(res, '模板不存在', 404);

  const b = req.body || {};
  if (b.code && !/^[a-z][a-z0-9_]{2,40}$/.test(String(b.code).trim())) {
    return fail(res, '调用标识要用小写字母、数字、下划线');
  }
  if (b.code && String(b.code).trim() !== old.code) {
    const dup = await db.queryOne(
      'SELECT id FROM message_templates WHERE channel = ? AND code = ? AND id <> ? LIMIT 1',
      [old.channel, String(b.code).trim(), id]
    );
    if (dup) return fail(res, '该渠道下已有同名标识');
  }
  if (b.body !== undefined && !String(b.body).trim()) return fail(res, '文案内容不能为空');

  await db.execute(
    `UPDATE message_templates
        SET code = ?, name = ?, subject = ?, body = ?, provider_template = ?, enabled = ?, remark = ?
      WHERE id = ?`,
    [b.code === undefined ? old.code : String(b.code).trim(),
     b.name === undefined ? old.name : String(b.name).slice(0, 80),
     b.subject === undefined ? old.subject : (b.subject ? String(b.subject).slice(0, 200) : null),
     b.body === undefined ? old.body : String(b.body),
     b.provider_template === undefined ? old.provider_template : (b.provider_template ? String(b.provider_template).slice(0, 80) : null),
     b.enabled === undefined ? old.enabled : Number(b.enabled),
     b.remark === undefined ? old.remark : (b.remark ? String(b.remark).slice(0, 200) : null),
     id]
  );
  templates.clearCache();
  await logOperation(req.admin.id, 'templates', 'update', id, null, req);
  ok(res, { id });
}));

/* 删除 */
router.delete('/:id', requireDelete, wrap(async function (req, res) {
  const r = await db.execute('DELETE FROM message_templates WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return fail(res, '模板不存在', 404);
  templates.clearCache();
  await logOperation(req.admin.id, 'templates', 'delete', req.params.id, null, req);
  ok(res, { deleted: true });
}));

/* 发送测试（短信走真实通道，console 模式则打到服务端日志） */
router.post('/:id/test', requireWrite, wrap(async function (req, res) {
  const id = Number(req.params.id);
  const to = String((req.body || {}).to || '').trim();
  if (!to) return fail(res, '请填写测试接收地址');

  const tpl = await db.queryOne('SELECT * FROM message_templates WHERE id = ? LIMIT 1', [id]);
  if (!tpl) return fail(res, '模板不存在', 404);

  if (tpl.channel === 'sms') {
    if (!/^\d{6,15}$/.test(to)) return fail(res, '手机号格式不正确');
    const sms = require('../../utils/sms');
    try {
      const r = await sms.sendCode(to, '123456', { templateCode: tpl.provider_template });
      ok(res, { sent: true, provider: r.provider, mock: !!r.mock });
    } catch (e) {
      return fail(res, e.message, 503, 'SEND_FAILED');
    }
  } else {
    return fail(res, '邮件服务尚未配置，暂时无法测试发送', 503, 'MAIL_NOT_READY');
  }
}));

module.exports = router;
