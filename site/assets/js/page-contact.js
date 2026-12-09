/* 联系我们：从 API 渲染联系方式 */
(function () {
  'use strict';

  var listEl = document.querySelector('.contact-list');
  if (!listEl) return;

  var EMOJI = {
    phone: '☎', mobile: '📞', email: '✉', wechat: '💬',
    official: '💬', address: '📍', hours: '🕘', fax: '📠', whatsapp: '💬'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function iconHtml(c) {
    // 配了图标文件就用图片，配的是 emoji 就直接显示，都没配按类型兜底
    if (c.icon && c.icon.indexOf('/') >= 0) {
      return '<span class="contact-ico"><img src="/' + esc(c.icon) + '" alt=""></span>';
    }
    return '<span class="contact-ico">' + esc(c.icon || EMOJI[c.type] || '•') + '</span>';
  }

  fetch('/api/public/site', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.ok) throw new Error(j.error);
      var channels = (j.data.channels || []).filter(function (c) { return c.visible !== 0; });
      if (!channels.length) return;

      listEl.innerHTML = channels.map(function (c) {
        return '<li>' + iconHtml(c)
          + '<div><strong>' + esc(c.title) + '</strong><p>' + esc(c.value || c.channel_value) + '</p></div>'
          + '</li>';
      }).join('');

      var wa = channels.filter(function (c) { return c.type === 'whatsapp'; })[0];
      if (wa && window.YC && window.YC.whatsapp) {
        var btn = document.querySelector('.btn-whatsapp');
        if (btn) btn.href = window.YC.whatsapp();
      }
    })
    .catch(function () {});
})();
