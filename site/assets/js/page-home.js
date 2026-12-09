/* 首页：从 API 渲染产品与新闻 */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }

  var grid = document.getElementById('homeProducts');
  if (grid) {
    fetch('/api/public/products?pageSize=3', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok || !j.data.list.length) throw new Error('empty');
        grid.innerHTML = j.data.list.map(function (p) {
          return '<a class="card" href="products.html?open=' + p.id + '">'
            + '<div class="card-cover">' + (p.cover ? '<img src="/' + esc(p.cover) + '" alt="' + esc(p.title) + '">' : '') + '</div>'
            + '<div class="card-body"><h3>' + esc(p.title) + '</h3>'
            + '<p>' + esc(p.subtitle || p.category || '') + '</p>'
            + '<div class="card-meta"><span>' + money(p.price) + ' / 吨</span><span>起订 25 kg</span></div>'
            + '</div></a>';
        }).join('');
      })
      .catch(function () {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#8a9a90;padding:30px 0;">暂无产品</div>';
      });
  }

  var news = document.getElementById('homeNews');
  if (news) {
    fetch('/api/public/news?pageSize=4', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok || !j.data.list.length) throw new Error('empty');
        news.innerHTML = j.data.list.map(function (n) {
          return '<li><a href="news-detail.html?id=' + n.id + '">' + esc(n.title) + '</a>'
            + '<time>' + esc(String(n.published_at || '').slice(0, 10)) + '</time></li>';
        }).join('');
      })
      .catch(function () {
        news.innerHTML = '<li style="color:#8a9a90;">暂无新闻</li>';
      });
  }
})();
