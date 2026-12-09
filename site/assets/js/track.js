/* 访问统计埋点：仅 http(s) 下上报，本地双击预览不会触发 */
(function () {
  'use strict';

  var proto = location.protocol;
  if (proto !== 'http:' && proto !== 'https:') return;
  if (/^\/admin/.test(location.pathname)) return;

  var KEY = 'yacai_visitor_id';
  var vid = null;
  try { vid = localStorage.getItem(KEY); } catch (e) { vid = null; }

  if (!vid) {
    vid = (window.crypto && window.crypto.randomUUID)
      ? window.crypto.randomUUID()
      : 'v-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    try { localStorage.setItem(KEY, vid); } catch (e) { /* 忽略隐私模式 */ }
  }

  var payload = JSON.stringify({
    visitorId: vid,
    path: location.pathname + location.search,
    referrer: document.referrer || ''
  });

  var url = '/api/public/track';

  function send() {
    if (navigator.sendBeacon) {
      try {
        navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
        return;
      } catch (e) { /* 回退到 fetch */ }
    }
    if (window.fetch) {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(function () {});
    }
  }

  if (document.readyState === 'complete') send();
  else window.addEventListener('load', send, { once: true });
})();
