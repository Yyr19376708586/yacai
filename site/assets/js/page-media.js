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
    if (m) return { kind: 'tiktok', embed: 'https://www.tiktok.com/player/v1/' + m[1] + '?autoplay=1&muted=1&loop=0&music_info=0&description=0&rel=0' };
    if (/douyin\.com\/video\/\d+/i.test(u)) return { kind: 'douyin', embed: '' };
    return { kind: 'other', embed: '' };
  }

  function card(v) {
    var info = videoInfo(v.url);
    var title = (isEn() && v.title_en) ? v.title_en : (v.title || '');
    var label = info.kind === 'tiktok' ? 'TikTok' : (info.kind === 'douyin' ? '抖音' : 'Video');
    var coverSrc = v.cover || v.product_cover || '';
    var cover = coverSrc
      ? '<img class="pm-video-cover" src="/' + esc(coverSrc) + '" alt="">'
      : '';
    var sub = v.product_title ? '<span class="media-video-product">' + esc(v.product_title) + '</span>' : '';
    return '<div class="pm-video media-video" data-vurl="' + esc(v.url) + '" data-vembed="' + esc(info.embed) + '">'
      + '<div class="pm-video-inner">'
      + cover
      + '<span class="pm-video-play" aria-hidden="true">▶</span>'
      + '<span class="pm-video-badge">' + label + '</span>'
      + '</div>'
      + '<div class="pm-video-title">' + (title ? esc(title) : '点击播放') + sub + '</div>'
      + '</div>';
  }

  function bind() {
    grid.querySelectorAll('.pm-video').forEach(function (el) {
      el.addEventListener('click', function () {
        var embed = el.dataset.vembed;
        if (!embed) { window.open(el.dataset.vurl, '_blank', 'noopener'); return; }
        el.innerHTML = '<div class="pm-video-frame"><iframe src="' + embed
          + '" allow="encrypted-media; fullscreen" frameborder="0" allowfullscreen></iframe></div>';
      });
    });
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
