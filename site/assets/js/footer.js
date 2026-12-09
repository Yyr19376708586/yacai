/* 页脚：由站点设置驱动，所有页面共用
   显示哪些模块由后台「页脚管理」的开关决定（footer_show_*） */
(function () {
  'use strict';

  var root = document.getElementById('siteFooter');
  if (!root) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var NAV = [
    ['网站首页', 'index.html'],
    ['关于我们', 'about.html'],
    ['产品展示', 'products.html'],
    ['工程案例', 'cases.html'],
    ['新闻资讯', 'news.html'],
    ['在线预约', 'appointment.html']
  ];

  function digits(v) { return String(v || '').replace(/[^\d+]/g, ''); }

  function render(s, cats) {
    var name = s.site_name || '上海上雅塑料高分子材料有限公司';
    var copyright = s.footer_copyright || name;
    var year = new Date().getFullYear();
    var badges = String(s.footer_badges || '').split('|').filter(Boolean);

    // 开关：没配置或值为 '0' 都视为关闭
    function on(key) { return String(s[key] === undefined ? '0' : s[key]) !== '0'; }

    var productLinks = (cats && cats.length ? cats.slice(0, 6) : []).map(function (c) {
      return '<a href="products.html">' + esc(c.name) + '</a>';
    }).join('');

    var contact = '';
    if (s.site_address) contact += '<p>地址：' + esc(s.site_address) + '</p>';
    if (s.site_phone) {
      contact += '<p>电话：<a href="tel:' + esc(digits(s.site_phone)) + '">' + esc(s.site_phone) + '</a></p>';
    }
    if (s.footer_fax) contact += '<p>传真：' + esc(s.footer_fax) + '</p>';
    if (s.site_email) {
      contact += '<p>邮箱：<a href="mailto:' + esc(s.site_email) + '">' + esc(s.site_email) + '</a></p>';
    }
    if (s.footer_hours) contact += '<p>时间：' + esc(s.footer_hours) + '</p>';

    var qr = s.footer_qr
      ? '<div class="footer-qr"><img src="/' + esc(s.footer_qr) + '" alt="微信公众号二维码">'
        + '<span>扫码关注公众号</span></div>'
      : '';

    var icp = s.site_icp
      ? '<a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">' + esc(s.site_icp) + '</a>'
      : '';

    var police = s.footer_police
      ? '<a href="https://beian.mps.gov.cn/" target="_blank" rel="noopener noreferrer">' + esc(s.footer_police) + '</a>'
      : '';

    var cols = '';

    if (on('footer_show_about')) {
      cols += '<div class="footer-col footer-about">'
        + '<h4>' + esc(name) + '</h4>'
        + '<p class="footer-desc">' + esc(s.footer_about || '') + '</p>'
        + (badges.length
            ? '<div class="footer-badges">' + badges.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') + '</div>'
            : '')
        + '</div>';
    }

    if (on('footer_show_nav')) {
      cols += '<div class="footer-col"><h4>快速导航</h4>'
        + NAV.map(function (n) { return '<a href="' + n[1] + '">' + n[0] + '</a>'; }).join('')
        + '</div>';
    }

    if (on('footer_show_products') && productLinks) {
      cols += '<div class="footer-col"><h4>产品中心</h4>' + productLinks + '</div>';
    }

    if (on('footer_show_contact')) {
      cols += '<div class="footer-col footer-contact"><h4>联系我们</h4>' + contact + qr + '</div>';
    }

    var bottom = '';
    if (on('footer_show_bottom')) {
      bottom = '<div class="footer-bottom"><div class="wrap footer-bottom-inner">'
        + '<span>© ' + year + ' ' + esc(copyright) + ' 版权所有</span>'
        + icp + police
        + '</div></div>';
    }

    // 全关时整块隐藏，不留空白
    if (!cols && !bottom) {
      root.innerHTML = '';
      root.style.display = 'none';
      return;
    }

    root.style.display = '';
    root.innerHTML = (cols ? '<div class="wrap footer-inner">' + cols + '</div>' : '') + bottom;
  }

  Promise.all([
    fetch('/api/public/site', { credentials: 'same-origin' }).then(function (r) { return r.json(); }),
    fetch('/api/public/categories?type=product', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
  ]).then(function (res) {
    var settings = res[0].ok ? res[0].data.settings : {};
    var cats = res[1].ok ? res[1].data : [];
    render(settings, cats);
    document.dispatchEvent(new Event('yacai:footer'));
  }).catch(function () {
    render({}, []);
  });
})();
