/* 中英文切换引擎 */
(function () {
  'use strict';

  var DICT = window.I18N_DICT || {};
  var KEY = 'yacai_lang';
  var lang = 'zh';
  try { lang = localStorage.getItem(KEY) || 'zh'; } catch (e) {}

  // 预览/分享用：?lang=en
  var qLang = new URLSearchParams(location.search).get('lang');
  if (qLang === 'en' || qLang === 'zh') lang = qLang;

  var origText = new WeakMap();
  var origAttr = new WeakMap();
  var origTitle = null;

  var ATTRS = ['placeholder', 'title', 'alt', 'aria-label', 'content'];

  function tr(s) {
    if (lang !== 'en') return s;
    return Object.prototype.hasOwnProperty.call(DICT, s) ? DICT[s] : s;
  }

  function translateTextNode(node) {
    var raw = node.nodeValue;
    if (!raw) return;
    var key = raw.trim();
    if (!key) return;
    // 单字（如「与」）只有在字典里明确存在时才翻译
    if (key.length < 2 && !Object.prototype.hasOwnProperty.call(DICT, key)) return;

    if (lang === 'en') {
      // 只翻译字典里的中文原文，已经是英文的节点不动
      if (!Object.prototype.hasOwnProperty.call(DICT, key)) return;
      if (!origText.has(node)) origText.set(node, raw);
      var lead = raw.match(/^\s*/)[0];
      var tail = raw.match(/\s*$/)[0];
      node.nodeValue = lead + DICT[key] + tail;
    } else {
      // 切回中文：不看当前内容，只要存过原文就还原
      if (!origText.has(node)) return;
      node.nodeValue = origText.get(node);
    }
  }

  function translateElementAttrs(el) {
    if (!el.getAttribute) return;
    var saved = origAttr.get(el);
    for (var i = 0; i < ATTRS.length; i++) {
      var name = ATTRS[i];
      var val = el.getAttribute(name);
      if (!val) continue;

      if (lang === 'en') {
        if (!Object.prototype.hasOwnProperty.call(DICT, val)) continue;
        if (!saved) { saved = {}; origAttr.set(el, saved); }
        if (!(name in saved)) saved[name] = val;
        el.setAttribute(name, DICT[val]);
      } else if (saved && (name in saved)) {
        el.setAttribute(name, saved[name]);
      }
    }
  }

  function walk(root) {
    if (!root) return;
    // 属性
    if (root.nodeType === 1) translateElementAttrs(root);
    var all = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (var i = 0; i < all.length; i++) {
      var tag = all[i].tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') continue;
      translateElementAttrs(all[i]);
    }

    // 文本节点
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p) return NodeFilter.FILTER_REJECT;
        var t = p.tagName;
        if (t === 'SCRIPT' || t === 'STYLE' || t === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(translateTextNode);
  }

  function applyTitle() {
    if (origTitle === null) origTitle = document.title;
    document.title = lang === 'en' ? tr(origTitle) : origTitle;
  }

  function updateButtons() {
    document.querySelectorAll('.lang-switch').forEach(function (b) {
      b.textContent = lang === 'en' ? '中文' : 'EN';
      b.setAttribute('title', lang === 'en' ? '切换为中文' : 'Switch to English');
      b.setAttribute('aria-label', lang === 'en' ? '切换为中文' : 'Switch to English');
    });
  }

  function apply() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    walk(document.body);
    applyTitle();
    updateButtons();
  }

  function setLang(next) {
    lang = next === 'en' ? 'en' : 'zh';
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply();
    document.dispatchEvent(new CustomEvent('yacai:lang', { detail: lang }));
  }

  function toggle() { setLang(lang === 'en' ? 'zh' : 'en'); }

  /** 在容器里插入语言切换按钮 */
  function mount(container, prepend) {
    if (!container) return null;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-switch';
    btn.addEventListener('click', toggle);
    if (prepend) container.insertBefore(btn, container.firstChild);
    else container.appendChild(btn);
    updateButtons();
    return btn;
  }

  window.YC_I18N = { tr: tr, apply: apply, setLang: setLang, toggle: toggle, mount: mount, get lang() { return lang; } };

  // 首屏自动应用
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { apply(); });
  } else {
    apply();
  }
})();
