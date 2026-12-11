/* 实拍视频页：从 /api/public/videos 拉取，点击卡片内嵌播放 */
(function () {
  'use strict';

  var grid = document.getElementById('videoGrid');
  if (!grid) return;

  var TIKTOK_HOME = 'https://www.tiktok.com/';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function isEn() {
    return window.YC_I18N && window.YC_I18N.lang === 'en';
  }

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

  function card(v) {
    var info = videoInfo(v.url);
    var title = (isEn() && v.title_en) ? v.title_en : (v.title || '');
    var label = info.kind === 'tiktok' ? 'TikTok' : (info.kind === 'douyin' ? '抖音' : 'Video');
    var coverSrc = v.cover || v.product_cover || '';
    var inner = coverSrc
      ? '<img class="pm-video-cover" src="/' + esc(coverSrc) + '" alt="' + esc(title) + '" loading="lazy">'
      : '<span class="pm-video-fallback"><svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
    var sub = v.product_title ? '<span class="media-video-product">' + esc(v.product_title) + '</span>' : '';
    return '<a class="pm-video media-video" href="' + esc(v.url) + '" target="_blank" rel="noopener"'
      + ' title="' + (title ? esc(title) : '在 TikTok 观看') + '">'
      + '<span class="pm-video-inner">'
      + inner
      + '<span class="pm-video-shade"></span>'
      + '<span class="pm-video-play" aria-hidden="true">'
      +   '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>'
      + '</span>'
      + '<span class="pm-video-badge">' + label + '</span>'
      + '<span class="pm-video-arrow" aria-hidden="true">↗</span>'
      + '</span>'
      + '<span class="pm-video-title">' + (title ? esc(title) : '点击观看') + sub + '</span>'
      + '</a>';
  }

  function bind() {
    // 方案 A：卡片本身就是 <a>，点击直接跳转，无需额外绑定
  }

  function render(list) {
    if (!list || !list.length) {
      grid.innerHTML = '<div class="media-empty">'
        + '还没有视频。到后台「商品管理 → 编辑商品 → 视频」粘贴 TikTok 链接即可。'
        + '</div>';
      return;
    }
    grid.innerHTML = list.map(card).join('');
    bind();
  }

  fetch('/api/public/videos?limit=60', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j || !j.ok) throw new Error('bad');
      render(j.data);
      // 用第一条视频的账号补全关注按钮（TikTok 链接里的 @handle）
      var first = (j.data || [])[0];
      var btn = document.getElementById('mediaFollow');
      if (first && btn) {
        var m = String(first.url).match(/tiktok\.com\/(@[\w.\-]+)/i);
        if (m) btn.href = 'https://www.tiktok.com/' + m[1];
      }
    })
    .catch(function () {
      grid.innerHTML = '<div class="media-empty">视频加载失败，请刷新重试。</div>';
    });
})();
