require('dotenv').config();
const captcha = require('../src/utils/captcha');
const userModel = require('../src/models/user');

(async () => {
  // 1. 验证码
  const req = { session: {} };
  const svg = captcha.issue(req);
  const code = req.session.captcha.code;
  console.log('captcha 生成:', code.length === 4, '| SVG 前缀:', svg.slice(0, 4));
  console.log('captcha 校验(错):', captcha.verify(req, 'XXXX'));

  const req2 = { session: {} };
  captcha.issue(req2);
  const c2 = req2.session.captcha.code;
  console.log('captcha 校验(对):', captcha.verify(req2, c2.toLowerCase()));
  console.log('captcha 一次性:', captcha.verify(req2, c2));

  // 2. 种子用户登录
  const u = await userModel.verify('user01', '123456');
  console.log('user01/123456 登录:', !!u, u && u.nickname);
  const byPhone = await userModel.verify('13900000001', '123456');
  console.log('手机号登录:', !!byPhone);
  const byEmail = await userModel.verify('user01@example.com', '123456');
  console.log('邮箱登录:', !!byEmail);
  const banned = await userModel.verify('user07', '123456');
  console.log('封禁用户登录成功但被标记:', !!banned, '| isBanned =', userModel.isBanned(banned));
  const bad = await userModel.verify('user01', 'wrong');
  console.log('错误密码:', bad);

  // 3. 注册 + 改密
  const phone = '199' + String(Date.now()).slice(-8);
  const id = await userModel.createByPhone({ phone, password: 'abc123456', ip: '127.0.0.1' });
  console.log('注册新用户 id=', id);
  console.log('重复手机号检测:', await userModel.existsPhone(phone));
  const nu = await userModel.verify(phone, 'abc123456');
  console.log('新用户登录:', !!nu);
  await userModel.changePassword(id, 'newpass123');
  console.log('改密后旧密码:', await userModel.checkPassword(id, 'abc123456'));
  console.log('改密后新密码:', await userModel.checkPassword(id, 'newpass123'));
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });

