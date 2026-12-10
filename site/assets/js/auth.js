/* 登录 / 注册 / 找回密码 —— 对接后端 API */
(function () {
  'use strict';

  /* ================= 轮播 ================= */
  var slides = [].slice.call(document.querySelectorAll('.auth-slide'));
  var dots = [].slice.call(document.querySelectorAll('#dots button'));
  var idx = 0, timer = null;

  function go(i) {
    if (!slides.length) return;
    idx = (i + slides.length) % slides.length;
    slides.forEach(function (s, k) { s.classList.toggle('is-active', k === idx); });
    dots.forEach(function (d, k) { d.classList.toggle('is-active', k === idx); });
  }
  function start() { stop(); if (slides.length > 1) timer = setInterval(function () { go(idx + 1); }, 5500); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  dots.forEach(function (d) { d.addEventListener('click', function () { go(+d.dataset.i); start(); }); });
  start();

  /* ================= 视图切换 ================= */
  var tabs = document.getElementById('authTabs');
  var tabBtns = [].slice.call(document.querySelectorAll('.auth-tab'));
  var forms = {
    login: document.getElementById('formLogin'),
    register: document.getElementById('formRegister'),
    forgot: document.getElementById('formForgot')
  };
  var head = document.getElementById('authHead');
  var headTitle = document.getElementById('authHeadTitle');
  var headDesc = document.getElementById('authHeadDesc');
  var errorBox = document.getElementById('authError');
  var okBox = document.getElementById('authOk');

  function clearAlerts() {
    if (errorBox) { errorBox.hidden = true; errorBox.textContent = ''; }
    if (okBox) { okBox.hidden = true; okBox.textContent = ''; }
  }
  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.hidden = false;
    if (okBox) okBox.hidden = true;
  }
  function showOk(msg) {
    if (!okBox) return;
    okBox.textContent = msg;
    okBox.hidden = false;
    if (errorBox) errorBox.hidden = true;
  }

  function showView(name) {
    clearAlerts();
    Object.keys(forms).forEach(function (k) {
      if (forms[k]) forms[k].classList.toggle('is-active', k === name);
    });
    var isAuthTab = (name === 'login' || name === 'register');
    if (tabs) tabs.hidden = !isAuthTab;
    if (head) head.hidden = isAuthTab;
    if (name === 'forgot') {
      if (headTitle) headTitle.textContent = '找回密码';
      if (headDesc) headDesc.textContent = '验证手机号或邮箱后重设密码';
    }
    if (tabs && isAuthTab) {
      tabs.dataset.active = name;
      tabBtns.forEach(function (b) { b.classList.toggle('is-active', b.dataset.tab === name); });
    }
  }

  tabBtns.forEach(function (b) { b.addEventListener('click', function () { showView(b.dataset.tab); }); });
  document.querySelectorAll('[data-view]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); showView(el.dataset.view); });
  });

  /* ================= 图片验证码（仅登录） ================= */
  var CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  var COLORS = ['#2f7f39', '#3ea34b', '#1f6b8c', '#8a5a2b', '#7a3f8a', '#b5442f'];
  var captchaValue = '';
  function rnd(n) { return Math.floor(Math.random() * n); }

  function drawCaptcha(canvas, code) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#f4f9f4'); g.addColorStop(1, '#e8f2ea');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (var d = 0; d < 30; d++) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(62,163,75,' + (0.08 + Math.random() * 0.18) + ')';
      ctx.arc(rnd(W), rnd(H), 1 + Math.random() * 2, 0, Math.PI * 2); ctx.fill();
    }
    for (var j = 0; j < 4; j++) {
      ctx.save();
      ctx.translate(20 + j * 34 + rnd(8) - 4, 36 + rnd(10) - 5);
      ctx.rotate((rnd(50) - 25) * Math.PI / 180);
      ctx.font = '700 ' + (26 + rnd(8)) + 'px Georgia, serif';
      ctx.fillStyle = COLORS[rnd(COLORS.length)];
      ctx.textBaseline = 'middle';
      ctx.fillText(code[j], 0, 0);
      ctx.restore();
    }
    for (var l = 0; l < 4; l++) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(60,110,80,' + (0.2 + Math.random() * 0.25) + ')';
      ctx.lineWidth = 1 + Math.random();
      ctx.moveTo(rnd(W), rnd(H)); ctx.lineTo(rnd(W), rnd(H)); ctx.stroke();
    }
  }

  function newCaptcha() {
    var code = '';
    for (var i = 0; i < 4; i++) code += CHARS[rnd(CHARS.length)];
    captchaValue = code;
    document.querySelectorAll('canvas[data-captcha]').forEach(function (c) { drawCaptcha(c, code); });
  }
  document.querySelectorAll('canvas[data-captcha]').forEach(function (c) { c.addEventListener('click', newCaptcha); });
  if (document.querySelector('canvas[data-captcha]')) newCaptcha();
  function checkCaptcha(input) { return String(input || '').trim().toUpperCase() === captchaValue; }

  /* ================= 区号（来自 countries.js，约 160 个国家/地区）================= */
  var COUNTRIES = (window.COUNTRY_LIST || [['CN', '中国', '86']]).map(function (c) {
    return { iso: c[0], name: c[1], dial: c[2] };
  });

  /* 英文模式下用系统内置的国家名（Intl.DisplayNames） */
  function countryLabel(iso, zhName) {
    try {
      if (window.YC_I18N && window.YC_I18N.lang === 'en' && window.Intl && Intl.DisplayNames) {
        var n = new Intl.DisplayNames(['en'], { type: 'region' }).of(iso);
        if (n) return n;
      }
    } catch (e) {}
    return zhName;
  }

  var sel = document.getElementById('countrySelect');
  if (sel) {
    COUNTRIES.forEach(function (c, i) {
      var o = document.createElement('option');
      o.value = c.dial;
      o.textContent = countryLabel(c.iso, c.name) + ' +' + c.dial;
      if (c.iso === 'CN') o.selected = true;
      sel.appendChild(o);
    });
  }

  /* 输入框里带 + 号时，自动匹配对应国家 */
  function detectDial(value) {
    var v = String(value || '').trim();
    if (v.charAt(0) !== '+') return null;
    var digits = v.slice(1).replace(/\D/g, '');
    // 从长到短匹配，避免 +1 抢走 +1809
    var sorted = COUNTRIES.slice().sort(function (a, b) { return b.dial.length - a.dial.length; });
    for (var i = 0; i < sorted.length; i++) {
      if (digits.indexOf(sorted[i].dial) === 0) return sorted[i];
    }
    return null;
  }

  /* ================= 密码可见 ================= */
  document.querySelectorAll('[data-eye]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var input = document.getElementById(btn.dataset.eye);
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.style.opacity = show ? '1' : '0.55';
    });
  });

  /* ================= Toast ================= */
  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2600);
  }
  document.querySelectorAll('[data-toast]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); toast(el.dataset.toast); });
  });

  /* ================= API ================= */
  function api(method, url, body) {
    return fetch('/api' + url, {
      method: method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: '响应异常' }; })
        .then(function (json) {
          if (!json.ok) throw new Error(json.error || '请求失败');
          return json.data;
        });
    });
  }

  function isEn() { return !!(window.YC_I18N && window.YC_I18N.lang === 'en'); }

  // 登录后跳回来源页（只接受站内相对路径）
  function nextUrl() {
    var n = new URLSearchParams(location.search).get('next');
    if (!n) return 'index.html';
    if (n.indexOf('http') === 0 || n.indexOf('//') === 0) return 'index.html';
    return n;
  }
  function t(zh, en) { return isEn() ? en : zh; }

  /* ================= 验证码按钮 ================= */
  function makeCodeSender(opts) {
    var btn = opts.btn, hint = opts.hint;
    var state = { left: 0, timer: null };

    function paint() {
      if (state.left > 0) {
        btn.disabled = true;
        btn.textContent = t(state.left + 's 后重发', state.left + 's to resend');
      } else {
        btn.disabled = false;
        btn.textContent = t('重新获取', 'Resend');
      }
    }

    btn.addEventListener('click', function () {
      var target = opts.getTarget();
      if (target.error) return showError(target.error);

      api('POST', '/auth/send-code', { account: target.value }).then(function (data) {
        if (hint) {
          hint.textContent = t(
            '验证码已发送至 ' + target.value + '，5 分钟内有效',
            'Code sent to ' + target.value + ', valid for 5 minutes'
          );
        }
        toast(data.devCode
          ? t('验证码（本地开发）：' + data.devCode, 'Code (local dev): ' + data.devCode)
          : t('验证码已发送', 'Code sent'));

        state.left = 60;
        paint();
        clearInterval(state.timer);
        state.timer = setInterval(function () {
          state.left -= 1;
          if (state.left <= 0) { clearInterval(state.timer); state.left = 0; }
          paint();
        }, 1000);
      }).catch(function (e) { showError(e.message); });
    });

    return { repaint: paint };
  }

  var isEmail = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); };
  var isPhone = function (v) { return /^\+?\d{6,15}$/.test(v); };
  // 保留国际区号：+1 (415) 555-1234 → +14155551234；13800001111 → 13800001111
  var normalizePhone = function (v) {
    var s = String(v || '').trim().replace(/[\s\-()]/g, '');
    if (s.charAt(0) === '+') return '+' + s.slice(1).replace(/\D/g, '');
    return s.replace(/\D/g, '');
  };

  var fReg = document.getElementById('formRegister');
  var fForgot = document.getElementById('formForgot');

  /* 把「区号选择 + 本地号码」组合成 E.164；用户直接输入 + 开头时以输入为准 */
  function composeNumber(raw, dial) {
    var v = String(raw || '').trim().replace(/[\s\-()]/g, '');
    if (!v) return '';
    if (v.charAt(0) === '+') return '+' + v.slice(1).replace(/\D/g, '');
    var d = v.replace(/\D/g, '');
    if (!d) return '';
    // 用户自己带了国家码（比如 8613800001111），就不再重复加
    if (dial && d.indexOf(dial) === 0 && d.length > dial.length + 5) return '+' + d;
    return dial ? '+' + dial + d : d;
  }

  if (fReg && document.getElementById('codeHintReg')) {
    var regHint = document.getElementById('codeHintReg');
    var countrySel = document.getElementById('countrySelect');
    fReg.account.addEventListener('input', function () {
      var v = (fReg.account.value || '').trim();

      // 用户手动输入 +86 / +1 时，同步右侧区号下拉
      if (sel && v.charAt(0) === '+') {
        var hit = detectDial(v);
        if (hit) sel.value = hit.dial;
      }
      if (isEmail(v)) {
        regHint.textContent = t('验证码会发送到该邮箱，请注意查收（可能在垃圾箱）', 'Code goes to this email, check spam too');
        if (countrySel) countrySel.style.display = 'none';
      } else {
        regHint.textContent = t('手机号会收到短信，邮箱会收到邮件', 'Phone gets SMS, email gets a mail');
        if (countrySel) countrySel.style.display = '';
      }
    });
  }

  if (fReg && document.getElementById('sendCodeBtnReg')) {
    makeCodeSender({
      btn: document.getElementById('sendCodeBtnReg'),
      hint: document.getElementById('codeHintReg'),
      getTarget: function () {
        var acc = (fReg.account.value || '').trim();
        if (!acc) return { error: t('请先填写手机号或邮箱', 'Enter your phone or email first') };
        if (isEmail(acc)) return { value: acc, channel: 'email' };
        var dial = sel ? sel.value : '86';
        var phone = composeNumber(acc, dial);
        if (!isPhone(phone)) return { error: t('格式不正确，请填写手机号或邮箱', 'Invalid phone or email') };
        return { value: phone, channel: 'sms', intl: !/^\+86/.test(phone) };
      }
    });
  }

  if (fForgot && document.getElementById('sendCodeBtn')) {
    makeCodeSender({
      btn: document.getElementById('sendCodeBtn'),
      hint: document.getElementById('codeHint'),
      getTarget: function () {
        var acc = (fForgot.account.value || '').trim();
        if (!acc) return { error: t('请先填写手机号或邮箱', 'Enter your phone or email') };
        if (!isEmail(acc) && !isPhone(acc)) return { error: t('格式不正确', 'Invalid format') };
        return { value: acc };
      }
    });
  }

  /* ================= 登录 ================= */
  var fLogin = document.getElementById('formLogin');
  if (fLogin) {
    fLogin.addEventListener('submit', function (e) {
      e.preventDefault();
      var account = (fLogin.account.value || '').trim();
      var pwd = fLogin.password.value || '';
      if (!account || !pwd) return showError(t('请填写账号和密码', 'Enter account and password'));
      if (!checkCaptcha(fLogin.captcha.value)) return showError(t('验证码不正确', 'Incorrect code'));

      var btn = fLogin.querySelector('.auth-submit');
      btn.disabled = true; btn.textContent = t('登录中…', 'Signing in…');

      api('POST', '/auth/login', { account: account, password: pwd }).then(function (user) {
        toast(t('登录成功，正在跳转…', 'Signed in, redirecting…'));
        var target = nextUrl();
        setTimeout(function () { location.replace(target); }, 600);
        void user;
      }).catch(function (err) {
        showError(err.message);
        btn.disabled = false; btn.textContent = t('登 录', 'Sign In');
        newCaptcha();
      });
    });
  }

  /* ================= 注册 ================= */
  if (fReg) {
    fReg.addEventListener('submit', function (e) {
      e.preventDefault();
      var accRaw = (fReg.account.value || '').trim();
      var isMail = isEmail(accRaw);
      var dial = sel ? sel.value : '86';
      var phone = isMail ? accRaw : composeNumber(accRaw, dial);
      var code = (fReg.code.value || '').trim();
      var p1 = fReg.password.value || '';
      var p2 = fReg.password2.value || '';

      if (!isMail && !isPhone(phone)) return showError(t('请输入有效的手机号或邮箱', 'Enter a valid phone or email'));
      if (!/^\d{6}$/.test(code)) return showError(t('请输入 6 位验证码', 'Enter the 6-digit code'));
      if (p1.length < 6) return showError(t('密码至少 6 位', 'Password must be at least 6 characters'));
      if (p1 !== p2) return showError(t('两次输入的密码不一致', 'Passwords do not match'));
      if (!fReg.agree.checked) return showError(t('请先阅读并同意服务条款', 'Please accept the terms'));

      var btn = fReg.querySelector('.auth-submit');
      btn.disabled = true; btn.textContent = t('提交中…', 'Submitting…');

      api('POST', '/auth/register', { account: phone, password: p1, code: code }).then(function () {
        toast(t('注册成功，正在跳转…', 'Registered, redirecting…'));
        var target2 = nextUrl();
        setTimeout(function () { location.replace(target2); }, 600);
      }).catch(function (err) {
        showError(err.message);
        btn.disabled = false; btn.textContent = t('注 册', 'Sign Up');
      });
    });
  }

  /* ================= 找回密码 ================= */
  if (fForgot) {
    fForgot.addEventListener('submit', function (e) {
      e.preventDefault();
      var acc = (fForgot.account.value || '').trim();
      var code = (fForgot.code.value || '').trim();
      var p1 = fForgot.password.value || '';
      var p2 = fForgot.password2.value || '';

      if (!acc) return showError(t('请输入手机号或邮箱', 'Enter your phone or email'));
      if (!/^\d{6}$/.test(code)) return showError(t('请输入 6 位验证码', 'Enter the 6-digit code'));
      if (p1.length < 6) return showError(t('新密码至少 6 位', 'Password must be at least 6 characters'));
      if (p1 !== p2) return showError(t('两次输入的新密码不一致', 'Passwords do not match'));

      var btn = fForgot.querySelector('.auth-submit');
      btn.disabled = true; btn.textContent = t('提交中…', 'Submitting…');

      api('POST', '/auth/reset-password', { account: acc, code: code, newPassword: p1 }).then(function () {
        showOk(t('密码已重置，请用新密码登录', 'Password reset, please sign in'));
        fForgot.reset();
        toast(t('密码已重置', 'Password reset'));
        btn.disabled = false; btn.textContent = t('重 置 密 码', 'Reset Password');
      }).catch(function (err) {
        showError(err.message);
        btn.disabled = false; btn.textContent = t('重 置 密 码', 'Reset Password');
      });
    });
  }

  /* ================= 第三方登录 ================= */
  var PROVIDER_LABEL = { google: 'Google', linkedin: 'LinkedIn', facebook: 'Facebook', wechat: '微信' };
  var socialBtns = Array.prototype.slice.call(document.querySelectorAll('[data-provider]'));

  if (socialBtns.length) {
    // 未配置的渠道置灰，点了给出提示
    fetch('/api/auth/oauth/providers', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var map = j.ok ? j.data : {};
        socialBtns.forEach(function (b) {
          var p = b.dataset.provider;
          var ready = !!(map[p] && map[p].ready);
          if (!ready) {
            b.classList.add('is-off');
            b.dataset.off = '1';
            b.title = (PROVIDER_LABEL[p] || p) + ' 登录暂未开通';
          }
        });
      })
      .catch(function () {});

    socialBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.dataset.provider;
        if (b.dataset.off) {
          return toast((PROVIDER_LABEL[p] || p) + ' 登录暂未开通');
        }
        var next = new URLSearchParams(location.search).get('next') || '/';
        location.href = '/api/auth/oauth/' + p + '?next=' + encodeURIComponent(next);
      });
    });
  }

  (function showOauthError() {
    var code = new URLSearchParams(location.search).get('oauth');
    if (!code) return;
    var p = new URLSearchParams(location.search).get('p');
    var label = PROVIDER_LABEL[p] || '第三方';
    var MSG = {
      not_configured: label + ' 登录暂未开通',
      unsupported: '不支持的登录方式',
      denied: '你取消了授权',
      state: '授权已失效，请重新发起',
      timeout: '授权超时，请重新发起',
      nocode: '没有拿到授权码，请重试',
      provider: label + ' 返回异常，请稍后再试',
      profile: '没有获取到 ' + label + ' 账号信息',
      server: '登录失败，请稍后再试'
    };
    setTimeout(function () { showError(MSG[code] || '登录失败，请稍后再试'); }, 200);
  })();

  /* ================= 打开时按 URL 决定视图 ================= */
  var q = new URLSearchParams(location.search);
  var view = q.get('view') || q.get('tab');
  if (view === 'register' || view === 'forgot') showView(view);
})();
