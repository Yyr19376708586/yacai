/* 新闻列表页：从 API 渲染 */
(function () {
  'use strict';

  var listEl = document.getElementById('newsList');
  var filters = document.getElementById('newsFilters');
  var pager = document.getElementById('newsPager');
  var hot = document.getElementById('newsHot');
  if (!listEl) return;

  var state = { page: 1, category: '', pageSize: 5 };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dateStr(v) { return String(v || '').slice(0, 10); }

  function article(n) {
    return '<li><a class="article" href="news-detail.html?id=' + n.id + '">'
      + '<div class="article-cover' + (n.cover ? '' : ' is-empty') + '">'
      + (n.cover ? '<img src="/' + esc(n.cover) + '" alt="">' : '<span>' + esc(n.category || '资讯') + '</span>')
      + '</div>'
      + '<div class="article-body">'
      + (n.category ? '<span class="article-cat">' + esc(n.category) + '</span>' : '')
      + '<h3>' + esc(n.title) + '</h3>'
      + '<p>' + esc(n.summary || '') + '</p>'
      + '<time>' + (n.published_at ? esc(dateStr(n.published_at)) : '资料收录') + '</time>'
      + '</div></a></li>';
  }

  function renderPager(data) {
    if (!pager) return;
    if (data.pages <= 1) { pager.innerHTML = ''; return; }
    var html = '';
    for (var i = 1; i <= data.pages; i++) {
      html += '<a href="javascript:void(0)" data-page="' + i + '"' + (i === data.page ? ' class="current"' : '') + '>' + i + '</a>';
    }
    if (data.page < data.pages) {
      html += '<a href="javascript:void(0)" data-page="' + (data.page + 1) + '">下一页</a>';
    }
    pager.innerHTML = html;
    pager.querySelectorAll('[data-page]').forEach(function (a) {
      a.addEventListener('click', function () {
        state.page = Number(a.dataset.page);
        load();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  function load() {
    var qs = '?page=' + state.page + '&pageSize=' + state.pageSize
      + (state.category ? '&category=' + encodeURIComponent(state.category) : '');
    fetch('/api/public/news' + qs, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) throw new Error(j.error);
        var data = j.data;
        listEl.innerHTML = data.list.length
          ? data.list.map(article).join('')
          : '<li style="text-align:center;color:#8a9a90;padding:40px 0;">该分类下暂无文章</li>';
        renderPager(data);
      })
      .catch(function () {
        listEl.innerHTML = '<li style="text-align:center;color:#8a9a90;padding:40px 0;">加载失败，请刷新重试</li>';
      });
  }

  /* 热门文章（按浏览量取前 5） */
  fetch('/api/public/news?pageSize=50', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.ok || !hot) return;
      var top = j.data.list.slice().sort(function (a, b) { return b.views - a.views; }).slice(0, 5);
      hot.innerHTML = top.map(function (n) {
        return '<li><a href="news-detail.html?id=' + n.id + '">' + esc(n.title) + '</a></li>';
      }).join('');
    })
    .catch(function () {});

  /* 分类筛选 */
  if (filters) {
    fetch('/api/public/categories?type=news', { credentials: 'same-origin' })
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
            state.category = a.dataset.filter;
            state.page = 1;
            load();
          });
        });
      })
      .catch(function () {});
  }

  load();
})();
