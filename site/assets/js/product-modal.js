/* 产品详情 / 订购弹窗（对接 API） */
(function () {
  'use strict';

  var modal = document.getElementById('pmModal');
  if (!modal) return;

  var el = {
    title: document.getElementById('pmTitle'),
    sub: document.getElementById('pmSub'),
    mainImg: document.getElementById('pmMainImg'),
    thumbs: document.getElementById('pmThumbs'),
    price: document.getElementById('pmPrice'),
    market: document.getElementById('pmMarket'),
    min: document.getElementById('pmMin'),
    tags: document.getElementById('pmTags'),
    desc: document.getElementById('pmDesc'),
    qty: document.getElementById('pmQtyInput'),
    unit: document.getElementById('pmUnit'),
    total: document.getElementById('pmTotal'),
    limit: document.getElementById('pmLimit'),
    intro: document.getElementById('pmIntro'),
    specs: document.getElementById('pmSpecs'),
    orderForm: document.getElementById('pmOrderForm'),
    orderSummary: document.getElementById('pmOrderSummary'),
    region: document.getElementById('pmRegion'),
    panes: modal.querySelectorAll('[data-pm-pane]'),
    tabs: modal.querySelectorAll('[data-pm-tab]')
  };

  var LIMIT = { cn: 500, intl: 100 };
  var current = null;
  var qty = 25;
  var region = 'cn';

  function lang() { return window.YC_I18N ? window.YC_I18N.lang : 'zh'; }
  function isEn() { return lang() === 'en'; }
  function t(zh, en) { return isEn() ? en : zh; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    var v = Math.round(Number(n || 0) * 100) / 100;
    return '¥' + v.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function unitName() { return isEn() ? 't' : '吨'; }
  function maxQty() { return LIMIT[region]; }

  /* ---------- 视频：TikTok 官方嵌入（blockquote + embed.js） ---------- */
  function videoInfo(url) {
    var u = String(url || '');
    var m = u.match(/tiktok\.com\/.*\/(?:video|photo)\/(\d{8,})/i);
    if (m) return { kind: 'tiktok', id: m[1] };
    if (/douyin\.com\/video\/\d+/i.test(u)) return { kind: 'douyin', id: '' };
    return { kind: 'other', id: '' };
  }

  function ensureTikTokEmbed(cb) {
    if (window.tiktokEmbed && window.tiktokEmbed.lib) { cb(); return; }
    var old = document.getElementById('tiktok-embed-js');
    if (old) {
      if (old.dataset.loaded === '1') { cb(); return; }
      old.addEventListener('load', cb);
      return;
    }
    var s = document.createElement('script');
    s.id = 'tiktok-embed-js';
    s.src = 'https://www.tiktok.com/embed.js';
    s.async = true;
    s.addEventListener('load', function () { s.dataset.loaded = '1'; cb(); });
    s.addEventListener('error', function () { cb(); });
    document.body.appendChild(s);
  }

  function renderTikTokEmbed(container, url, id) {
    container.classList.add('is-playing');
    container.innerHTML = '<blockquote class="tiktok-embed" cite="' + esc(url) + '" data-video-id="' + id + '"'
      + ' style="max-width:325px;min-width:288px;margin:0;">'
      + '<section><a target="_blank" rel="noopener" href="' + esc(url) + '">在 TikTok 观看</a></section>'
      + '</blockquote>';
    ensureTikTokEmbed(function () {
      try {
        if (window.tiktokEmbed && window.tiktokEmbed.lib && window.tiktokEmbed.lib.render) {
          window.tiktokEmbed.lib.render();
        }
      } catch (e) {}
    });
  }

  function videoCard(v) {
    var info = videoInfo(v.url);
    var title = (isEn() && v.title_en) ? v.title_en : (v.title || '');
    var coverSrc = v.cover || v.product_cover || '';
    var cover = coverSrc ? '<img class="pm-video-cover" src="/' + esc(coverSrc) + '" alt="">' : '';
    var label = info.kind === 'tiktok' ? 'TikTok' : (info.kind === 'douyin' ? '抖音' : t('视频', 'Video'));

    // 本站视频文件：直接 HTML5 播放，不依赖 TikTok
    if (v.file) {
      return '<div class="pm-video pm-video-local">'
        + '<video class="pm-video-player" src="/' + esc(v.file) + '" controls playsinline preload="metadata"'
        + (coverSrc ? ' poster="/' + esc(coverSrc) + '"' : '') + '></video>'
        + '<div class="pm-video-title">' + (title ? esc(title) : t('实拍视频', 'Video')) + '</div>'
        + '</div>';
    }

    return '<div class="pm-video" data-vurl="' + esc(v.url) + '" data-vid="' + esc(info.id) + '">'
      + '<div class="pm-video-inner">'
      + cover
      + '<span class="pm-video-play" aria-hidden="true">▶</span>'
      + '<span class="pm-video-badge">' + label + '</span>'
      + '</div>'
      + '<div class="pm-video-title">' + (title ? esc(title) : t('点击播放', 'Tap to play')) + '</div>'
      + '</div>';
  }

  function bindVideoCards(scope) {
    scope.querySelectorAll('.pm-video').forEach(function (card) {
      if (card.classList.contains('pm-video-local')) return;
      card.addEventListener('click', function () {
        var id = card.dataset.vid;
        if (!id) { window.open(card.dataset.vurl, '_blank', 'noopener'); return; }
        renderTikTokEmbed(card, card.dataset.vurl, id);
      });
    });
  }

  function clampQty(v) {
    v = Math.round(v / 25) * 25;
    if (isNaN(v) || v < 25) v = 25;
    if (v > maxQty()) v = maxQty();
    return v;
  }

  /* ---------- 站点配置（限购量 / 订购开关） ---------- */
  var orderOpen = true;   // 后台「一键关闭订购」

  fetch('/api/public/site', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.ok) return;
      var s = j.data.settings || {};
      if (Number(s.order_limit_cn)) LIMIT.cn = Number(s.order_limit_cn);
      if (Number(s.order_limit_intl)) LIMIT.intl = Number(s.order_limit_intl);
      orderOpen = String(s.order_enabled === undefined ? '1' : s.order_enabled) !== '0';
    })
    .catch(function () {});

  /* ---------- 渲染 ---------- */
  function renderQty() {
    el.qty.value = qty;
    el.unit.textContent = 'kg';
    var total = current.price * qty / 1000;
    el.total.textContent = money(total);

    if (el.limit) {
      var base = isEn()
        ? (region === 'cn' ? 'Domestic limit: 500 kg per order' : 'Overseas limit: 100 kg per order')
        : (region === 'cn' ? '国内单次限购 500 kg' : '海外单次限购 100 kg');
      base = base.replace(/\d+/, String(maxQty()));
      el.limit.innerHTML = base + (isEn()
        ? '. For bulk orders, please <a class="pm-limit-link" href="appointment.html">contact sales</a>'
        : '，大规模采购请联系<a class="pm-limit-link" href="appointment.html">销售</a>');
    }

    if (el.orderSummary) {
      el.orderSummary.innerHTML =
        (isEn() ? 'Item: ' : '商品：') + '<b>' + esc(current.title) + '</b>　'
        + (isEn() ? 'Unit price: ' : '单价：') + money(current.price) + ' / ' + unitName() + '　'
        + (isEn() ? 'Quantity: ' : '数量：') + '<b>' + qty + ' kg</b>　'
        + (isEn() ? 'Total: ' : '合计：') + '<b>' + money(total) + '</b>';
    }

    if (el.region) {
      el.region.querySelectorAll('.pm-region-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.region === region);
      });
    }
  }

  function switchTab(name) {
    el.tabs.forEach(function (tb) { tb.classList.toggle('is-active', tb.dataset.pmTab === name); });
    el.panes.forEach(function (p) { p.classList.toggle('is-active', p.dataset.pmPane === name); });
  }

  function fill(p) {
    // 商品单独设置了限购就用商品的，否则用站点默认
    if (Number(p.limit_cn)) LIMIT.cn = Number(p.limit_cn);
    if (Number(p.limit_intl)) LIMIT.intl = Number(p.limit_intl);
    current = p;
    qty = 25;

    el.title.textContent = p.title;
    el.sub.textContent = p.subtitle || p.category || '';
    el.price.innerHTML = money(p.price) + '<small>/ ' + unitName() + '</small>';
    if (el.market) {
      var marketWrap = el.market.parentNode;
      if (marketWrap) marketWrap.style.display = 'none';
    }
    el.min.textContent = '25 kg';
    el.desc.textContent = p.summary || '';

    el.tags.innerHTML = (p.category ? '<span class="pm-tag">' + esc(p.category) + '</span>' : '');

    var images = (p.images && p.images.length) ? p.images : (p.cover ? [p.cover] : []);
    el.mainImg.src = images[0] ? '/' + images[0] : '';
    el.mainImg.alt = p.title;
    el.thumbs.innerHTML = images.map(function (src, i) {
      return '<button type="button" class="pm-thumb' + (i === 0 ? ' is-active' : '') + '" data-src="' + esc(src) + '"><img src="/' + esc(src) + '" alt=""></button>';
    }).join('');
    el.thumbs.querySelectorAll('.pm-thumb').forEach(function (b) {
      b.addEventListener('click', function () {
        el.mainImg.src = '/' + b.dataset.src;
        el.thumbs.querySelectorAll('.pm-thumb').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      });
    });

    el.intro.innerHTML = p.detail || '<p>' + esc(p.summary || '') + '</p>';

    // 商品视频
    var oldVideos = modal.querySelector('.pm-videos');
    if (oldVideos) oldVideos.remove();
    if (p.videos && p.videos.length) {
      var vWrap = document.createElement('div');
      vWrap.className = 'pm-videos';
      var vList = p.videos.map(function (v) {
        var o = { title: v.title, title_en: v.title_en, url: v.url, cover: v.cover, file: v.file };
        if (!o.cover) o.product_cover = p.cover;
        return o;
      });
      vWrap.innerHTML = '<h4 class="pm-videos-title">' + t('实拍视频', 'Videos') + '</h4>'
        + '<div class="pm-video-grid">' + vList.map(videoCard).join('') + '</div>';
      el.intro.parentNode.insertBefore(vWrap, el.intro.nextSibling);
      bindVideoCards(vWrap);
    }

    var specs = [
      [t('分类', 'Category'), p.category || '—'],
      [t('单价', 'Unit price'), money(p.price) + ' / ' + (isEn() ? 't' : '吨')],
      [t('起订量', 'MOQ'), '25 kg'],
      [t('国内限购', 'Domestic limit'), LIMIT.cn + ' kg'],
      [t('海外限购', 'Overseas limit'), LIMIT.intl + ' kg']
    ];
    el.specs.innerHTML = specs.map(function (row) {
      return '<tr><th>' + row[0] + '</th><td>' + row[1] + '</td></tr>';
    }).join('');

    renderQty();
    switchTab('detail');
    if (el.orderForm) el.orderForm.reset();
  }

  /* ---------- 订购信息自动填充 ---------- */
  function prefillOrderForm() {
    if (!window.YC || !window.YC.getMe || !window.YC.getMe()) return;
    var me = window.YC.getMe();
    var f = el.orderForm;
    if (!f) return;

    // 优先用默认收货地址，没有再用账号资料
    fetch('/api/user/addresses', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var def = null;
        if (j.ok && j.data && j.data.length) {
          def = j.data.filter(function (a) { return a.is_default; })[0] || j.data[0];
        }
        if (def) {
          if (!f.name.value) f.name.value = def.receiver || '';
          if (!f.phone.value) f.phone.value = def.phone || '';
          if (!f.address.value) {
            f.address.value = [def.province, def.city, def.district, def.detail]
              .filter(Boolean).join(' ');
          }
        }
        // 地址没覆盖到的字段，用账号资料补
        if (!f.name.value) f.name.value = me.nickname || '';
        if (!f.phone.value) f.phone.value = me.phone || '';
      })
      .catch(function () {
        if (!f.name.value) f.name.value = me.nickname || '';
        if (!f.phone.value) f.phone.value = me.phone || '';
      });
  }

  function open(productId) {
    fetch('/api/public/products/' + productId, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) return window.YC.toast(j.error || '产品不存在');
        fill(j.data);
        modal.hidden = false;
        document.body.style.overflow = 'hidden';
        var closeBtn = modal.querySelector('.pm-close');
        if (closeBtn) closeBtn.focus();
        applyOrderBlock();
        prefillOrderForm();
      })
      .catch(function () { window.YC.toast('加载失败，请稍后重试'); });
  }

  window.PM = { open: open };

  function close() {
    modal.hidden = true;
    document.body.style.overflow = '';
  }

  modal.querySelectorAll('[data-pm-close]').forEach(function (b) { b.addEventListener('click', close); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) close(); });

  el.tabs.forEach(function (tb) { tb.addEventListener('click', function () { switchTab(tb.dataset.pmTab); }); });

  if (el.region) {
    el.region.addEventListener('click', function (e) {
      var b = e.target.closest('.pm-region-btn');
      if (!b) return;
      region = b.dataset.region;
      qty = clampQty(qty);
      renderQty();
    });
  }

  var minus = document.getElementById('pmQtyMinus');
  var plus = document.getElementById('pmQtyPlus');
  if (minus) minus.addEventListener('click', function () { qty = clampQty(qty - 25); renderQty(); });
  if (plus) plus.addEventListener('click', function () { qty = clampQty(qty + 25); renderQty(); });
  if (el.qty) {
    el.qty.addEventListener('change', function () { qty = clampQty(parseFloat(el.qty.value) || 25); renderQty(); });
    el.qty.addEventListener('blur', function () { qty = clampQty(parseFloat(el.qty.value) || 25); renderQty(); });
  }

  /* ---------- 限单提示 ---------- */
  function applyOrderBlock() {
    var old = modal.querySelector('.pm-ban-note');
    if (old) old.remove();
    var block = window.YC.orderBlock ? window.YC.orderBlock() : null;
    if (!block) return;
    var note = document.createElement('div');
    note.className = 'pm-ban-note';
    note.textContent = isEn()
      ? 'This account is suspended from ordering (' + block.reason + '). Browsing and appointments are unaffected.'
      : '该账号已被限制下单（' + block.reason + '），浏览与预约不受影响。';
    var info = modal.querySelector('.pm-info');
    if (info) info.appendChild(note);
  }

  /* ---------- 订购功能已关闭 ---------- */
  function showClosedTip() {
    var en = isEn();

    // 已经在弹就别重复弹
    if (document.querySelector('.pm-tip-mask.is-closed')) return;

    var mask = document.createElement('div');
    mask.className = 'pm-tip-mask is-closed';

    mask.innerHTML = '<div class="pm-tip pm-tip-closed">'
      + '<button class="pm-tip-close" type="button" data-tip-close aria-label="关闭">×</button>'
      + '<div class="pm-closed-badge">暂 停 接 单</div>'
      + '<h3>' + (en ? 'Ordering is temporarily closed' : '目前订购功能已关闭') + '</h3>'
      + '<p>' + (en
          ? 'You can still browse products. To purchase, please contact our sales team or book an appointment — we will follow up within one business day.'
          : '商品可以正常浏览，如需购买请直接联系客服，或在线预约，我们会尽快与您联系。')
      + '</p>'
      + '<div class="pm-closed-actions">'
      + '<a class="btn btn-primary" href="appointment.html">' + (en ? 'Book Now' : '在线预约') + '</a>'
      + '<a class="btn btn-ghost-dark" href="contact.html">' + (en ? 'Contact Us' : '联系客服') + '</a>'
      + '</div>'
      + '<button class="pm-closed-dismiss" type="button" data-tip-close>' + (en ? 'Continue browsing' : '继续浏览') + '</button>'
      + '</div>';

    document.body.appendChild(mask);
    requestAnimationFrame(function () { mask.classList.add('is-show'); });

    function closeTip() {
      mask.classList.remove('is-show');
      setTimeout(function () { mask.remove(); }, 240);
    }
    mask.querySelectorAll('[data-tip-close]').forEach(function (b) {
      b.addEventListener('click', closeTip);
    });
    mask.addEventListener('click', function (e) { if (e.target === mask) closeTip(); });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { closeTip(); document.removeEventListener('keydown', esc); }
    });
  }

  function showBlockTip(block) {
    var en = isEn();
    var mask = document.createElement('div');
    mask.className = 'pm-tip-mask';

    var detail = en ? ('Reason: ' + block.reason + '.') : ('原因：' + block.reason + '。');
    var tail = block.type === 'temp'
      ? (en ? 'It will be lifted automatically on ' + block.until + '.' : '预计 ' + block.until + ' 自动解除，期间不影响浏览、预约与联系我们。')
      : (en ? 'If you need to restore ordering, please contact our sales team.' : '如需恢复下单，请联系我们的销售同事，我们会尽快帮你处理。');

    mask.innerHTML = '<div class="pm-tip">'
      + '<button class="pm-tip-close" type="button" data-tip-close>×</button>'
      + '<div class="pm-tip-ico">🙏</div>'
      + '<h3>' + (en ? 'Ordering is paused for this account' : '暂时无法下单') + '</h3>'
      + '<p>' + (en ? 'You can still browse products, read details and book an appointment.' : '你仍然可以正常浏览产品、查看详情和在线预约。') + '</p>'
      + '<div class="pm-tip-reason">' + esc(detail) + '<br>' + esc(tail) + '</div>'
      + '<div class="pm-tip-actions">'
      + '<a class="btn btn-primary" href="appointment.html">' + (en ? 'Contact Sales' : '联系销售') + '</a>'
      + '<button class="btn btn-ghost-dark" type="button" data-tip-close>' + (en ? 'Got it' : '我知道了') + '</button>'
      + '</div></div>';

    document.body.appendChild(mask);
    requestAnimationFrame(function () { mask.classList.add('is-show'); });

    function closeTip() { mask.classList.remove('is-show'); setTimeout(function () { mask.remove(); }, 220); }
    mask.querySelectorAll('[data-tip-close]').forEach(function (b) { b.addEventListener('click', closeTip); });
    mask.addEventListener('click', function (e) { if (e.target === mask) closeTip(); });
  }

  /* ---------- 立即订购（需登录） ---------- */
  function ensureLogin(cb) {
    if (window.YC && window.YC.getMe && window.YC.getMe()) return cb(true);
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.ok && window.YC) window.YC.me = j.data;
        cb(!!j.ok);
      })
      .catch(function () { cb(false); });
  }

  var buyBtn = document.getElementById('pmBuyBtn');
  if (buyBtn) {
    buyBtn.addEventListener('click', function () {
      // 总开关关掉时，连登录都不需要，直接给出提示
      if (!orderOpen) return showClosedTip();

      ensureLogin(function (logged) {
        if (!logged) {
          window.YC.toast(isEn() ? 'Please sign in before ordering' : '请先登录后再订购');
          var here = encodeURIComponent(location.pathname + location.search);
          setTimeout(function () { location.href = 'login.html?next=' + here; }, 900);
          return;
        }
        var block = window.YC.orderBlock ? window.YC.orderBlock() : null;
        if (block) return showBlockTip(block);
        switchTab('order');
        var pane = modal.querySelector('[data-pm-pane="order"]');
        if (pane) pane.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  /* ---------- 提交订单 ---------- */
  if (el.orderForm) {
    el.orderForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = el.orderForm;
      var name = (f.name.value || '').trim();
      var phone = (f.phone.value || '').trim();
      if (!name) return window.YC.toast(isEn() ? 'Please enter your name' : '请填写联系人');
      if (!/^\d{6,15}$/.test(phone)) return window.YC.toast(isEn() ? 'Please enter a valid phone' : '请填写有效的手机号');

      var payload = {
        productId: current.id,
        qtyKg: qty,
        region: region,
        contactName: name,
        phone: phone,
        address: (f.address.value || '').trim(),
        remark: (f.remark.value || '').trim()
      };

      fetch('/api/user/orders', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (r) {
        return r.json().catch(function () { return { ok: false, error: '响应异常' }; })
          .then(function (j) {
            if (r.status === 401) {
              window.YC.toast(isEn() ? 'Please sign in first' : '请先登录后再下单');
              setTimeout(function () { location.href = 'login.html'; }, 900);
              throw new Error('NEED_LOGIN');
            }
            if (!j.ok) {
              var err = new Error(j.error || '下单失败');
              err.code = j.code;
              throw err;
            }
            return j.data;
          });
      }).then(function (data) {
        window.YC.toast((isEn() ? 'Order submitted: ' : '订单已提交：') + data.orderNo);
        el.orderForm.reset();
        close();
      }).catch(function (err) {
        if (err.message === 'NEED_LOGIN') return;
        if (err.code === 'ORDER_DISABLED') { orderOpen = false; showClosedTip(); return; }
        if (err.code === 'ORDER_BLOCKED') {
          var me = window.YC.getMe && window.YC.getMe();
          showBlockTip({
            type: me && me.ban_type ? me.ban_type : 'permanent',
            until: me ? me.ban_until : '',
            reason: (me && me.ban_reason) || err.message.replace(/^.*：/, '')
          });
          return;
        }
        window.YC.toast(err.message);
      });
    });
  }

  /* ---------- 语言切换后重绘 ---------- */
  document.addEventListener('yacai:lang', function () {
    if (current) { fill(current); applyOrderBlock(); }
  });
})();
