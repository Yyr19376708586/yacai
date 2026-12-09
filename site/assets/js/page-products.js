/* 产品列表页：从 API 渲染 */
(function () {
  'use strict';

  var grid = document.getElementById('productGrid');
  var filters = document.getElementById('productFilters');
  if (!grid) return;

  var all = [];
  var current = '';

  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function card(p) {
    var cover = p.cover ? '<img src="/' + esc(p.cover) + '" alt="' + esc(p.title) + '">' : '';
    return '<a class="card" href="javascript:void(0)" data-id="' + p.id + '">'
      + '<div class="card-cover">' + cover + '</div>'
      + '<div class="card-body">'
      + '<h3>' + esc(p.title) + '</h3>'
      + '<p>' + esc(p.subtitle || p.category || '') + '</p>'
      + '<div class="card-meta"><span>' + money(p.price) + ' / 吨</span><span>起订 25 kg</span></div>'
      + '</div></a>';
  }

  function paint() {
    var list = current ? all.filter(function (p) { return p.category === current; }) : all;
    grid.innerHTML = list.length
      ? list.map(card).join('')
      : '<div style="grid-column:1/-1;text-align:center;color:#8a9a90;padding:40px 0;">该分类下暂无产品</div>';

    grid.querySelectorAll('[data-id]').forEach(function (a) {
      a.addEventListener('click', function () {
        if (window.PM) window.PM.open(Number(a.dataset.id));
      });
    });
  }

  function paintFilters(cats) {
    if (!filters) return;
    filters.innerHTML = '<a href="javascript:void(0)" class="' + (current ? '' : 'active') + '" data-filter="">全部</a>'
      + cats.map(function (c) {
          return '<a href="javascript:void(0)" class="' + (current === c.name ? 'active' : '') + '" data-filter="' + esc(c.name) + '">' + esc(c.name) + '</a>';
        }).join('');

    filters.querySelectorAll('[data-filter]').forEach(function (a) {
      a.addEventListener('click', function () {
        current = a.dataset.filter;
        filters.querySelectorAll('[data-filter]').forEach(function (x) { x.classList.toggle('active', x === a); });
        paint();
      });
    });
  }

  Promise.all([
    fetch('/api/public/categories?type=product').then(function (r) { return r.json(); }),
    fetch('/api/public/products?pageSize=100').then(function (r) { return r.json(); })
  ]).then(function (res) {
    var cats = res[0].ok ? res[0].data : [];
    var data = res[1].ok ? res[1].data : { list: [] };
    all = data.list || [];
    paintFilters(cats);
    paint();

    // ?open=id 打开指定商品；?pmtab=order 直接切到「订购信息」页签
    var params = new URLSearchParams(location.search);
    var openId = parseInt(params.get('open'), 10);
    if (openId > 0 && window.PM) {
      window.PM.open(openId);

      if (params.get('pmtab') === 'order') {
        // 等弹窗把商品填进来再切页签，避免点空
        var tries = 0;
        var timer = setInterval(function () {
          var tab = document.querySelector('.pm-tab[data-pm-tab="order"]');
          var title = document.getElementById('pmTitle');
          if (tab && title && title.textContent.trim()) {
            clearInterval(timer);
            tab.click();
          } else if (++tries > 50) {
            clearInterval(timer);
          }
        }, 100);
      }

      // 调试用：?autobuy=1 自动点一次「立即订购」
      if (params.get('autobuy') === '1') {
        setTimeout(function () {
          var btn = document.getElementById('pmBuyBtn');
          if (btn) btn.click();
        }, 1200);
      }
    }
  }).catch(function () {
    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#8a9a90;padding:40px 0;">加载失败，请刷新重试</div>';
  });
})();
