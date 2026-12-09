/* 案例列表页：从 API 渲染 + 弹窗详情 */
(function () {
  'use strict';

  var grid = document.getElementById('caseGrid');
  var filters = document.getElementById('caseFilters');
  if (!grid) return;

  var all = [];
  var current = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function card(c) {
    return '<article class="case" data-id="' + c.id + '" style="cursor:pointer;">'
      + '<div class="case-cover">' + (c.cover ? '<img src="/' + esc(c.cover) + '" alt="' + esc(c.title) + '">' : '') + '</div>'
      + '<div class="case-body">'
      + (c.category ? '<span class="case-tag">' + esc(c.category) + '</span>' : '')
      + '<h3>' + esc(c.title) + '</h3>'
      + '<p>' + esc(c.summary || '') + '</p>'
      + '</div></article>';
  }

  function paint() {
    var list = current ? all.filter(function (c) { return c.category === current; }) : all;
    grid.innerHTML = list.length
      ? list.map(card).join('')
      : '<div style="grid-column:1/-1;text-align:center;color:#8a9a90;padding:40px 0;">该行业下暂无案例</div>';

    grid.querySelectorAll('[data-id]').forEach(function (el) {
      el.addEventListener('click', function () { detail(Number(el.dataset.id)); });
    });
  }

  function detail(id) {
    fetch('/api/public/cases/' + id, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) return;
        var c = j.data;
        var mask = document.createElement('div');
        mask.className = 'pm-tip-mask is-show';
        mask.innerHTML = '<div class="pm-tip" style="width:620px;text-align:left;padding:26px;">'
          + '<button class="pm-tip-close" type="button" data-close>×</button>'
          + '<h3 style="margin:0 0 6px;">' + esc(c.title) + '</h3>'
          + '<div style="color:#8a9a90;font-size:12.5px;margin-bottom:14px;">' + esc(c.client || '') + (c.category ? '　·　' + esc(c.category) : '') + '</div>'
          + (c.cover ? '<img src="/' + esc(c.cover) + '" alt="" style="width:100%;border-radius:12px;margin-bottom:14px;">' : '')
          + '<div style="line-height:1.9;font-size:14px;color:#4a5a50;">' + (c.content || '<p>' + esc(c.summary || '') + '</p>') + '</div>'
          + '</div>';
        document.body.appendChild(mask);
        function close() { mask.remove(); }
        mask.addEventListener('click', function (e) {
          if (e.target === mask || e.target.hasAttribute('data-close')) close();
        });
        document.addEventListener('keydown', function esc2(e) {
          if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc2); }
        });
      })
      .catch(function () {});
  }

  if (filters) {
    fetch('/api/public/categories?type=case', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) return;
        filters.innerHTML = '<a href="javascript:void(0)" class="active" data-filter="">全部</a>'
          + j.data.map(function (c) {
              return '<a href="javascript:void(0)" data-filter="' + esc(c.name) + '">' + esc(c.name) + '</a>';
            }).join('');
        filters.querySelectorAll('[data-filter]').forEach(function (a) {
          a.addEventListener('click', function () {
            filters.querySelectorAll('[data-filter]').forEach(function (x) { x.classList.toggle('active', x === a); });
            current = a.dataset.filter;
            paint();
          });
        });
      })
      .catch(function () {});
  }

  fetch('/api/public/cases?pageSize=100', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.ok) throw new Error(j.error);
      all = j.data.list || [];
      paint();
    })
    .catch(function () {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#8a9a90;padding:40px 0;">加载失败，请刷新重试</div>';
    });
})();
