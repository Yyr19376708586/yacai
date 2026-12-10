/* 全站公共脚本：Toast + WhatsApp + 语言切换 + 用户弹窗（对接 API） */
(function () {
  'use strict';

  /* ---------- Toast ---------- */
  var toastEl = null, toastTimer = null;
  function ensureToast() {
    if (toastEl) return toastEl;
    toastEl = document.createElement('div');
    toastEl.className = 'yc-toast';
    document.body.appendChild(toastEl);
    return toastEl;
  }
  function toast(msg) {
    var el = ensureToast();
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2400);
  }

  window.YC = window.YC || {};
  window.YC.toast = toast;

  var API_BASE = '/api';

  /* 动态插入的文案也要过一遍翻译（i18n.js 先于本文件加载） */
  function tr(zh) {
    try {
      return (window.YC_I18N && window.YC_I18N.tr) ? window.YC_I18N.tr(zh) : zh;
    } catch (e) { return zh; }
  }

  function api(method, url, body) {
    return fetch(API_BASE + url, {
      method: method,
      credentials: 'same-origin',
      cache: method === 'GET' ? 'no-store' : 'default',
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
  window.YC.api = api;

  /* ---------- 会话 ---------- */
  window.YC.me = null;

  window.YC.getMe = function () { return window.YC.me; };

  window.YC.refreshUser = function () {
    return api('GET', '/auth/me').then(function (me) { window.YC.me = me; return me; })
      .catch(function () { window.YC.me = null; return null; });
  };

  /* 是否被限制下单（同步读取缓存） */
  window.YC.orderBlock = function () {
    var me = window.YC.me;
    if (!me || me.status !== 0) return null;
    var type = me.ban_type || 'permanent';
    if (type === 'temp' && me.ban_until) {
      var end = new Date(String(me.ban_until).replace(/-/g, '/') + ' 23:59:59').getTime();
      if (Date.now() > end) return null;
      return {
        type: 'temp',
        until: me.ban_until,
        days: Math.max(1, Math.ceil((end - Date.now()) / 86400000)),
        reason: me.ban_reason || '违反平台规则'
      };
    }
    return { type: 'permanent', until: '', days: 0, reason: me.ban_reason || '违反平台规则' };
  };

  /* ---------- WhatsApp ---------- */
  /* ---------- WhatsApp（号码取站点设置，没配就不显示） ---------- */
  var WA = {
    number: '',
    zh: '你好，我在官网看到你们的母粒产品，想咨询一下：',
    en: 'Hi, I found your masterbatch products on your website. I would like to ask about: '
  };

  function waUrl() {
    if (!WA.number) return '#';
    var en = window.YC_I18N && window.YC_I18N.lang === 'en';
    return 'https://wa.me/' + WA.number + '?text=' + encodeURIComponent(en ? WA.en : WA.zh);
  }
  window.YC.whatsapp = waUrl;

  function mountFab() {
    if (!WA.number || document.getElementById('waFab')) return;
    var fab = document.createElement('a');
    fab.id = 'waFab';
    fab.className = 'wa-fab';
    fab.target = '_blank';
    fab.rel = 'noopener noreferrer';
    fab.setAttribute('aria-label', 'WhatsApp');
    fab.innerHTML = '<span class="wa-fab-tip">WhatsApp 咨询</span>'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5A11.9 11.9 0 0 0 12 0C5.37 0 0 5.37 0 12c0 2.11.55 4.17 1.6 5.99L0 24l6.16-1.61A11.94 11.94 0 0 0 12 24c6.63 0 12-5.37 12-12 0-3.2-1.25-6.22-3.5-8.5zM12 21.8c-1.85 0-3.66-.5-5.24-1.44l-.38-.22-3.88 1.02 1.04-3.79-.25-.39A9.78 9.78 0 0 1 2.2 12c0-5.4 4.4-9.8 9.8-9.8s9.8 4.4 9.8 9.8-4.4 9.8-9.8 9.8zm5.47-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.76-1.66-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.01-1.04 2.47 0 1.46 1.06 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/></svg>';
    document.body.appendChild(fab);
  }

  function applyWhatsApp() {
    var blocks = document.querySelectorAll('[data-wa-link], .wa-block');

    if (!WA.number) {
      var old = document.getElementById('waFab');
      if (old) old.remove();
      blocks.forEach(function (el) { el.style.display = 'none'; });
      return;
    }

    var en = window.YC_I18N && window.YC_I18N.lang === 'en';
    blocks.forEach(function (el) { el.style.display = ''; });
    document.querySelectorAll('[data-wa-link]').forEach(function (a) { a.href = waUrl(); });
    var fab = document.getElementById('waFab');
    if (fab) {
      fab.href = waUrl();
      var tip = fab.querySelector('.wa-fab-tip');
      if (tip) tip.textContent = en ? 'Chat on WhatsApp' : 'WhatsApp 咨询';
    }
  }

  fetch('/api/public/site', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      var n = j.ok && j.data && j.data.settings ? j.data.settings.site_whatsapp : '';
      WA.number = String(n || '').replace(/[^\d]/g, '');
    })
    .catch(function () {})
    .then(function () {
      mountFab();
      applyWhatsApp();
    });

  document.addEventListener('yacai:lang', applyWhatsApp);

  /* ---------- 语言切换按钮 ---------- */
  if (window.YC_I18N) {
    var headerInner = document.querySelector('.header-inner');
    if (headerInner) {
      var langBtn = window.YC_I18N.mount(headerInner);
      var slotEl = document.getElementById('userSlot');
      if (langBtn && slotEl) headerInner.insertBefore(langBtn, slotEl);
    }
  }

  /* ---------- 移动端导航 ---------- */
  (function mountNav() {
    var header = document.querySelector('.site-header');
    if (!header) return;
    var inner = header.querySelector('.header-inner');
    var nav = header.querySelector('.nav');
    if (!inner || !nav) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-toggle';
    btn.setAttribute('aria-label', '打开菜单');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span></span><span></span><span></span>';
    inner.appendChild(btn);

    // 菜单底部补一条热线，手机上没有头部热线
    var hotline = inner.querySelector('.hotline');
    if (hotline) {
      var extra = document.createElement('div');
      extra.className = 'nav-extra';
      extra.innerHTML = '<div class="nav-hotline">' + hotline.innerHTML + '</div>';
      nav.appendChild(extra);
    }

    function close() {
      if (!document.body.classList.contains('nav-open')) return;
      document.body.classList.remove('nav-open');
      btn.setAttribute('aria-expanded', 'false');
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = document.body.classList.toggle('nav-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') close();
    });

    document.addEventListener('click', function (e) {
      if (!header.contains(e.target)) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) close();
    });

  })();

  /* ---------- 用户弹窗 ---------- */
  var slot = document.getElementById('userSlot');
  if (!slot) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function maskPhone(p) {
    p = String(p || '');
    return p.replace(/^(\d{3})\d{4}(\d+)$/, '$1****$2');
  }
  function isEn() { return !!(window.YC_I18N && window.YC_I18N.lang === 'en'); }

  function banText(block) {
    if (!block) return '';
    var extra = block.type === 'temp'
      ? (isEn() ? ' It will be lifted on ' + block.until + '.' : '将于 ' + block.until + ' 自动恢复。')
      : '';
    return isEn()
      ? 'This account is suspended from ordering (' + block.reason + '). Browsing and appointments are unaffected.' + extra
      : '当前账号已被限制下单：' + block.reason + '。浏览、预约等功能不受影响。' + extra;
  }

  var BIND_LABEL = { wechat: '微信', google: 'Google', facebook: 'Facebook' };

  function openBindModal(type, done) {
    var label = BIND_LABEL[type];
    var mask = document.createElement('div');
    mask.className = 'uw-mask';
    mask.innerHTML = '<div class="uw-modal">'
      + '<h3>绑定 ' + label + '</h3>'
      + '<p>填写你的 ' + label + ' 账号，方便客服联系你，也能用它登录。</p>'
      + '<input id="uwBindInput" maxlength="80" placeholder="' + (type === 'wechat' ? '微信号' : '账号 / 邮箱 / ID') + '">'
      + '<div class="uw-bind-tip" id="uwBindTip">每个 ' + label + ' 账号只能绑定一个本站账号；已被占用时会在这里提示。</div>'
      + '<div class="uw-modal-actions">'
      + '<button class="uw-btn-ghost" type="button" data-close>取消</button>'
      + '<button class="uw-btn-primary" type="button" data-ok>保存</button>'
      + '</div></div>';
    document.body.appendChild(mask);

    var input = mask.querySelector('#uwBindInput');
    var tip = mask.querySelector('#uwBindTip');
    var okBtn = mask.querySelector('[data-ok]');
    var taken = false;

    input.focus();

    function setTip(text, kind) {
      tip.textContent = text;
      tip.className = 'uw-bind-tip' + (kind ? ' is-' + kind : '');
    }

    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.hasAttribute('data-close')) close();
    });

    /* 输入时实时查重，避免填完才被拒绝 */
    var timer = null;
    input.addEventListener('input', function () {
      var val = input.value.trim();
      taken = false;
      okBtn.disabled = false;
      setTip('每个 ' + label + ' 账号只能绑定一个本站账号；已被占用时会在这里提示。');

      if (!val) return;
      clearTimeout(timer);
      timer = setTimeout(function () {
        api('GET', '/user/bindings/check?type=' + encodeURIComponent(type) + '&value=' + encodeURIComponent(val))
          .then(function (r) {
            if (input.value.trim() !== val) return;
            if (r.available) {
              setTip('该 ' + label + ' 可以绑定', 'ok');
            } else {
              taken = true;
              okBtn.disabled = true;
              setTip('该 ' + label + ' 已被其他账号绑定，不能重复绑定。如果这是你的账号，请用原账号登录或联系客服合并。', 'bad');
            }
          })
          .catch(function () { /* 查询失败就不拦，交给提交时的校验 */ });
      }, 450);
    });

    okBtn.addEventListener('click', function () {
      var val = input.value.trim();
      if (!val) { setTip('请填写账号', 'bad'); return; }
      if (taken) return;
      okBtn.disabled = true;
      api('PUT', '/user/bindings/' + type, { value: val })
        .then(function () { return api('GET', '/auth/me'); })
        .then(function (me) { close(); toast('已绑定 ' + label); done(me); })
        .catch(function (err) {
          okBtn.disabled = false;
          // 409 = 被别人占用，给出明确指引
          if (String(err.message || '').indexOf('已被') >= 0) {
            setTip(err.message + '。如果这是你的账号，请用原账号登录，或联系客服合并。', 'bad');
          } else {
            setTip(err.message || '绑定失败，请重试', 'bad');
          }
        });
    });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') okBtn.click();
    });
  }

  /* ---------- 地址管理 ---------- */
  function openAddressModal() {
    var mask = document.createElement('div');
    mask.className = 'uw-mask';
    mask.innerHTML = '<div class="uw-modal uw-modal-lg"><div id="addrBox"></div></div>';
    document.body.appendChild(mask);

    var box = mask.querySelector('#addrBox');

    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });

    function esc2(s) { return esc(s); }

    function listView() {
      api('GET', '/user/addresses').then(function (list) {
        box.innerHTML =
          '<div class="uw-head"><h3>收货地址</h3><button class="uw-close" type="button" data-close>×</button></div>'
          + (list.length
            ? '<ul class="addr-list">' + list.map(function (a) {
                return '<li class="addr-item">'
                  + '<div class="addr-main"><strong>' + esc2(a.receiver) + '</strong><span>' + esc2(a.phone) + '</span>'
                  + (a.is_default ? '<em class="addr-default">默认</em>' : '') + '</div>'
                  + '<div class="addr-text">' + esc2([a.province, a.city, a.district, a.detail].filter(Boolean).join(' ')) + '</div>'
                  + '<div class="addr-ops">'
                  + (a.is_default ? '' : '<button type="button" data-def="' + a.id + '">设为默认</button>')
                  + '<button type="button" data-edit="' + a.id + '">编辑</button>'
                  + '<button type="button" class="danger" data-del="' + a.id + '">删除</button>'
                  + '</div></li>';
              }).join('') + '</ul>'
            : '<div class="addr-empty">还没有收货地址，添加一个下次下单更方便</div>')
          + '<button class="uw-btn-primary uw-block" type="button" data-new>+ 新增地址</button>';

        box.querySelector('[data-close]').addEventListener('click', close);
        box.querySelector('[data-new]').addEventListener('click', function () { formView(null); });

        box.querySelectorAll('[data-edit]').forEach(function (b) {
          b.addEventListener('click', function () {
            var item = list.filter(function (x) { return String(x.id) === b.dataset.edit; })[0];
            formView(item);
          });
        });
        box.querySelectorAll('[data-def]').forEach(function (b) {
          b.addEventListener('click', function () {
            api('PUT', '/user/addresses/' + b.dataset.def + '/default')
              .then(listView).catch(function (e) { toast(e.message); });
          });
        });
        box.querySelectorAll('[data-del]').forEach(function (b) {
          b.addEventListener('click', function () {
            api('DELETE', '/user/addresses/' + b.dataset.del)
              .then(function () { toast('已删除'); listView(); })
              .catch(function (e) { toast(e.message); });
          });
        });
      }).catch(function (e) {
        box.innerHTML = '<p style="color:#8a9a90;">' + esc(e.message) + '</p>';
      });
    }

    function formView(a) {
      var data = a || {};
      box.innerHTML =
        '<div class="uw-head"><h3>' + (a ? '编辑地址' : '新增地址') + '</h3><button class="uw-close" type="button" data-back>×</button></div>'
        + '<div class="addr-form">'
        + '<div class="addr-row"><label>收货人</label><input id="adReceiver" maxlength="50" value="' + esc2(data.receiver || '') + '"></div>'
        + '<div class="addr-row"><label>手机号</label><input id="adPhone" maxlength="30" value="' + esc2(data.phone || '') + '"></div>'
        + '<div class="addr-row addr-row-3">'
        + '<input id="adProvince" placeholder="省" maxlength="50" value="' + esc2(data.province || '') + '">'
        + '<input id="adCity" placeholder="市" maxlength="50" value="' + esc2(data.city || '') + '">'
        + '<input id="adDistrict" placeholder="区/县" maxlength="50" value="' + esc2(data.district || '') + '">'
        + '</div>'
        + '<div class="addr-row"><label>详细地址</label><input id="adDetail" maxlength="255" placeholder="街道、门牌号" value="' + esc2(data.detail || '') + '"></div>'
        + '<label class="addr-check"><input type="checkbox" id="adDefault"' + (data.is_default ? ' checked' : '') + '> 设为默认地址</label>'
        + '</div>'
        + '<div class="uw-modal-actions">'
        + '<button class="uw-btn-ghost" type="button" data-back>返回</button>'
        + '<button class="uw-btn-primary" type="button" data-save>保存</button>'
        + '</div>';

      box.querySelectorAll('[data-back]').forEach(function (b) { b.addEventListener('click', listView); });

      box.querySelector('[data-save]').addEventListener('click', function () {
        var payload = {
          receiver: box.querySelector('#adReceiver').value.trim(),
          phone: box.querySelector('#adPhone').value.trim(),
          province: box.querySelector('#adProvince').value.trim(),
          city: box.querySelector('#adCity').value.trim(),
          district: box.querySelector('#adDistrict').value.trim(),
          detail: box.querySelector('#adDetail').value.trim(),
          is_default: box.querySelector('#adDefault').checked ? 1 : 0
        };
        if (!payload.receiver) return toast('请填写收货人');
        if (!/^\d{6,15}$/.test(payload.phone)) return toast('请填写有效手机号');
        if (!payload.detail) return toast('请填写详细地址');

        var req = a ? api('PUT', '/user/addresses/' + a.id, payload) : api('POST', '/user/addresses', payload);
        req.then(function () { toast('已保存'); listView(); }).catch(function (e) { toast(e.message); });
      });
    }

    listView();
  }

  /* ---------- 我的订单 ---------- */
  var ORDER_STATUS = ['待处理', '已确认', '已发货', '已收货', '已结款', '已取消'];

  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {});
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* 忽略 */ }
    ta.remove();
    return Promise.resolve();
  }

  /** 通用小弹窗（确认框） */
  function uwConfirm(text, onOk) {
    var mask = document.createElement('div');
    mask.className = 'uw-mask';
    mask.innerHTML = '<div class="uw-modal uw-confirm">'
      + '<p>' + esc(text) + '</p>'
      + '<div class="uw-confirm-btns">'
      + '<button type="button" class="uw-cbtn" data-no>再想想</button>'
      + '<button type="button" class="uw-cbtn uw-cbtn-ok" data-yes>确定</button>'
      + '</div></div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.hasAttribute('data-no')) mask.remove();
      if (e.target.hasAttribute('data-yes')) { mask.remove(); onOk(); }
    });
  }

  /** 小提示弹窗 */
  function uwNotice(title, text) {
    var mask = document.createElement('div');
    mask.className = 'uw-mask';
    mask.innerHTML = '<div class="uw-modal uw-notice">'
      + '<div class="uw-notice-ico">!</div>'
      + '<h4>' + esc(title) + '</h4>'
      + '<p>' + esc(text) + '</p>'
      + '<button type="button" class="uw-cbtn uw-cbtn-ok" data-ok>知道了</button>'
      + '</div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.hasAttribute('data-ok')) mask.remove();
    });
  }
  /** 修改收货信息 */
  function openAddrEdit(order, onDone) {
    var mask = document.createElement('div');
    mask.className = 'uw-mask';
    mask.innerHTML = '<div class="uw-modal uw-addredit">'
      + '<div class="uw-head"><h3>修改收货信息</h3><button class="uw-close" type="button" data-close>×</button></div>'
      + '<div class="uw-form">'
      + '<label>联系人</label><input id="aeName" maxlength="50" value="' + esc(order.contact_name || '') + '">'
      + '<label>手机号</label><input id="aePhone" maxlength="30" value="' + esc(order.phone || '') + '">'
      + '<label>详细地址</label><textarea id="aeAddr" rows="3" maxlength="255" placeholder="省 / 市 / 区 / 街道门牌">' + esc(order.address || '') + '</textarea>'
      + '</div>'
      + '<div class="uw-foot"><button type="button" class="uw-cbtn" data-close>取消</button>'
      + '<button type="button" class="uw-cbtn uw-cbtn-ok" id="aeSave">保存</button></div>'
      + '</div>';
    document.body.appendChild(mask);

    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.hasAttribute('data-close')) close();
    });

    mask.querySelector('#aeSave').addEventListener('click', function () {
      var name = mask.querySelector('#aeName').value.trim();
      var phone = mask.querySelector('#aePhone').value.trim();
      var addr = mask.querySelector('#aeAddr').value.trim();
      if (!name) return toast('请填写联系人');
      if (!/^1\d{10}$/.test(phone)) return toast('请填写 11 位手机号');
      if (addr.length < 5) return toast('请填写详细地址');

      var btn = mask.querySelector('#aeSave');
      btn.disabled = true;
      api('PUT', '/user/orders/' + order.id + '/address', { contactName: name, phone: phone, address: addr })
        .then(function () { close(); toast('收货信息已更新'); onDone && onDone(); })
        .catch(function (e) { btn.disabled = false; toast(e.message); });
    });
  }

  function openOrdersModal() {
    var mask = document.createElement('div');
    mask.className = 'uw-mask';
    mask.innerHTML = '<div class="uw-modal uw-orders">'
      + '<div class="uw-head"><h3>我的订单</h3><button class="uw-close" type="button" data-close>×</button></div>'
      + '<div id="ordBox"><div class="uw-order-empty">加载中…</div></div>'
      + '</div>';
    document.body.appendChild(mask);

    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.hasAttribute('data-close')) close();
    });
    document.addEventListener('keydown', function esc2(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc2); }
    });

    var box = mask.querySelector('#ordBox');
    var cache = {};

    function load() {
      box.innerHTML = '<div class="uw-order-empty">加载中…</div>';
      api('GET', '/user/orders?pageSize=30').then(function (d) {
        var list = (d && d.list) || [];
        cache = {};
        list.forEach(function (o) { cache[o.id] = o; });

        if (!list.length) {
          box.innerHTML = '<div class="uw-order-empty">还没有订单<br><a href="products.html" style="color:#2f7f39;">去产品页看看 →</a></div>';
          return;
        }
        box.innerHTML = '<ul class="uw-order-list">' + list.map(card).join('') + '</ul>';
        bind();
      }).catch(function (e) {
        box.innerHTML = '<div class="uw-order-empty">' + esc(e.message || '加载失败') + '</div>';
      });
    }

    function card(o) {
      var items = (o.items || []).map(function (i) {
        return esc(i.title) + ' × ' + i.qty_kg + ' kg';
      }).join('；');
      var pid = o.items && o.items[0] ? o.items[0].product_id : null;

      return '<li class="uw-order" data-oid="' + o.id + '">'
        + '<div class="uw-order-head">'
        +   '<span class="uw-order-no">' + esc(o.order_no) + '</span>'
        +   '<span class="uw-order-status st-' + o.status + '">' + (ORDER_STATUS[o.status] || '—') + '</span>'
        +   '<span class="uw-order-time">' + esc(String(o.created_at || '').slice(0, 16)) + '</span>'
        + '</div>'
        + '<div class="uw-order-items">' + (items || '—') + '</div>'
        + '<div class="uw-order-foot">'
        +   '<span>' + (o.region === 'intl' ? '海外' : '国内') + ' · ' + esc(o.phone || '') + '</span>'
        +   '<span class="uw-order-amount">' + money(o.amount) + '</span>'
        + '</div>'
        + (o.admin_note ? '<div class="uw-order-note"><b>商家备注：</b>' + esc(o.admin_note) + '</div>' : '')
        + '<div class="uw-order-tools">'
        +   '<button type="button" class="uw-tbtn" data-detail="' + o.id + '">查看详情</button>'
        +   (o.status <= 1 ? '<button type="button" class="uw-tbtn" data-addr="' + o.id + '">修改地址</button>' : '')
        +   '<button type="button" class="uw-tbtn uw-tbtn-danger" data-cancel="' + o.id + '" data-st="' + o.status + '">取消订单</button>'
        +   '<button type="button" class="uw-tbtn" data-copy="' + esc(o.order_no) + '">复制单号</button>'
        +   (pid ? '<a class="uw-tbtn" href="products.html?open=' + pid + '&pmtab=order">再次订购</a>' : '')
        + '</div>'
        + '<div class="uw-order-detail" hidden></div>'
        + '</li>';
    }

    function detailHtml(d) {
      var items = (d.items || []).map(function (i) {
        return '<tr><td>' + esc(i.title) + '</td><td>' + i.qty_kg + ' kg</td><td>' + money(i.subtotal) + '</td></tr>';
      }).join('');

      var logs = (d.logs || []).map(function (l) {
        return '<li><span class="uw-log-time">' + esc(String(l.created_at || '').slice(0, 16)) + '</span>'
          + '<span class="uw-log-dot"></span>'
          + '<span class="uw-log-text">' + (ORDER_STATUS[l.to_status] || '') + (l.remark ? '（' + esc(l.remark) + '）' : '') + '</span></li>';
      }).join('');

      return '<div class="uw-d-block">'
        +   '<div class="uw-d-title">商品明细</div>'
        +   '<table class="uw-d-table"><thead><tr><th>商品</th><th>数量</th><th>小计</th></tr></thead><tbody>' + items + '</tbody></table>'
        + '</div>'
        + '<div class="uw-d-block">'
        +   '<div class="uw-d-title">收货信息</div>'
        +   '<div class="uw-d-line"><span>' + esc(d.contact_name || '') + '</span><span>' + esc(d.phone || '') + '</span></div>'
        +   '<div class="uw-d-addr">' + esc(d.address || '未填写地址') + '</div>'
        + '</div>'
        + (d.remark ? '<div class="uw-d-block"><div class="uw-d-title">我的备注</div><div class="uw-d-text">' + esc(d.remark) + '</div></div>' : '')
        + '<div class="uw-d-block">'
        +   '<div class="uw-d-title">状态记录</div>'
        +   '<ul class="uw-d-logs">' + (logs || '<li><span class="uw-log-text">—</span></li>') + '</ul>'
        + '</div>';
    }

    function bind() {
      box.querySelectorAll('[data-detail]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var li = btn.closest('.uw-order');
          var pane = li.querySelector('.uw-order-detail');
          var id = btn.dataset.detail;

          if (!pane.hidden) {
            pane.hidden = true;
            btn.textContent = '查看详情';
            return;
          }

          btn.textContent = '收起详情';
          pane.hidden = false;

          if (pane.dataset.loaded) return;
          pane.innerHTML = '<div class="uw-order-empty" style="padding:18px 0;">加载中…</div>';
          api('GET', '/user/orders/' + id).then(function (d) {
            pane.innerHTML = detailHtml(d);
            pane.dataset.loaded = '1';
          }).catch(function (e) {
            pane.innerHTML = '<div class="uw-order-empty" style="padding:18px 0;">' + esc(e.message) + '</div>';
          });
        });
      });

      box.querySelectorAll('[data-addr]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.dataset.addr;
          api('GET', '/user/orders/' + id).then(function (d) {
            openAddrEdit(d, load);
          }).catch(function (e) { toast(e.message); });
        });
      });

      box.querySelectorAll('[data-cancel]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          // 已发货及之后不能取消
          if (Number(btn.dataset.st) >= 2) {
            uwNotice('订单已发货，无法取消', '货物已发出，如需修改或退货请联系客服 ' + sitePhone() + '。');
            return;
          }
          var id = btn.dataset.cancel;
          uwConfirm('确定取消这笔订单吗？取消后需要重新下单。', function () {
            api('POST', '/user/orders/' + id + '/cancel').then(function () {
              toast('订单已取消');
              load();
            }).catch(function (e) { toast(e.message); });
          });
        });
      });

      box.querySelectorAll('[data-copy]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          copyText(btn.dataset.copy).then(function () { toast('订单号已复制'); });
        });
      });
    }

    load();
  }

  function renderGuest() {
    slot.innerHTML = '<a class="user-login-btn" href="login.html">' + esc(tr('登录 / 注册')) + '</a>';
  }

  /* 简单文字行：手机 / 邮箱 */
  function infoRow(name, value, bound) {
    return '<li>'
      + '<span class="bind-name">' + name + '</span>'
      + '<span class="bind-val' + (bound ? ' is-on' : '') + '">' + (bound ? esc(value) : '未绑定') + '</span>'
      + (bound ? '<span class="bind-ok">已绑定</span>' : '')
      + '</li>';
  }

  /* 可绑定的社交账号行 */
  /* 第三方唯一 ID 太长，展示时脱敏；能拿到邮箱就优先显示邮箱 */
  function maskId(v) {
    var s = String(v || '');
    if (s.length <= 8) return s;
    return s.slice(0, 4) + '****' + s.slice(-4);
  }

  function socialDisplay(type, id, email) {
    if (!id) return '';
    var e = String(email || '');
    if (e && ((type === 'google' && /@(gmail|googlemail)\./i.test(e)) || (type === 'facebook' && /@(facebook)\./i.test(e)))) {
      return e;
    }
    return maskId(id);
  }

  function socialRow(type, name, raw, display) {
    var bound = !!raw;
    var text = bound ? (display || maskId(raw)) : '';
    return '<li>'
      + '<span class="bind-name">' + name + '</span>'
      + '<span class="bind-val' + (bound ? ' is-on' : '') + '">' + (bound ? esc(text) : '') + '</span>'
      + '<button class="bind-action" type="button" data-bind="' + type + '" data-value="' + esc(raw || '') + '">'
      + (bound ? '解绑' : '绑定') + '</button>'
      + '</li>';
  }

  var ICONS = {
    orders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 7.6 12 3l9 4.6v8.8L12 21l-9-4.6z"/><path d="M3 7.6 12 12.2l9-4.6M12 12.2V21"/></svg>',
    addr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 21s6.8-5.6 6.8-11A6.8 6.8 0 0 0 5.2 10c0 5.4 6.8 11 6.8 11z"/><circle cx="12" cy="9.8" r="2.5"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="5" y="10.4" width="14" height="10" rx="2.6"/><path d="M8.6 10.4V7.9a3.4 3.4 0 0 1 6.8 0v2.5"/></svg>',
    power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 4.2v7.6"/><path d="M6.5 7.3a7.4 7.4 0 1 0 11 0"/></svg>'
  };

  function renderUser(me) {
    var initial = (me.nickname || me.username || '?').slice(0, 1).toUpperCase();
    var block = window.YC.orderBlock();

    slot.innerHTML = ''
      + '<button class="user-chip" id="userChip" type="button" aria-haspopup="true" aria-expanded="false">'
      +   '<span class="user-avatar">' + esc(initial) + '</span>'
      +   '<span class="user-name">' + esc(me.nickname || me.username) + '</span>'
      +   (me.isAdmin ? '<span class="user-admin-tag">管理员</span>' : '')
      +   (block ? '<span class="user-ban-tag">限单</span>' : '')
      +   '<svg class="user-caret" viewBox="0 0 12 12" width="10" height="10"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      + '</button>'
      + '<div class="user-panel" id="userPanel" role="dialog" aria-label="账户信息">'
      +   '<button class="up-close" type="button" aria-label="关闭">×</button>'
      +   '<div class="up-head">'
      +     '<span class="user-avatar user-avatar-lg">' + esc(initial) + '</span>'
      +     '<div class="up-id">'
      +       '<strong>' + esc(me.nickname || me.username) + '</strong>'
      +       '<span>@' + esc(me.username) + '</span>'
      +     '</div>'
      +     '<div class="up-badges">'
      +       (me.isAdmin ? '<span class="up-badge">' + esc(me.admin_level_name || '管理员') + '</span>' : '')
      +       (block ? '<span class="up-badge ban">限单中</span>' : '')
      +     '</div>'
      +   '</div>'
      +   '<div class="up-body">'
      +     (block ? '<div class="user-ban-note">' + esc(banText(block)) + '</div>' : '')
      +     '<div class="up-section">'
      +       '<div class="up-title">账号信息</div>'
      +       '<ul class="bind-list">'
      +         infoRow('手机号', maskPhone(me.phone), !!me.phone)
      +         infoRow('邮箱', me.email, !!me.email)
      +         socialRow('wechat', '微信', me.wechat, me.wechat ? '已绑定' : '')
      +         socialRow('google', 'Google', me.google_id, socialDisplay('google', me.google_id, me.email))
      +         socialRow('facebook', 'Facebook', me.facebook_id, socialDisplay('facebook', me.facebook_id, me.email))
      +       '</ul>'
      +     '<div class="up-note">手机号、邮箱、微信、Google、Facebook 各自只能绑定一个账号，已绑定过的无法重复使用。</div>'
      +     '</div>'
      +     (me.isAdmin
          ? '<div class="up-admin">'
          +   '<span>后台权限 · ' + esc(me.admin_level_name || '管理员') + '</span>'
          +   '<a href="admin.html">进入后台 →</a>'
          + '</div>'
          : '')
      +   '</div>'
      +   '<div class="up-actions">'
      +     '<button class="up-act" type="button" id="userOrders">' + ICONS.orders + '<span>我的订单</span></button>'
      +     '<button class="up-act" type="button" id="userAddr">' + ICONS.addr + '<span>地址管理</span></button>'
      +     '<a class="up-act" href="login.html?view=forgot">' + ICONS.lock + '<span>修改密码</span></a>'
      +     '<button class="up-act up-act-danger" type="button" id="userLogout">' + ICONS.power + '<span>退出登录</span></button>'
      +   '</div>'
      + '</div>';

    var chip = document.getElementById('userChip');
    var widget = slot;

    // 面板挪到 body 下，否则会被头部的层叠上下文困住（遮罩会盖住它）
    var panel = slot.querySelector('#userPanel');
    var oldPanel = document.querySelector('body > #userPanel');
    if (oldPanel) oldPanel.remove();
    if (panel) document.body.appendChild(panel);

    // 遮罩：独立元素，点一下也能关面板
    var oldBackdrop = document.querySelector('.user-backdrop');
    if (oldBackdrop) oldBackdrop.remove();
    var backdrop = document.createElement('div');
    backdrop.className = 'user-backdrop';
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', function () { close(); });

    function close() {
      if (panel) panel.classList.remove('is-open');
      backdrop.classList.remove('is-show');
      if (chip) chip.setAttribute('aria-expanded', 'false');
    }

    function toggleOpen() {
      var open = panel ? panel.classList.toggle('is-open') : false;
      backdrop.classList.toggle('is-show', open);
      if (chip) chip.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    chip.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleOpen();
    });

    var upClose = panel && panel.querySelector('.up-close');
    if (upClose) upClose.addEventListener('click', function () { close(); });
    document.addEventListener('click', function (e) {
      if (slot.contains(e.target)) return;
      if (panel && panel.contains(e.target)) return;
      close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

    document.getElementById('userLogout').addEventListener('click', function () {
      api('POST', '/auth/logout').catch(function () {}).then(function () {
        toast('已退出登录');
        setTimeout(function () { location.reload(); }, 500);
      });
    });

    var addrBtn = document.getElementById('userAddr');
    if (addrBtn) {
      addrBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openAddressModal();
      });
    }

    var ordersBtn = document.getElementById('userOrders');
    if (ordersBtn) {
      ordersBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openOrdersModal();
      });
    }

    document.addEventListener('yacai:lang', function () {
      var note = (panel || slot).querySelector('.user-ban-note');
      if (note) note.textContent = banText(block);
    });

    /* 社交账号绑定 / 解绑 */
    function rerender(me) {
      window.YC.me = me;
      renderUser(me);
      var p2 = document.querySelector('body > #userPanel');
      if (p2) { p2.classList.add('is-open'); var b2 = document.querySelector('.user-backdrop'); if (b2) b2.classList.add('is-show'); }
    }

    (panel || slot).querySelectorAll('[data-bind]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var type = btn.dataset.bind;
        var bound = btn.dataset.value;

        if (bound) {
          api('DELETE', '/user/bindings/' + type)
            .then(function () { return api('GET', '/auth/me'); })
            .then(function (me) { rerender(me); toast('已解绑 ' + BIND_LABEL[type]); })
            .catch(function (err) { toast(err.message); });
        } else {
          openBindModal(type, rerender);
        }
      });
    });
  }

  /* ---------- 站点信息填充 ----------
     页面上带 data-site="key" 的元素，自动用后台「站点设置」里的值覆盖
     这样改电话/地址/邮箱只需要改后台，不用动 8 个 HTML 文件 */
  var siteInfo = {};

  function fillSiteInfo() {
    fetch('/api/public/site', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok || !j.data || !j.data.settings) return;
        siteInfo = j.data.settings;
        window.YC.siteInfo = siteInfo;

        document.querySelectorAll('[data-site]').forEach(function (el) {
          var v = siteInfo[el.dataset.site];
          if (v !== undefined && v !== null && String(v).trim() !== '') {
            el.textContent = v;
          }
        });
      })
      .catch(function () { /* 拿不到就保留 HTML 里的默认值 */ });
  }

  /* 页面上"联系客服"之类的文案用：拿当前电话，拿不到用默认值 */
  function sitePhone() {
    var p = siteInfo.site_phone || '021-59214896';
    return String(p).split(/[\/、,，]/)[0].trim();
  }

  fillSiteInfo();
  /* 先渲染游客态，再异步拉取会话 */
  renderGuest();

  api('GET', '/auth/me').then(function (me) {
    window.YC.me = me;
    renderUser(me);
    // 预览用：?panel=1 自动展开用户面板
    if (new URLSearchParams(location.search).get('panel') === '1') {
      var _p = document.querySelector('body > #userPanel');
      if (_p) _p.classList.add('is-open');
      var _bd = document.querySelector('.user-backdrop');
      if (_bd) _bd.classList.add('is-show');
    }
    // 预览用：?addr=1 直接打开地址管理
    if (new URLSearchParams(location.search).get('addr') === '1') openAddressModal();
  }).catch(function () {
    window.YC.me = null;
    renderGuest();
  });

  /* 从浏览器往返缓存（bfcache）恢复时，页面不会重新执行脚本，
     这里主动重新拉一次会话，避免"注册完回到首页还是游客态" */
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    api('GET', '/auth/me').then(function (me) {
      window.YC.me = me;
      renderUser(me);
    }).catch(function () {
      window.YC.me = null;
      renderGuest();
    });
  });

  /* 页面上的动态内容（商品、新闻、联系通道等）由脚本渲染，
     i18n 首次执行时还不存在；监听 DOM 变化，渲染完再补一次翻译 */
  (function () {
    if (!window.MutationObserver || !window.YC_I18N || !document.body) return;
    var timer = null;
    var mo = new MutationObserver(function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        try { window.YC_I18N.apply(); } catch (e) { /* 忽略 */ }
      }, 80);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  })();
})();
