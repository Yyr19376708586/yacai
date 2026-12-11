const base = 'http://127.0.0.1:3000';
(async () => {
  // 登录管理员
  let r = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account: '1710484398@qq.com', password: 'Yyr060111' })
  });
  const login = await r.json();
  console.log('登录:', login.ok ? 'OK' : JSON.stringify(login));
  const cookie = r.headers.getSetCookie ? r.headers.getSetCookie().join('; ') : '';

  // 取第一个商品
  r = await fetch(base + '/api/admin/products?pageSize=3', { headers: { cookie } });
  const list = await r.json();
  const p = list.data.list[0];
  console.log('商品:', p.id, p.title, '现有视频:', (p.videos || []).length);

  // 给它加两条测试视频
  r = await fetch(base + '/api/admin/products/' + p.id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({
      videos: [
        { title: '母粒生产线实拍', url: 'https://www.tiktok.com/@yacai/video/7123456789012345678' },
        { title: '产品注塑测试', url: 'https://www.douyin.com/video/7300000000000000000' }
      ]
    })
  });
  console.log('保存视频:', (await r.json()).ok);

  // 公共接口验证
  r = await fetch(base + '/api/public/videos');
  const pub = await r.json();
  console.log('公共视频数:', pub.data.length);
  pub.data.forEach(v => console.log('  -', v.title, '|', v.url, '| 商品:', v.product_title));

  r = await fetch(base + '/api/public/products/' + p.id);
  const detail = await r.json();
  console.log('商品详情视频数:', (detail.data.videos || []).length);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });