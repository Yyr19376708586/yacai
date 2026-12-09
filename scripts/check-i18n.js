// 检查页面里还有哪些中文没被字典覆盖
const fs = require('fs');
const path = require('path');

const siteDir = path.join(__dirname, '..', 'site');
global.window = {};
eval(fs.readFileSync(path.join(siteDir, 'assets/js/i18n-dict.js'), 'utf8'));
const DICT = global.window.I18N_DICT;

function decode(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

const missing = new Map();

for (const f of fs.readdirSync(siteDir).filter(f => f.endsWith('.html'))) {
  let html = fs.readFileSync(path.join(siteDir, f), 'utf8');
  html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const re = />([^<>]+)</g;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1];
    const key = raw.trim();
    if (!key || key.length < 2) continue;
    if (!/[\u4e00-\u9fa5]/.test(key)) continue;
    const decoded = decode(key);
    if (DICT[decoded] || DICT[key]) continue;
    if (!missing.has(decoded)) missing.set(decoded, new Set());
    missing.get(decoded).add(f);
  }
  // 属性
  const are = /(placeholder|title|alt|content)="([^"]*)"/g;
  while ((m = are.exec(html))) {
    const key = decode(m[2].trim());
    if (!key || !/[\u4e00-\u9fa5]/.test(key)) continue;
    if (DICT[key]) continue;
    if (!missing.has(key)) missing.set(key, new Set());
    missing.get(key).add(f + ' [attr]');
  }
}

console.log('未覆盖条目：' + missing.size);
for (const [k, files] of missing) {
  console.log(JSON.stringify(k) + '   <- ' + [...files].join(','));
}
