/* 后台管理（对接 REST API） */
(function () {
  'use strict';

  /* ================= API ================= */
  var API = {
    request: function (method, url, body) {
      return fetch('/api' + url, {
        method: method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (res) {
        if (res.status === 401 && url.indexOf('/admin/login') < 0) {
          location.replace('login.html?next=admin.html');
          throw new Error('请先登录');
        }
        return res.json().catch(function () { return { ok: false, error: '响应解析失败' }; })
          .then(function (json) {
            if (!json.ok) {
              var err = new Error(json.error || '请求失败');
              err.code = json.code;
              err.status = res.status;
              throw err;
            }
            return json.data;
          });
      });
    },
    get: function (u) { return API.request('GET', u); },
    post: function (u, b) { return API.request('POST', u, b); },
    put: function (u, b) { return API.request('PUT', u, b); },
    del: function (u) { return API.request('DELETE', u); }
  };

  var state = {
    me: null,
    cats: {},
    orderStatus: [
      { value: 0, name: '待处理', color: 'orange' },
      { value: 1, name: '已确认', color: 'blue' },
      { value: 2, name: '已发货', color: 'cyan' },
      { value: 3, name: '已收货', color: 'green' },
      { value: 4, name: '已结款', color: 'purple' },
      { value: 5, name: '已取消', color: 'gray' }
    ]
  };

  /* ================= 工具 ================= */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return '¥' + Number(n || 0).toLocaleString('zh-CN'); }
  function statusBadge(v) {
    var s = state.orderStatus[v] || state.orderStatus[0];
    return '<span class="a-badge ' + s.color + '">' + s.name + '</span>';
  }
  function loading() { return '<div class="a-empty">加载中…</div>'; }

  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'a-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }

  var modalEl;
  function openModal(o) {
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.className = 'a-modal';
      modalEl.hidden = true;
      modalEl.innerHTML = '<div class="a-modal-bg" data-close></div>'
        + '<div class="a-dialog"><div class="a-dialog-head"><h3></h3><button type="button" data-close>×</button></div>'
        + '<div class="a-dialog-body"></div><div class="a-dialog-foot"></div></div>';
      modalEl.addEventListener('click', function (e) { if (e.target.hasAttribute('data-close')) closeModal(); });
      document.body.appendChild(modalEl);
    }
    var dlg = modalEl.querySelector('.a-dialog');
    dlg.style.width = (o.width || 620) + 'px';
    modalEl.querySelector('h3').textContent = o.title || '';
    modalEl.querySelector('.a-dialog-body').innerHTML = o.body || '';
    modalEl.querySelector('.a-dialog-foot').innerHTML = o.foot || '<button class="a-btn" data-close>关闭</button>';
    modalEl.hidden = false;
    if (o.onMount) o.onMount(modalEl);
    return modalEl;
  }
  function closeModal() { if (modalEl) modalEl.hidden = true; }

  function openPicker(o) {
    var wrap = document.createElement('div');
    wrap.className = 'a-modal';
    wrap.style.zIndex = 120;
    wrap.innerHTML = '<div class="a-modal-bg" data-close></div>'
      + '<div class="a-dialog" style="width:' + (o.width || 640) + 'px;"><div class="a-dialog-head"><h3>' + esc(o.title || '') + '</h3><button type="button" data-close>×</button></div>'
      + '<div class="a-dialog-body"></div><div class="a-dialog-foot">' + (o.foot || '<button class="a-btn" data-close>关闭</button>') + '</div></div>';
    document.body.appendChild(wrap);
    wrap.querySelector('.a-dialog-body').innerHTML = o.body || '';
    wrap.addEventListener('click', function (e) { if (e.target.hasAttribute('data-close')) wrap.remove(); });
    if (o.onMount) o.onMount(wrap);
    return wrap;
  }

  function confirmBox(msg, onYes) {
    openModal({
      title: '确认操作',
      body: '<p style="margin:0;color:#4a5565;">' + esc(msg) + '</p>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-danger" id="okBtn">确认</button>',
      onMount: function (root) { root.querySelector('#okBtn').addEventListener('click', function () { closeModal(); onYes(); }); }
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var modals = document.querySelectorAll('.a-modal:not([hidden])');
    if (modals.length) modals[modals.length - 1].remove();
    closeModal();
  });

  function pager(total, page, pageSize) {
    var pages = Math.max(1, Math.ceil(total / pageSize));
    var html = '<div class="a-pager"><button data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>上一页</button>';
    for (var i = 1; i <= pages; i++) {
      if (pages > 7 && i > 2 && i < pages - 1 && Math.abs(i - page) > 1) {
        if (i === 3) html += '<button disabled>…</button>';
        continue;
      }
      html += '<button data-page="' + i + '" class="' + (i === page ? 'is-active' : '') + '">' + i + '</button>';
    }
    return html + '<button data-page="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>下一页</button></div>';
  }
  /**
   * 商品订购直达链接
   * 用当前站点的 origin 拼，不写死域名 —— 部署到正式域名后自动生效
   */
  function productOrderLink(id) {
    return location.origin + '/products.html?open=' + encodeURIComponent(id) + '&pmtab=order';
  }

  /** 复制文本（http 环境下降级到 execCommand） */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* 忽略 */ }
    ta.remove();
    return Promise.resolve();
  }

  function bindPager(root, cb) {
    root.querySelectorAll('[data-page]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = Number(b.dataset.page);
        if (p >= 1) cb(p);
      });
    });
  }

  /* ================= 分类 ================= */
  async function loadCats() {
    var list = await API.get('/admin/categories');
    state.cats = { product: [], news: [], case: [], banner: [] };
    list.forEach(function (c) { (state.cats[c.type] = state.cats[c.type] || []).push(c); });
    return state.cats;
  }
  function catList(type) { return (state.cats[type] || []).map(function (c) { return c.name; }); }
  function catId(type, name) {
    var hit = (state.cats[type] || []).filter(function (c) { return c.name === name; })[0];
    return hit ? hit.id : null;
  }
  function catOptions(type, selected) {
    var list = catList(type).slice();
    if (selected && list.indexOf(selected) < 0) list.unshift(selected);
    if (!list.length) return '<option value="">（暂无分类）</option>';
    return list.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === selected ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }
  function catField(id, type, selected) {
    return '<div class="a-cat-row"><select id="' + id + '">' + catOptions(type, selected) + '</select>'
      + '<button type="button" class="a-btn a-btn-sm" data-cat-new="' + id + '" data-cat-type="' + type + '" title="新建分类">＋</button></div>';
  }
  function catFilter(id, type, current) {
    var html = '<select class="a-select" id="' + id + '"><option value="">全部分类</option>'
      + catList(type).map(function (c) {
          return '<option value="' + esc(c) + '"' + (c === current ? ' selected' : '') + '>' + esc(c) + '</option>';
        }).join('');
    if (state.me.canWrite) {
      html += '<option value="__new__">＋ 新增分类…</option>';
      html += '<option value="__manage__">⚙ 管理分类…</option>';
    }
    return html + '</select>';
  }
  function bindCatFilter(root, id, type, getCur, setCur, rerender) {
    var sel = root.querySelector('#' + id);
    if (!sel) return;
    sel.addEventListener('change', function () {
      if (sel.value === '__new__') {
        sel.value = getCur() || '';
        promptCategory(type, function () { setCur(''); rerender(); });
        return;
      }
      if (sel.value === '__manage__') {
        sel.value = getCur() || '';
        openCatManager(type, rerender);
        return;
      }
      setCur(sel.value);
      rerender();
    });
  }

  /** 分类管理弹窗：在各自的功能页里重命名 / 删除 / 新增 */
  function openCatManager(type, onDone) {
    var TYPE_NAME = { product: '商品分类', news: '新闻分类', case: '案例行业', banner: '轮播位置' };
    var title = TYPE_NAME[type] || '分类';

    var wrap = openPicker({
      title: '管理' + title, width: 520,
      body: '<div id="cmList"><div class="a-empty">加载中…</div></div>'
        + '<button type="button" class="a-btn a-btn-primary" id="cmAdd" style="width:100%;margin-top:10px;">+ 新建分类</button>',
      foot: '<button class="a-btn" data-close>关闭</button>',
      onMount: function (root) {
        function render() {
          var list = state.cats[type] || [];
          var box = root.querySelector('#cmList');
          box.innerHTML = list.length
            ? '<div class="a-table-wrap"><table class="a-table"><thead><tr><th>名称</th><th>使用情况</th><th>操作</th></tr></thead><tbody>'
              + list.map(function (c) {
                  return '<tr><td>' + esc(c.name) + '</td>'
                    + '<td>' + (c.used ? '<span class="a-badge blue">' + c.used + ' 条在用</span>' : '<span class="a-badge gray">未使用</span>') + '</td>'
                    + '<td><button class="a-btn a-btn-sm" data-crename="' + c.id + '">重命名</button> '
                    + '<button class="a-btn a-btn-sm a-btn-danger" data-cdel="' + c.id + '">删除</button></td></tr>';
                }).join('')
              + '</tbody></table></div>'
            : '<div class="a-empty">还没有分类</div>';

          box.querySelectorAll('[data-crename]').forEach(function (b) {
            b.addEventListener('click', function () {
              var cat = list.filter(function (x) { return String(x.id) === b.dataset.crename; })[0];
              var name = prompt('重命名分类', cat.name);
              if (name === null) return;
              name = name.trim();
              if (!name || name === cat.name) return;
              API.put('/admin/categories/' + cat.id, { name: name })
                .then(async function () { await loadCats(); render(); toast('已重命名'); if (onDone) onDone(); })
                .catch(function (e) { toast(e.message); });
            });
          });

          box.querySelectorAll('[data-cdel]').forEach(function (b) {
            b.addEventListener('click', function () {
              var cat = list.filter(function (x) { return String(x.id) === b.dataset.cdel; })[0];
              confirmBox('确定删除分类「' + cat.name + '」？', function () {
                API.del('/admin/categories/' + cat.id)
                  .then(async function () { await loadCats(); render(); toast('已删除'); if (onDone) onDone(); })
                  .catch(function (e) { toast(e.message); });
              });
            });
          });
        }

        root.querySelector('#cmAdd').addEventListener('click', function () {
          promptCategory(type, async function () { render(); if (onDone) onDone(); });
        });

        render();
      }
    });

    void wrap;
  }
  function promptCategory(type, onOk) {
    var wrap = openPicker({
      title: '新建分类', width: 420,
      body: '<div class="a-form-row"><label>分类名称</label><input id="newCatName" maxlength="20" placeholder="例如：阻燃级"></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="newCatOk">创建</button>',
      onMount: function (root) {
        var input = root.querySelector('#newCatName');
        input.focus();
        root.querySelector('#newCatOk').addEventListener('click', async function () {
          var name = input.value.trim();
          if (!name) return toast('请填写分类名称');
          try {
            await API.post('/admin/categories', { type: type, name: name });
            await loadCats();
            wrap.remove();
            toast('已创建分类：' + name);
            onOk(name);
          } catch (e) { toast(e.message); }
        });
      }
    });
  }
  function bindCatFields(root) {
    root.querySelectorAll('[data-cat-new]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sel = root.querySelector('#' + b.dataset.catNew);
        promptCategory(b.dataset.catType, function (name) { sel.innerHTML = catOptions(b.dataset.catType, name); });
      });
    });
  }

  /* ================= 媒体 ================= */
  async function pickMedia(title, cb) {
    var list = await API.get('/admin/media');
    var wrap = openPicker({
      title: title || '选择图片', width: 760,
      body: '<input class="a-input search" id="mpSearch" placeholder="搜索图片名" style="margin-bottom:12px;width:100%;"><div class="a-media" id="mpGrid"></div>',
      onMount: function (root) {
        function render(kw) {
          var arr = list.filter(function (m) { return !kw || m.name.toLowerCase().indexOf(kw.toLowerCase()) >= 0; });
          root.querySelector('#mpGrid').innerHTML = arr.length
            ? arr.map(function (m) { return '<div class="a-media-item a-pickable" data-path="' + esc(m.path) + '"><img src="/' + esc(m.path) + '" alt=""><span>' + esc(m.name) + '</span></div>'; }).join('')
            : '<div class="a-empty" style="grid-column:1/-1;">没有匹配的图片</div>';
          root.querySelectorAll('[data-path]').forEach(function (el) {
            el.addEventListener('click', function () { wrap.remove(); cb(el.dataset.path); });
          });
        }
        render('');
        root.querySelector('#mpSearch').addEventListener('input', function (e) { render(e.target.value.trim()); });
      }
    });
  }

  /* ---------- 图标库选择 ---------- */
  function pickIcon(current, cb) {
    API.get('/admin/icons').then(function (icons) {
      var wrap = openPicker({
        title: '选择图标', width: 640,
        body: icons.length
          ? '<div class="a-icon-grid">' + icons.map(function (i) {
              return '<button type="button" class="a-icon-cell' + (i.path === current ? ' is-active' : '') + '" data-path="' + esc(i.path) + '" title="' + esc(i.name) + '">'
                + '<img src="/' + esc(i.path) + '" alt=""><span>' + esc(i.name) + '</span></button>';
            }).join('') + '</div>'
          : '<div class="a-empty">图标库是空的</div>',
        foot: '<button class="a-btn" data-close>取消</button>'
      });
      wrap.querySelectorAll('[data-path]').forEach(function (b) {
        b.addEventListener('click', function () {
          wrap.remove();
          cb(b.dataset.path);
        });
      });
    }).catch(function (e) { toast(e.message); });
  }
  /* ---------- 图片下拉（悬浮放大预览） ---------- */
  var previewEl = null;

  function showPreview(src, ev) {
    if (!previewEl) {
      previewEl = document.createElement('div');
      previewEl.className = 'a-media-preview';
      previewEl.innerHTML = '<img src="" alt="">';
      document.body.appendChild(previewEl);
    }
    previewEl.querySelector('img').src = '/' + src;

    var w = 400, h = 330;
    var x = ev.clientX - w / 2;
    var y = ev.clientY - h - 16;

    x = Math.max(10, Math.min(window.innerWidth - w - 10, x));
    if (y < 10) y = ev.clientY + 22;

    previewEl.style.left = x + 'px';
    previewEl.style.top = y + 'px';
    previewEl.classList.add('is-show');
  }

  function hidePreview() {
    if (previewEl) previewEl.classList.remove('is-show');
  }

  /** 图片选择下拉：点击展开，悬浮某一项时在鼠标上方放大预览 */
  function mediaCombo(media, current, onChange) {
    var wrap = document.createElement('div');
    wrap.className = 'a-combo';
    wrap.innerHTML = '<button type="button" class="a-combo-btn">'
      + '<span class="a-combo-thumb"></span>'
      + '<span class="a-combo-name"></span>'
      + '<span class="a-combo-caret">▾</span></button>'
      + '<div class="a-combo-panel">'
      + '<input class="a-input" placeholder="搜索图片…">'
      + '<div class="a-combo-list"></div></div>';

    var btn = wrap.querySelector('.a-combo-btn');
    var thumb = wrap.querySelector('.a-combo-thumb');
    var nameEl = wrap.querySelector('.a-combo-name');
    var search = wrap.querySelector('.a-input');
    var listEl = wrap.querySelector('.a-combo-list');
    var value = current || (media[0] ? media[0].path : '');

    function paintValue() {
      var hit = media.filter(function (m) { return m.path === value; })[0];
      thumb.style.backgroundImage = value ? 'url(/' + value + ')' : '';
      nameEl.textContent = hit ? hit.name : (value || '未选择');
    }

    function paintList(keyword) {
      var arr = media.filter(function (m) {
        return !keyword || m.name.toLowerCase().indexOf(keyword.toLowerCase()) >= 0;
      });
      listEl.innerHTML = arr.length
        ? arr.map(function (m) {
            return '<div class="a-combo-item' + (m.path === value ? ' is-active' : '') + '" data-path="' + esc(m.path) + '">'
              + '<img src="/' + esc(m.path) + '" alt=""><span>' + esc(m.name) + '</span></div>';
          }).join('')
        : '<div class="a-empty" style="padding:18px 0;font-size:12px;">没有匹配的图片</div>';

      listEl.querySelectorAll('.a-combo-item').forEach(function (item) {
        item.addEventListener('mouseenter', function (e) { showPreview(item.dataset.path, e); });
        item.addEventListener('mousemove', function (e) { showPreview(item.dataset.path, e); });
        item.addEventListener('mouseleave', hidePreview);
        item.addEventListener('click', function () {
          value = item.dataset.path;
          paintValue();
          hidePreview();
          wrap.classList.remove('is-open');
          if (onChange) onChange(value);
        });
      });
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = wrap.classList.toggle('is-open');
      if (open) { paintList(search.value.trim()); search.focus(); }
      else hidePreview();
    });
    search.addEventListener('input', function () { paintList(search.value.trim()); });
    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target)) { wrap.classList.remove('is-open'); hidePreview(); }
    });

    paintValue();
    wrap.getValue = function () { return value; };
    return wrap;
  }

  function uploadImages(files, done, folderId) {
    var arr = [].slice.call(files).filter(function (f) { return f.type.indexOf('image') === 0; });
    if (!arr.length) return toast('请选择图片文件');
    var remain = arr.length;

    arr.forEach(function (file) {
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 900;
          var ratio = Math.min(1, max / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * ratio);
          canvas.height = Math.round(img.height * ratio);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          var data = canvas.toDataURL('image/jpeg', 0.82);

          API.post('/admin/media/upload', { name: file.name.replace(/\.[^.]+$/, ''), data: data, folderId: folderId || null })
            .then(function () {
              if (--remain === 0) { toast('已上传 ' + arr.length + ' 张'); done && done(); }
            })
            .catch(function (e) { toast(e.message); if (--remain === 0 && done) done(); });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ================= 富文本 ================= */
  function mountEditor(container, initialHTML) {
    container.innerHTML =
      '<div class="a-editor"><div class="a-editor-bar">'
      + '<button type="button" data-cmd="bold" title="加粗"><b>B</b></button>'
      + '<button type="button" data-cmd="italic" title="斜体"><i>I</i></button>'
      + '<button type="button" data-cmd="underline" title="下划线"><u>U</u></button>'
      + '<button type="button" data-cmd="strikeThrough" title="删除线"><s>S</s></button>'
      + '<span class="a-editor-sep"></span>'
      + '<button type="button" data-block="h2">H2</button><button type="button" data-block="h3">H3</button>'
      + '<button type="button" data-block="p">正文</button><button type="button" data-block="blockquote">❝</button>'
      + '<span class="a-editor-sep"></span>'
      + '<button type="button" data-cmd="insertUnorderedList">• 列表</button>'
      + '<button type="button" data-cmd="insertOrderedList">1. 列表</button>'
      + '<span class="a-editor-sep"></span>'
      + '<button type="button" data-cmd="justifyLeft">⇤</button><button type="button" data-cmd="justifyCenter">↔</button>'
      + '<span class="a-editor-sep"></span>'
      + '<button type="button" data-link>🔗</button><button type="button" data-img>🖼</button>'
      + '<button type="button" data-cmd="removeFormat">Tx</button>'
      + '<span class="a-editor-spacer"></span>'
      + '<button type="button" data-source>&lt;/&gt;</button><button type="button" data-preview>预览</button>'
      + '</div><div class="a-editor-area" contenteditable="true" data-area></div>'
      + '<div class="a-editor-foot"><span data-count>0 字</span><span>支持从网页直接粘贴，自动清除脚本样式</span></div></div>';

    var area = container.querySelector('[data-area]');
    area.innerHTML = initialHTML || '<p><br></p>';
    function exec(cmd, val) { area.focus(); document.execCommand(cmd, false, val || null); syncCount(); }
    function syncCount() { container.querySelector('[data-count]').textContent = area.innerText.replace(/\s/g, '').length + ' 字'; }
    syncCount();

    container.querySelectorAll('[data-cmd]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); exec(b.dataset.cmd); });
    });
    container.querySelectorAll('[data-block]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); exec('formatBlock', b.dataset.block); });
    });
    area.addEventListener('input', syncCount);

    area.addEventListener('paste', function (e) {
      var html = (e.clipboardData || window.clipboardData).getData('text/html');
      var text = (e.clipboardData || window.clipboardData).getData('text/plain');
      e.preventDefault();
      if (html) {
        var box = document.createElement('div');
        box.innerHTML = html;
        box.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach(function (n) { n.remove(); });
        box.querySelectorAll('*').forEach(function (n) {
          [].slice.call(n.attributes).forEach(function (a) {
            if (/^on/i.test(a.name) || a.name === 'class' || a.name === 'id' || a.name === 'style') n.removeAttribute(a.name);
          });
        });
        document.execCommand('insertHTML', false, box.innerHTML);
      } else {
        document.execCommand('insertText', false, text);
      }
      syncCount();
    });

    container.querySelector('[data-link]').addEventListener('click', function (e) {
      e.preventDefault();
      var url = prompt('请输入链接地址', 'https://');
      if (url) exec('createLink', url);
    });
    container.querySelector('[data-img]').addEventListener('click', function (e) {
      e.preventDefault();
      pickMedia('插入图片', function (path) {
        exec('insertHTML', '<p><img src="/' + path + '" style="max-width:100%;border-radius:10px;"></p>');
      });
    });

    var sourceMode = false;
    container.querySelector('[data-source]').addEventListener('click', function (e) {
      e.preventDefault();
      var ta = container.querySelector('[data-src]');
      if (!sourceMode) {
        var pre = document.createElement('textarea');
        pre.setAttribute('data-src', '');
        pre.className = 'a-editor-src';
        pre.value = area.innerHTML;
        area.style.display = 'none';
        container.querySelector('.a-editor').insertBefore(pre, area.nextSibling);
        sourceMode = true;
      } else {
        area.innerHTML = ta.value; ta.remove(); area.style.display = ''; sourceMode = false; syncCount();
      }
    });

    var previewing = false;
    container.querySelector('[data-preview]').addEventListener('click', function (e) {
      e.preventDefault();
      previewing = !previewing;
      area.classList.toggle('is-preview', previewing);
      area.setAttribute('contenteditable', previewing ? 'false' : 'true');
    });

    return {
      getHTML: function () {
        var ta = container.querySelector('[data-src]');
        return ta ? ta.value : area.innerHTML;
      }
    };
  }

  /* ================= 图表 ================= */
  function prep(canvas) {
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function drawLine(canvas, data, keys) {
    if (!canvas || !data.length) return;
    var c = prep(canvas), ctx = c.ctx, w = c.w, h = c.h;
    var pad = { l: 38, r: 30, t: 12, b: 24 };
    var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    var max = 1;
    data.forEach(function (d) { keys.forEach(function (k) { max = Math.max(max, d[k.key]); }); });
    max *= 1.15;

    ctx.strokeStyle = '#eef0f4'; ctx.lineWidth = 1;
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + ih * g / 4;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillStyle = '#9aa1ad'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(Math.round(max * (1 - g / 4)), pad.l - 6, y + 4);
    }
    keys.forEach(function (k) {
      ctx.beginPath();
      data.forEach(function (d, i) {
        var x = pad.l + iw * (data.length === 1 ? 0.5 : i / (data.length - 1));
        var y = pad.t + ih * (1 - d[k.key] / max);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.strokeStyle = k.color; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
      data.forEach(function (d, i) {
        var x = pad.l + iw * (data.length === 1 ? 0.5 : i / (data.length - 1));
        var y = pad.t + ih * (1 - d[k.key] / max);
        ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = k.color; ctx.lineWidth = 2; ctx.stroke();
      });
    });
    ctx.fillStyle = '#9aa1ad'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    data.forEach(function (d, i) {
      var x = pad.l + iw * (data.length === 1 ? 0.5 : i / (data.length - 1));
      ctx.fillText(d.date, x, h - 6);
    });
  }

  function drawBars(canvas, data, valueKey, labelKey, color) {
    if (!canvas || !data.length) return;
    var c = prep(canvas), ctx = c.ctx, w = c.w, h = c.h;

    var total = data.reduce(function (s, d) { return s + d[valueKey]; }, 0);
    if (!total) {
      ctx.fillStyle = '#9aa1ad';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('该区间暂无数据', w / 2, h / 2);
      return;
    }
    var pad = { l: 30, r: 16, t: 16, b: 26 };
    var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    var max = Math.max.apply(null, data.map(function (d) { return d[valueKey]; })) * 1.2 || 1;
    var bw = Math.min(46, iw / data.length * 0.52);
    data.forEach(function (d, i) {
      var cx = pad.l + iw * (i + 0.5) / data.length;
      var bh = ih * (d[valueKey] / max);
      var y = pad.t + ih - bh;
      var grad = ctx.createLinearGradient(0, y, 0, pad.t + ih);
      grad.addColorStop(0, color || '#4f46e5');
      grad.addColorStop(1, '#c7d2fe');
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - bw / 2, y, bw, bh, 6); else ctx.rect(cx - bw / 2, y, bw, bh);
      ctx.fill();
      ctx.fillStyle = '#6b7280'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(d[labelKey], cx, h - 8);
      if (d[valueKey]) { ctx.fillStyle = '#4f46e5'; ctx.fillText(d[valueKey], cx, y - 5); }
    });
  }

  function drawDonut(canvas, items, centerText, centerSub) {
    if (!canvas) return;
    var c = prep(canvas), ctx = c.ctx, w = c.w, h = c.h;
    var total = items.reduce(function (s, i) { return s + i.value; }, 0) || 1;
    var cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 14, inner = r * 0.62;
    var start = -Math.PI / 2;
    items.forEach(function (it) {
      var angle = it.value / total * Math.PI * 2;
      if (!angle) return;
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, start + angle);
      ctx.arc(cx, cy, inner, start + angle, start, true);
      ctx.closePath();
      ctx.fillStyle = it.color;
      ctx.fill();
      start += angle;
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1a1d23'; ctx.font = '700 20px sans-serif';
    ctx.fillText(centerText, cx, cy + 2);
    ctx.fillStyle = '#9aa1ad'; ctx.font = '11px sans-serif';
    ctx.fillText(centerSub || '', cx, cy + 20);
  }

  function legend(items) {
    return '<div class="a-legend">' + items.map(function (i) {
      return '<span><i style="background:' + i.color + '"></i>' + i.name + ' ' + i.value + '</span>';
    }).join('') + '</div>';
  }

  function segHtml(current, name) {
    var map = { '7d': '近七天', '3m': '近三个月', '1y': '近一年' };
    return '<div class="a-seg" data-seg="' + name + '">' + ['7d', '3m', '1y'].map(function (k) {
      return '<button type="button" data-range="' + k + '"' + (k === current ? ' class="is-active"' : '') + '>' + map[k] + '</button>';
    }).join('') + '</div>';
  }
  function bindSeg(root, name, cb) {
    root.querySelectorAll('[data-seg="' + name + '"] [data-range]').forEach(function (b) {
      b.addEventListener('click', function () { cb(b.dataset.range); });
    });
  }

  /* ================= 布局 ================= */
  var NAV = [
    { group: '总览', items: [{ key: 'dashboard', name: '仪表盘', ico: '◫' }] },
    { group: '交易', items: [{ key: 'orders', name: '订单管理', ico: '☰' }, { key: 'products', name: '商品管理', ico: '▤' }] },
    { group: '客户', items: [{ key: 'users', name: '用户管理', ico: '☺' }, { key: 'appointments', name: '在线预约', ico: '✉' }, { key: 'contacts', name: '联系通道', ico: '☎' }] },
    { group: '内容', items: [{ key: 'news', name: '新闻管理', ico: '✎' }, { key: 'cases', name: '案例管理', ico: '☆' }, { key: 'banners', name: '轮播管理', ico: '▦' }, { key: 'media', name: '媒体库', ico: '▧' }, { key: 'tiktok', name: 'TikTok 发布', ico: '▶' }] },
    { group: '系统', items: [{ key: 'admins', name: '管理员与权限', ico: '⚙' }, { key: 'templates', name: '消息模板', ico: '✉' }, { key: 'logs', name: '日志中心', ico: '▤' }, { key: 'settings', name: '站点设置', ico: '⛭' }] }
  ];

  function canSee(key) {
    if (key === 'admins') return state.me.level === 1;
    return true;
  }

  function renderShell() {
    var groups = NAV.map(function (g) {
      var items = g.items.filter(function (i) { return canSee(i.key); });
      if (!items.length) return '';
      return '<div class="a-nav-group"><div class="a-nav-title">' + g.group + '</div>'
        + items.map(function (i) { return '<a href="#' + i.key + '" data-nav="' + i.key + '"><span class="ico">' + i.ico + '</span>' + i.name + '</a>'; }).join('')
        + '</div>';
    }).join('');

    document.body.innerHTML =
      '<div class="a-layout">'
      + '<aside class="a-side"><div class="a-brand"><img src="assets/images/brand/logo.png" alt=""><div><strong>雅彩后台</strong><span>Yacai Admin</span></div></div>'
      + '<nav class="a-nav">' + groups + '</nav><div class="a-side-foot">v1.0 · API</div></aside>'
      + '<div class="a-main"><header class="a-top"><h1 id="aTitle"></h1><span class="crumb" id="aCrumb"></span>'
      + '<div class="a-top-right"><a class="a-btn a-btn-sm" href="/" target="_blank">查看前台</a>'
      + '<div class="a-user"><span class="a-avatar">' + esc((state.me.real_name || state.me.username).slice(0, 1)) + '</span>'
      + '<div><strong style="font-size:13px;">' + esc(state.me.real_name) + '</strong>'
      + '<small>' + esc(state.me.level_name) + ' · ' + esc(state.me.username) + '</small></div></div>'
      + '<button class="a-btn a-btn-sm" id="logoutBtn">退出</button></div></header>'
      + '<div class="a-body" id="view"></div></div></div>';

    document.getElementById('logoutBtn').addEventListener('click', async function () {
      try { await API.post('/auth/logout'); } catch (e) {}
      location.replace('index.html');
    });
  }

  /* ================= 路由 ================= */
  var VIEWS = {};
  var TITLES = {};

  /* 按导航分组给卡片着色：总览蓝 / 交易绿 / 客户琥珀 / 内容紫 / 系统红 */
  var GROUP_TONE = {
    dashboard: 'blue',
    orders: 'green', products: 'green',
    users: 'amber', appointments: 'amber', contacts: 'amber',
    news: 'purple', cases: 'purple', banners: 'purple', media: 'purple',
    admins: 'red', templates: 'red', settings: 'red'
  };

  function route() {
    var key = (location.hash || '#dashboard').slice(1);
    if (!VIEWS[key] || !canSee(key)) { location.hash = '#dashboard'; return; }
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      a.classList.toggle('is-active', a.dataset.nav === key);
    });
    document.getElementById('aTitle').textContent = TITLES[key] || key;
    document.getElementById('aCrumb').textContent = ' / ' + (TITLES[key] || key);
    var root = document.getElementById('view');
    ['blue', 'green', 'amber', 'red', 'purple'].forEach(function (c) { root.classList.remove('view-tone-' + c); });
    root.classList.add('view-tone-' + (GROUP_TONE[key] || 'blue'));
    root.innerHTML = loading();
    Promise.resolve(VIEWS[key](root)).catch(function (e) {
      root.innerHTML = '<div class="a-card"><div class="a-empty">' + esc(e.message || '加载失败') + '</div></div>';
    });
    window.scrollTo(0, 0);
  }

  /* ================= 仪表盘 ================= */
  TITLES.dashboard = '仪表盘';
  var dashRange = '7d';

  VIEWS.dashboard = async function (root) {
    var d = await API.get('/admin/stats/dashboard?range=' + dashRange);
    var cards = d.cards;

    root.innerHTML =
      '<div class="a-grid a-grid-4">'
      + '<div class="a-card a-stat a-card--tone-blue"><span class="label">今日订单</span><span class="value">' + cards.todayOrders + '</span><span class="delta">共 ' + cards.totalOrders + ' 单</span></div>'
      + '<div class="a-card a-stat a-card--tone-green"><span class="label">成交金额</span><span class="value">' + money(cards.totalAmount) + '</span><span class="delta">不含已取消</span></div>'
      + '<div class="a-card a-stat a-card--tone-amber"><span class="label">待处理预约</span><span class="value">' + cards.pendingAppointments + '</span><span class="delta down">尽快联系</span></div>'
      + '<div class="a-card a-stat a-card--tone-purple"><span class="label">注册用户</span><span class="value">' + cards.users + '</span><span class="delta">限单 ' + cards.bannedUsers + ' 人</span></div>'
      + '</div>'
      + '<div class="a-grid a-grid-2" style="margin-top:18px;">'
      + '<div class="a-card"><div class="a-card-head"><h2>流量趋势</h2>' + segHtml(dashRange, 'dash') + '</div><canvas class="a-chart" id="cLine"></canvas>'
      + '<div class="a-legend"><span><i style="background:#4f46e5"></i>访问量 PV</span><span><i style="background:#0ea5e9"></i>独立访客 UV</span></div></div>'
      + '<div class="a-card"><h2>订单状态分布</h2><canvas class="a-chart" id="cDonut"></canvas><div id="cLegend"></div></div>'
      + '</div>'
      + '<div class="a-grid a-grid-2" style="margin-top:18px;">'
      + '<div class="a-card"><h2>最新订单</h2>'
      + (d.recentOrders.length
          ? '<div class="a-table-wrap"><table class="a-table"><thead><tr><th>订单号</th><th>客户</th><th>金额</th><th>状态</th><th>时间</th></tr></thead><tbody>'
            + d.recentOrders.map(function (o) {
                return '<tr><td>' + esc(o.order_no) + '</td><td>' + esc(o.contact_name) + '</td><td>' + money(o.amount) + '</td>'
                  + '<td>' + statusBadge(o.status) + '</td><td>' + esc(o.created_at) + '</td></tr>';
              }).join('') + '</tbody></table></div>'
          : '<div class="a-empty">暂无订单</div>')
      + '</div>'
      + '<div class="a-card"><h2>待处理预约</h2>'
      + (d.pendingAppointments.length
          ? '<div class="a-table-wrap"><table class="a-table"><thead><tr><th>姓名</th><th>电话</th><th>需求</th></tr></thead><tbody>'
            + d.pendingAppointments.map(function (a) {
                return '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.phone) + '</td><td class="wrap">' + esc(a.content) + '</td></tr>';
              }).join('') + '</tbody></table></div>'
          : '<div class="a-empty">暂无待处理预约</div>')
      + '</div></div>';

    drawLine(root.querySelector('#cLine'), d.traffic, [{ key: 'pv', color: '#4f46e5' }, { key: 'uv', color: '#0ea5e9' }]);

    var colors = ['#f59e0b', '#3b82f6', '#06b6d4', '#10b981', '#8b5cf6', '#94a3b8'];
    var items = d.orderStatus.map(function (s, i) { return { name: s.name, value: s.count, color: colors[i] }; });
    drawDonut(root.querySelector('#cDonut'), items, String(d.orderStatus.reduce(function (a, b) { return a + b.count; }, 0)), '订单');
    root.querySelector('#cLegend').innerHTML = legend(items);

    bindSeg(root, 'dash', function (r) { dashRange = r; route(); });
  };

  /* ================= 订单 ================= */
  TITLES.orders = '订单管理';
  var orderState = { page: 1, status: '', keyword: '', sel: {} };

  VIEWS.orders = async function (root) {
    var qs = '?page=' + orderState.page + '&pageSize=8'
      + (orderState.status !== '' ? '&status=' + orderState.status : '')
      + (orderState.keyword ? '&keyword=' + encodeURIComponent(orderState.keyword) : '');
    var d = await API.get('/admin/orders' + qs);

    var rows = d.list.map(function (o) {
      return '<tr>'
        + '<td><input type="checkbox" class="ord-check" data-id="' + o.id + '"' + (orderState.sel[o.id] ? ' checked' : '') + '></td>'
        + '<td>' + esc(o.order_no) + '</td>'
        + '<td>' + esc(o.contact_name) + '<br><small style="color:#9aa1ad;">' + esc(o.phone) + '</small></td>'
        + '<td>' + money(o.amount) + '</td>'
        + '<td><select class="a-st-select a-st-' + o.status + '" data-ostatus="' + o.id + '">'
        + state.orderStatus.map(function (s) {
            return '<option value="' + s.value + '"' + (s.value === o.status ? ' selected' : '') + '>' + s.name + '</option>';
          }).join('') + '</select></td>'
        + '<td>' + esc(o.created_at) + '</td>'
        + '<td><button class="a-btn a-btn-sm a-btn-read" data-oview="' + o.id + '">详情</button></td>'
        + '</tr>';
    }).join('');

    root.innerHTML = '<div class="a-card">'
      + '<div class="a-toolbar">'
      + '<input class="a-input search" id="oKw" placeholder="订单号 / 客户 / 手机号" value="' + esc(orderState.keyword) + '">'
      + '<select class="a-select" id="oFilter"><option value="">全部状态</option>'
      + state.orderStatus.map(function (s) { return '<option value="' + s.value + '"' + (String(s.value) === String(orderState.status) ? ' selected' : '') + '>' + s.name + '</option>'; }).join('')
      + '</select><span class="spacer"></span>'
      + '<button class="a-btn" id="oBatchShip">批量发货</button>'
      + '<button class="a-btn" id="oBatchRecv">批量确认收货</button>'
      + '<button class="a-btn" id="oBatchPay">批量结款</button>'
      + '<button class="a-btn a-btn-danger" id="oBatchDel">批量删除</button>'
      + '</div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th style="width:34px;"><input type="checkbox" id="oAll"></th><th>订单号</th><th>客户</th><th>金额</th><th>状态</th><th>下单时间</th><th>操作</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="7"><div class="a-empty">没有符合条件的订单</div></td></tr>') + '</tbody></table></div>'
      + pager(d.total, d.page, d.pageSize) + '</div>';

    root.querySelector('#oKw').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { orderState.keyword = e.target.value.trim(); orderState.page = 1; route(); }
    });
    root.querySelector('#oFilter').addEventListener('change', function (e) {
      orderState.status = e.target.value; orderState.page = 1; route();
    });
    bindPager(root, function (p) { orderState.page = p; route(); });
    root.querySelectorAll('.ord-check').forEach(function (c) {
      c.addEventListener('change', function () { orderState.sel[c.dataset.id] = c.checked; });
    });
    var all = root.querySelector('#oAll');
    if (all) all.addEventListener('change', function () {
      d.list.forEach(function (o) { orderState.sel[o.id] = all.checked; });
      route();
    });
    root.querySelectorAll('[data-ostatus]').forEach(function (sel) {
      sel.addEventListener('change', async function () {
        try {
          await API.put('/admin/orders/' + sel.dataset.ostatus + '/status', { status: Number(sel.value) });
          toast('状态已更新');
          route();
        } catch (e) { toast(e.message); }
      });
    });    root.querySelectorAll('[data-oview]').forEach(function (b) {
      b.addEventListener('click', async function () {
        try {
          var o = await API.get('/admin/orders/' + b.dataset.oview);
          openModal({
            title: '订单详情 ' + o.order_no, width: 680,
            body: '<div class="a-detail-grid">'
              + '<div><label>客户</label><div>' + esc(o.contact_name) + '</div></div>'
              + '<div><label>手机号</label><div>' + esc(o.phone) + '</div></div>'
              + '<div><label>地区</label><div>' + (o.region === 'cn' ? '国内' : '海外') + '</div></div>'
              + '<div><label>金额</label><div>' + money(o.amount) + '</div></div>'
              + '<div><label>状态</label><div>' + statusBadge(o.status) + '</div></div>'
              + '<div><label>下单时间</label><div>' + esc(o.created_at) + '</div></div>'
              + '</div><div style="margin-top:16px;"><label style="font-size:12.5px;color:#6b7280;">商品</label>'
              + o.items.map(function (i) { return '<div style="margin-top:6px;">' + esc(i.title) + ' × ' + i.qty_kg + ' kg　' + money(i.subtotal) + '</div>'; }).join('')
              + '</div><div style="margin-top:16px;"><label style="font-size:12.5px;color:#6b7280;">状态记录</label>'
              + o.logs.map(function (l) { return '<div style="margin-top:4px;font-size:12.5px;">' + esc(l.created_at) + '　' + (l.from_status == null ? '创建' : state.orderStatus[l.from_status].name) + ' → ' + state.orderStatus[l.to_status].name + (l.remark ? '（' + esc(l.remark) + '）' : '') + '</div>'; }).join('')
              + '</div>'
              + '<div class="a-order-note"><label>订单备注 <span class="a-th-sub">用户在前台「我的订单」里能看到</span></label>'
              + '<textarea id="onInput" maxlength="255" rows="2" placeholder="例如：已确认规格，3 天内发货">' + esc(o.admin_note || '') + '</textarea>'
              + '<div class="a-order-note-foot">'
              + (o.admin_note_at ? '<span>上次更新：' + esc(String(o.admin_note_at).slice(0, 16)) + '</span>' : '<span></span>')
              + '<button type="button" class="a-btn a-btn-sm a-btn-primary" id="onSave">保存备注</button>'
              + '</div></div>',
            onMount: function (root2) {
              root2.querySelector('#onSave').addEventListener('click', function () {
                var note = root2.querySelector('#onInput').value.trim();
                API.put('/admin/orders/' + o.id + '/note', { note: note })
                  .then(function () { toast('备注已保存'); closeModal(); })
                  .catch(function (e) { toast(e.message); });
              });
            }
          });
        } catch (e) { toast(e.message); }
      });
    });

    function selected() { return Object.keys(orderState.sel).filter(function (k) { return orderState.sel[k]; }).map(Number); }
    async function batch(status, label) {
      var ids = selected();
      if (!ids.length) return toast('请先勾选订单');
      try {
        await API.post('/admin/orders/batch-status', { ids: ids, status: status });
        orderState.sel = {};
        toast('已批量' + label + ' ' + ids.length + ' 单');
        route();
      } catch (e) { toast(e.message); }
    }
    root.querySelector('#oBatchShip').addEventListener('click', function () { batch(2, '发货'); });
    root.querySelector('#oBatchRecv').addEventListener('click', function () { batch(3, '收货'); });
    root.querySelector('#oBatchPay').addEventListener('click', function () { batch(4, '结款'); });
    root.querySelector('#oBatchDel').addEventListener('click', function () {
      var ids = selected();
      if (!ids.length) return toast('请先勾选订单');
      confirmBox('确定删除选中的 ' + ids.length + ' 个订单？', async function () {
        try {
          await API.post('/admin/orders/batch-delete', { ids: ids });
          orderState.sel = {};
          toast('已删除');
          route();
        } catch (e) { toast(e.message); }
      });
    });
  };

  /* ================= 商品 ================= */
  TITLES.products = '商品管理';
  var prodCat = '';

  VIEWS.products = async function (root) {
    await loadCats();
    var orderSettings = await API.get('/admin/settings');
    var orderOff = String(orderSettings.order_enabled === undefined ? '1' : orderSettings.order_enabled) === '0';
    var d = await API.get('/admin/products?pageSize=100' + (prodCat ? '&category=' + encodeURIComponent(prodCat) : ''));

    var rows = d.list.map(function (p) {
      return '<tr>'
        + '<td>' + (p.cover ? '<img class="thumb" src="/' + esc(p.cover) + '" alt="">' : '—') + '</td>'
        + '<td>' + esc(p.title) + '</td>'
        + '<td>' + esc(p.category || '—') + '</td>'
        + '<td>' + money(p.price) + ' / ' + esc(p.unit) + '</td>'
        + '<td>' + (p.images || []).length + ' 张</td>'
        + '<td>' + (p.status ? '<span class="a-badge green">上架</span>' : '<span class="a-badge gray">下架</span>') + '</td>'
        + '<td>' + p.sort + '</td>'
        + '<td class="a-quicklink"><button class="a-link-btn" data-plink="' + p.id + '" title="新窗口打开订购弹窗">打开</button>'
        + '<button class="a-link-btn" data-pcopy="' + p.id + '" title="复制链接">复制</button></td>'
        + '<td><button class="a-btn a-btn-sm" data-pedit="' + p.id + '">编辑</button> '
        + '<button class="a-btn a-btn-sm a-btn-danger" data-pdel="' + p.id + '">删除</button></td>'
        + '</tr>';
    }).join('');

    root.innerHTML = '<div class="a-card">'
      + '<div class="a-toolbar">' + catFilter('pCat', 'product', prodCat)
      + '<span class="spacer"></span>'
      + '<label class="a-switch" title="打开后前台将无法提交订单">'
      +   '<input type="checkbox" id="pOrderSwitch"' + (orderOff ? ' checked' : '') + '>'
      +   '<span class="a-switch-track"><span class="a-switch-thumb"></span></span>'
      +   '<span class="a-switch-label">' + (orderOff ? '订购已关闭' : '一键关闭订购') + '</span>'
      + '</label>'
      + '<button class="a-btn" id="pLimit">默认限购</button>'
      + '<button class="a-btn a-btn-primary" id="pAdd">+ 新增商品</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th>封面</th><th>名称</th><th>分类</th><th>价格</th><th>图片</th><th>状态</th><th>排序</th><th style="width:96px;">订购链接</th><th>操作</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="9"><div class="a-empty">还没有商品</div></td></tr>') + '</tbody></table></div></div>';

    bindCatFilter(root, 'pCat', 'product', function () { return prodCat; }, function (v) { prodCat = v; }, route);

    // 一键关闭订购
    root.querySelector('#pOrderSwitch').addEventListener('change', function (e) {
      var off = e.target.checked;
      var label = root.querySelector('.a-switch-label');
      API.put('/admin/settings', { order_enabled: off ? '0' : '1' })
        .then(function () {
          if (label) label.textContent = off ? '订购已关闭' : '一键关闭订购';
          toast(off ? '订购功能已关闭，前台点击立即订购会提示联系客服' : '订购功能已恢复');
        })
        .catch(function (err) {
          e.target.checked = !off;
          toast(err.message);
        });
    });

    // 默认限购（全局，商品没单独设置时生效）
    root.querySelector('#pLimit').addEventListener('click', async function () {
      var s = await API.get('/admin/settings');
      openModal({
        title: '默认单笔限购', width: 460,
        body: '<p style="margin:0 0 14px;font-size:12.5px;color:#6b7280;">商品没有单独设置限购时，用这里的值。</p>'
          + '<div class="a-form-cols">'
          + '<div class="a-form-row"><label>国内（kg）</label><input id="glCn" type="number" min="25" step="25" value="' + esc(s.order_limit_cn || 500) + '"></div>'
          + '<div class="a-form-row"><label>海外（kg）</label><input id="glIntl" type="number" min="25" step="25" value="' + esc(s.order_limit_intl || 100) + '"></div>'
          + '</div>',
        foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="glSave">保存</button>',
        onMount: function (r) {
          r.querySelector('#glSave').addEventListener('click', function () {
            var cn = Number(r.querySelector('#glCn').value) || 500;
            var intl = Number(r.querySelector('#glIntl').value) || 100;
            API.put('/admin/settings', { order_limit_cn: cn, order_limit_intl: intl })
              .then(function () { closeModal(); toast('默认限购已更新'); })
              .catch(function (e) { toast(e.message); });
          });
        }
      });
    });

    root.querySelector('#pAdd').addEventListener('click', function () { editProduct(null); });
    root.querySelectorAll('[data-pedit]').forEach(function (b) {
      b.addEventListener('click', async function () {
        try { editProduct(await API.get('/admin/products/' + b.dataset.pedit)); } catch (e) { toast(e.message); }
      });
    });
    root.querySelectorAll('[data-pdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('确定删除该商品？', async function () {
          try { await API.del('/admin/products/' + b.dataset.pdel); toast('已删除'); route(); } catch (e) { toast(e.message); }
        });
      });
    });

    // 订购直达链接：打开 / 复制
    root.querySelectorAll('[data-plink]').forEach(function (b) {
      b.addEventListener('click', function () {
        window.open(productOrderLink(b.dataset.plink), '_blank', 'noopener');
      });
    });
    root.querySelectorAll('[data-pcopy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var url = productOrderLink(b.dataset.pcopy);
        copyText(url).then(function () { toast('链接已复制'); });
      });
    });
  };

  async function editProduct(p) {
    var isNew = !p;
    var data = p || { title: '', category: prodCat, price: 0, status: 1, sort: 99, unit: '吨', cover: '', images: [], detail: '' };
    var media = await API.get('/admin/media');

    var body = '<div class="a-form-cols">'
      + '<div class="a-form-row" style="grid-column:1/-1;"><label>产品名称</label><input id="fTitle" value="' + esc(data.title) + '"></div>'
      + '<div class="a-form-row"><label>分类</label>' + catField('fCat', 'product', data.category) + '</div>'
      + '<div class="a-form-row"><label>价格（元/吨）</label><input id="fPrice" type="number" value="' + data.price + '"></div>'
      + '<div class="a-form-row"><label>排序</label><input id="fSort" type="number" value="' + data.sort + '"></div>'
      + '<div class="a-form-row"><label>状态</label><select id="fStatus"><option value="1"' + (data.status ? ' selected' : '') + '>上架</option><option value="0"' + (!data.status ? ' selected' : '') + '>下架</option></select></div>'
      + '</div>'
      + '<div class="a-form-cols">'
      + '<div class="a-form-row"><label>国内单笔限购（kg）</label><input id="fLimitCn" type="number" min="25" step="25" value="' + (data.limit_cn || '') + '" placeholder="留空用默认 500"></div>'
      + '<div class="a-form-row"><label>海外单笔限购（kg）</label><input id="fLimitIntl" type="number" min="25" step="25" value="' + (data.limit_intl || '') + '" placeholder="留空用默认 100"></div>'
      + '</div>'
      + '<div class="a-form-row"><label>封面图（点击下拉选择，悬浮可预览）</label><div class="a-cover-row">'
      + '<img id="fCoverImg" src="/' + esc(data.cover || (media[0] ? media[0].path : '')) + '" alt="">'
      + '<div id="fCoverCombo" style="flex:1;min-width:0;"></div>'
      + '<button type="button" class="a-btn a-btn-sm" id="fCoverPick">浏览</button></div></div>'
      + '<div class="a-form-row"><label>图集</label><div class="a-gallery" id="fGallery"></div>'
      + '<div style="display:flex;gap:8px;margin-top:8px;">'
      + '<div id="fImgCombo" style="flex:1;min-width:0;"></div>'
      + '<button type="button" class="a-btn" id="fImgAdd">添加图片</button></div></div>'
      + '<div class="a-form-row"><label>视频 <span class="a-th-sub">粘贴 TikTok / 抖音链接，前台自动嵌入播放</span></label>'
      + '<div id="fVideoList" class="a-video-list"></div>'
      + '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">'
      + '<input id="fVideoTitle" placeholder="标题（可选，如：母粒生产线实拍）" style="flex:1;min-width:140px;">'
      + '<input id="fVideoUrl" placeholder="https://www.tiktok.com/@账号/video/7123..." style="flex:2;min-width:200px;">'
      + '<button type="button" class="a-btn" id="fVideoAdd">添加视频</button></div></div>'
      + (isNew ? '' : '<div class="a-form-row"><label>订购直达链接 <span class="a-th-sub">按当前域名自动生成，部署后自动生效</span></label>'
          + '<div class="a-link-row">'
          + '<input id="fLink" readonly value="' + esc(productOrderLink(data.id)) + '">'
          + '<button type="button" class="a-btn a-btn-sm" id="fLinkCopy">复制</button>'
          + '<button type="button" class="a-btn a-btn-sm" id="fLinkOpen">打开</button>'
          + '</div></div>')
      + '<div class="a-form-row"><label>产品详情介绍</label><div id="fDetail"></div></div>';

    openModal({
      title: isNew ? '新增商品' : '编辑商品', width: 820, body: body,
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="pSave">保存</button>',
      onMount: function (root) {
        var images = (data.images || []).slice();
        var cover = data.cover || (media[0] ? media[0].path : '');
        var editor = mountEditor(root.querySelector('#fDetail'), data.detail || '');

        var linkInput = root.querySelector('#fLink');
        if (linkInput) {
          root.querySelector('#fLinkCopy').addEventListener('click', function () {
            copyText(linkInput.value).then(function () { toast('链接已复制'); });
          });
          root.querySelector('#fLinkOpen').addEventListener('click', function () {
            window.open(linkInput.value, '_blank', 'noopener');
          });
        }
        bindCatFields(root);

        function paintGallery() {
          root.querySelector('#fGallery').innerHTML = images.length
            ? images.map(function (src, i) {
                return '<div class="a-gallery-item"><img src="/' + esc(src) + '" alt=""><button type="button" data-rm="' + i + '">×</button></div>';
              }).join('')
            : '<div class="a-empty" style="padding:14px 0;font-size:12px;">还没有图集图片</div>';
          root.querySelectorAll('[data-rm]').forEach(function (b) {
            b.addEventListener('click', function () { images.splice(Number(b.dataset.rm), 1); paintGallery(); });
          });
        }
        paintGallery();

        // ---- 视频 ----
        var videos = (data.videos || []).map(function (v) { return { title: v.title || '', url: v.url, cover: v.cover || '' }; });
        function paintVideos() {
          root.querySelector('#fVideoList').innerHTML = videos.length
            ? videos.map(function (v, i) {
                return '<div class="a-video-item">'
                  + '<span class="a-video-idx">' + (i + 1) + '</span>'
                  + '<button type="button" class="a-video-cover" data-vcover="' + i + '" title="点击更换封面">'
                  +   (v.cover ? '<img src="/' + esc(v.cover) + '" alt="">' : '<span>+封面</span>')
                  + '</button>'
                  + '<span class="a-video-title">' + esc(v.title || '（无标题）') + '</span>'
                  + '<span class="a-video-url" title="' + esc(v.url) + '">' + esc(v.url) + '</span>'
                  + '<button type="button" class="a-video-btn" data-vpreview="' + i + '">预览</button>'
                  + '<button type="button" class="a-video-rm" data-vrm="' + i + '">删除</button>'
                  + '</div>';
              }).join('')
            : '<div class="a-empty" style="padding:12px 0;font-size:12px;">还没有视频，粘贴链接后点「添加视频」</div>';

          root.querySelectorAll('[data-vrm]').forEach(function (b) {
            b.addEventListener('click', function () { videos.splice(Number(b.dataset.vrm), 1); paintVideos(); });
          });
          root.querySelectorAll('[data-vcover]').forEach(function (b) {
            b.addEventListener('click', function () {
              var idx = Number(b.dataset.vcover);
              pickMedia('选择视频封面', function (path) { videos[idx].cover = path; paintVideos(); });
            });
          });
          root.querySelectorAll('[data-vpreview]').forEach(function (b) {
            b.addEventListener('click', function () { previewVideo(videos[Number(b.dataset.vpreview)]); });
          });
        }
        function previewVideo(v) {
          // 方案 A：直接在新标签打开原视频，不做嵌入式预览
          window.open(v.url, '_blank', 'noopener');
        }
        paintVideos();
        root.querySelector('#fVideoAdd').addEventListener('click', async function () {
          var urlInput = root.querySelector('#fVideoUrl');
          var titleInput = root.querySelector('#fVideoTitle');
          var btn = root.querySelector('#fVideoAdd');
          var url = urlInput.value.trim();
          if (!url) return toast('请先粘贴视频链接');
          if (!/^https?:\/\//i.test(url)) return toast('链接要以 http:// 或 https:// 开头');

          var title = titleInput.value.trim();
          var cover = '';

          // TikTok：让服务器代取标题和封面（服务器在境外，国内不用翻墙）
          if (/tiktok\.com/i.test(url)) {
            btn.disabled = true;
            btn.textContent = '抓取中…';
            try {
              var meta = await API.get('/admin/media/tiktok-meta?url=' + encodeURIComponent(url));
              if (meta) {
                if (meta.url) url = meta.url;          // 短链解析成真实地址
                if (!title && meta.title) title = meta.title;
                if (meta.cover) cover = meta.cover;
                if (meta.note) toast(meta.note);
              }
            } catch (e) {
              toast('自动抓取失败，可手动填标题');
            } finally {
              btn.disabled = false;
              btn.textContent = '添加视频';
            }
          }

          videos.push({ title: title, url: url, cover: cover });
          urlInput.value = '';
          titleInput.value = '';
          paintVideos();
        });

        var coverCombo = mediaCombo(media, cover, function (path) {
          cover = path;
          root.querySelector('#fCoverImg').src = '/' + path;
        });
        root.querySelector('#fCoverCombo').appendChild(coverCombo);

        var imgCombo = mediaCombo(media, media[0] ? media[0].path : '', null);
        root.querySelector('#fImgCombo').appendChild(imgCombo);

        root.querySelector('#fCoverPick').addEventListener('click', function () {
          pickMedia('选择封面图', function (path) {
            cover = path;
            root.querySelector('#fCoverImg').src = '/' + path;
            root.querySelector('#fCoverCombo').innerHTML = '';
            coverCombo = mediaCombo(media, path, function (p2) {
              cover = p2;
              root.querySelector('#fCoverImg').src = '/' + p2;
            });
            root.querySelector('#fCoverCombo').appendChild(coverCombo);
          });
        });
        root.querySelector('#fImgAdd').addEventListener('click', function () {
          var v = imgCombo.getValue();
          if (v && images.indexOf(v) < 0) { images.push(v); paintGallery(); }
        });

        root.querySelector('#pSave').addEventListener('click', async function () {
          var payload = {
            title: root.querySelector('#fTitle').value.trim(),
            categoryId: catId('product', root.querySelector('#fCat').value),
            price: Number(root.querySelector('#fPrice').value) || 0,
            limit_cn: Number(root.querySelector('#fLimitCn').value) || null,
            limit_intl: Number(root.querySelector('#fLimitIntl').value) || null,
            sort: Number(root.querySelector('#fSort').value) || 0,
            status: Number(root.querySelector('#fStatus').value),
            cover: cover,
            images: images,
            videos: videos,
            detail: editor.getHTML(),
            unit: '吨'
          };
          if (!payload.title) return toast('请填写产品名称');
          try {
            if (isNew) await API.post('/admin/products', payload);
            else await API.put('/admin/products/' + data.id, payload);
            closeModal(); toast('已保存'); route();
          } catch (e) { toast(e.message); }
        });
      }
    });
  }

  /* ================= 用户 ================= */
  TITLES.users = '用户管理';
  var userState = { page: 1, keyword: '', filter: '', sel: {}, range: '7d' };

  VIEWS.users = async function (root) {
    var stats = await API.get('/admin/stats/users?range=' + userState.range);
    var qs = '?page=' + userState.page + '&pageSize=8'
      + (userState.filter ? '&status=' + userState.filter : '')
      + (userState.keyword ? '&keyword=' + encodeURIComponent(userState.keyword) : '');
    var d = await API.get('/admin/users' + qs);

    var actName = ['沉睡', '低活跃', '中活跃', '高活跃'];
    var actColor = ['gray', 'orange', 'blue', 'green'];

    var rows = d.list.map(function (u) {
      var ban = '';
      if (u.status === 0) {
        ban = u.ban_type === 'temp'
          ? '<span class="a-badge orange">限时至 ' + esc(u.ban_until) + '</span>'
          : '<span class="a-badge red">永久限单</span>';
      } else {
        ban = '<span class="a-badge green">正常</span>';
      }
      return '<tr>'
        + '<td><input type="checkbox" class="u-check" data-id="' + u.id + '"' + (userState.sel[u.id] ? ' checked' : '') + '></td>'
        + '<td><a href="javascript:void(0)" data-uview="' + u.id + '" style="color:#4f46e5;font-weight:600;">' + esc(u.nickname) + '</a></td>'
        + '<td>' + esc(u.phone || '—') + '</td>'
        + '<td>' + esc(u.company || '—') + '</td>'
        + '<td>' + esc(u.region || '—') + '</td>'
        + '<td>' + ban + '</td>'
        + '<td><span class="a-badge ' + actColor[u.activity] + '">' + actName[u.activity] + '</span></td>'
        + '<td>' + u.orders_count + '</td>'
        + '<td>' + money(u.total_amount) + '</td>'
        + '<td>' + esc(u.last_login_at || '—') + '</td>'
        + '<td class="u-note' + (u.admin_note ? '' : ' is-empty') + '" data-note="' + u.id + '" title="' + esc(u.admin_note || '点击添加备注') + '">'
        + (u.admin_note ? esc(u.admin_note) : '添加备注') + '</td>'
        + '<td><button class="a-btn a-btn-sm a-btn-read" data-uview="' + u.id + '">详情</button> '
        + (u.status
            ? '<button class="a-btn a-btn-sm" data-ban="' + u.id + '" title="限制下单">限制</button>'
            : '<button class="a-btn a-btn-sm" data-unban="' + u.id + '" title="解除限制">解除</button>')
        + ' <button class="a-btn a-btn-sm a-btn-danger" data-deluser="' + u.id + '">删除</button></td>'
        + '</tr>';
    }).join('');

    var maxAmount = stats.topSpenders[0] ? stats.topSpenders[0].total_amount || 1 : 1;

    root.innerHTML =
      '<div class="a-grid a-grid-3">'
      + '<div class="a-card"><div class="a-card-head"><h2>新增用户趋势</h2>' + segHtml(userState.range, 'user') + '</div><canvas class="a-chart" id="uBars" style="height:170px;"></canvas></div>'
      + '<div class="a-card"><h2>活跃度分布</h2><canvas class="a-chart" id="uDonut" style="height:170px;"></canvas>'
      + legend([
          { name: '高活跃', value: stats.activity[0].value, color: '#10b981' },
          { name: '中活跃', value: stats.activity[1].value, color: '#3b82f6' },
          { name: '低活跃', value: stats.activity[2].value, color: '#f59e0b' },
          { name: '沉睡', value: stats.activity[3].value, color: '#cbd5e1' }
        ]) + '</div>'
      + '<div class="a-card"><h2>消费 TOP5</h2>' + stats.topSpenders.map(function (u) {
          return '<div class="a-bar-row"><span class="a-bar-name">' + esc(u.nickname) + '</span>'
            + '<span class="a-bar-track"><i style="width:' + Math.max(6, u.total_amount / maxAmount * 100) + '%"></i></span>'
            + '<span class="a-bar-val">' + money(u.total_amount) + '</span></div>';
        }).join('') + '</div>'
      + '</div>'
      + '<div class="a-card" style="margin-top:18px;">'
      + '<div class="a-toolbar">'
      + '<input class="a-input search" id="uKw" placeholder="昵称 / 手机 / 公司" value="' + esc(userState.keyword) + '">'
      + '<select class="a-select" id="uFilter"><option value="">全部用户</option>'
      + '<option value="active"' + (userState.filter === 'active' ? ' selected' : '') + '>正常</option>'
      + '<option value="banned"' + (userState.filter === 'banned' ? ' selected' : '') + '>已限单</option></select>'
      + '<span class="spacer"></span>'
      + '<button class="a-btn a-btn-read" id="uExport">导出 CSV</button>'
      + '<button class="a-btn" id="uBan">批量限制下单</button>'
      + '<button class="a-btn" id="uUnban">批量解除限制</button>'
      + '<button class="a-btn a-btn-danger" id="uDel">批量删除</button>'
      + '</div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th style="width:34px;"><input type="checkbox" id="uAll"></th>'
      + '<th>昵称</th><th>手机号</th><th>公司</th><th>地区</th><th>状态</th><th>活跃度</th><th>订单</th><th>消费</th><th>最后登录</th><th>备注<span class="a-th-sub">仅后台</span></th><th>操作</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="12"><div class="a-empty">没有匹配的用户</div></td></tr>') + '</tbody></table></div>'
      + pager(d.total, d.page, d.pageSize) + '</div>';

    drawBars(root.querySelector('#uBars'), stats.trend, 'count', 'date', '#4f46e5');
    drawDonut(root.querySelector('#uDonut'), [
      { value: stats.activity[0].value, color: '#10b981' },
      { value: stats.activity[1].value, color: '#3b82f6' },
      { value: stats.activity[2].value, color: '#f59e0b' },
      { value: stats.activity[3].value, color: '#cbd5e1' }
    ], String(stats.activity.reduce(function (a, b) { return a + b.value; }, 0)), '用户');
    bindSeg(root, 'user', function (r) { userState.range = r; route(); });

    root.querySelector('#uKw').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { userState.keyword = e.target.value.trim(); userState.page = 1; route(); }
    });
    root.querySelector('#uFilter').addEventListener('change', function (e) {
      userState.filter = e.target.value; userState.page = 1; route();
    });
    bindPager(root, function (p) { userState.page = p; route(); });
    root.querySelectorAll('.u-check').forEach(function (c) {
      c.addEventListener('change', function () { userState.sel[c.dataset.id] = c.checked; });
    });
    var all = root.querySelector('#uAll');
    if (all) all.addEventListener('change', function () {
      d.list.forEach(function (u) { userState.sel[u.id] = all.checked; });
      route();
    });

    root.querySelectorAll('[data-uview]').forEach(function (b) {
      b.addEventListener('click', function () { viewUser(Number(b.dataset.uview)); });
    });
    root.querySelectorAll('[data-note]').forEach(function (td) {
      td.addEventListener('click', function () { editNote(Number(td.dataset.note), d.list); });
    });

    root.querySelector('#uExport').addEventListener('click', function () {
      var csv = '昵称,手机号,公司,地区,状态,订单数,消费额,最后登录,备注\n' + d.list.map(function (u) {
        return [u.nickname, u.phone, u.company, u.region, u.status ? '正常' : '限单', u.orders_count, u.total_amount, u.last_login_at, u.admin_note || ''].join(',');
      }).join('\n');
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'users.csv';
      a.click();
    });

    function ids() { return Object.keys(userState.sel).filter(function (k) { return userState.sel[k]; }).map(Number); }

    root.querySelector('#uBan').addEventListener('click', function () { askBan(ids()); });
    root.querySelector('#uUnban').addEventListener('click', function () {
      var list = ids();
      if (!list.length) return toast('请先勾选用户');
      API.post('/admin/users/batch-unban', { ids: list }).then(function () {
        userState.sel = {}; toast('已解除限制'); route();
      }).catch(function (e) { toast(e.message); });
    });
    root.querySelector('#uDel').addEventListener('click', function () {
      var list = ids();
      if (!list.length) return toast('请先勾选用户');
      confirmBox('删除 ' + list.length + ' 个用户不可恢复，确定？', function () {
        API.post('/admin/users/batch-delete', { ids: list }).then(function () {
          userState.sel = {}; toast('已删除'); route();
        }).catch(function (e) { toast(e.message); });
      });
    });

    root.querySelectorAll('[data-ban]').forEach(function (b) {
      b.addEventListener('click', function () {
        openModal({
          title: '限制下单', width: 520,
          body: '<p style="margin:0 0 14px;color:#4a5565;">限制后仍可登录、浏览、预约，只是无法提交订单。</p>'
            + '<div class="a-ban-opts">'
            + '<label class="a-ban-opt is-active"><input type="radio" name="banType" value="permanent" checked><div><strong>永久封禁</strong><span>需手动解除</span></div></label>'
            + '<label class="a-ban-opt"><input type="radio" name="banType" value="temp"><div><strong>暂时封禁 7 天</strong><span>到期自动恢复</span></div></label>'
            + '</div>'
            + '<div class="a-form-row" style="margin-top:14px;"><label>原因（会展示给用户）</label><input id="banReason" placeholder="例如：恶意刷单"></div>',
          foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-danger" id="banOk">确认限制</button>',
          onMount: function (r) {
            r.querySelectorAll('.a-ban-opt input').forEach(function (input) {
              input.addEventListener('change', function () {
                r.querySelectorAll('.a-ban-opt').forEach(function (o) { o.classList.toggle('is-active', o.querySelector('input').checked); });
              });
            });
            r.querySelector('#banOk').addEventListener('click', function () {
              var type = r.querySelector('input[name="banType"]:checked').value;
              API.put('/admin/users/' + b.dataset.ban + '/ban', { type: type, days: 7, reason: r.querySelector('#banReason').value.trim() || '违反平台规则' })
                .then(function () { closeModal(); toast('已限制'); route(); })
                .catch(function (e) { toast(e.message); });
            });
          }
        });
      });
    });
    root.querySelectorAll('[data-unban]').forEach(function (b) {
      b.addEventListener('click', function () {
        API.put('/admin/users/' + b.dataset.unban + '/unban').then(function () { toast('已解除'); route(); }).catch(function (e) { toast(e.message); });
      });
    });
    root.querySelectorAll('[data-deluser]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('删除用户不可恢复，确定？', function () {
          API.del('/admin/users/' + b.dataset.deluser).then(function () { toast('已删除'); route(); }).catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  async function viewUser(id) {
    var u = await API.get('/admin/users/' + id);
    function badge(v) { return v ? '<span class="a-badge green">已绑定</span>' : '<span class="a-badge gray">未绑定</span>'; }

    openModal({
      title: '用户详情 · ' + u.nickname, width: 680,
      body: '<div class="a-user-head"><span class="a-avatar" style="width:46px;height:46px;font-size:18px;">' + esc(u.nickname.slice(0, 1)) + '</span>'
        + '<div><strong style="font-size:15px;">' + esc(u.nickname) + '</strong>'
        + '<div style="color:#6b7280;font-size:12.5px;">@' + esc(u.username) + ' · 注册于 ' + esc(String(u.created_at).slice(0, 10)) + '</div></div>'
        + '<span style="margin-left:auto;">' + (u.status ? '<span class="a-badge green">正常</span>' : '<span class="a-badge orange">已限单</span>') + '</span></div>'
        + '<h4 class="a-sub-title">绑定账号</h4><div class="a-bind-list">'
        + '<div class="a-bind"><span class="a-bind-ico">📱</span><div><label>手机号</label><span>' + esc(u.phone || '—') + '</span></div>' + badge(!!u.phone) + '</div>'
        + '<div class="a-bind"><span class="a-bind-ico">✉</span><div><label>邮箱</label><span>' + esc(u.email || '—') + '</span></div>' + badge(!!u.email) + '</div>'
        + '<div class="a-bind"><span class="a-bind-ico">W</span><div><label>微信</label><span>' + esc(u.wechat || '—') + '</span></div>' + badge(!!u.wechat) + '</div>'
        + '<div class="a-bind"><span class="a-bind-ico">G</span><div><label>Google</label><span>' + (u.google_id ? '已授权' : '—') + '</span></div>' + badge(!!u.google_id) + '</div>'
        + '<div class="a-bind"><span class="a-bind-ico">f</span><div><label>Facebook</label><span>' + (u.facebook_id || '—') + '</span></div>' + badge(!!u.facebook_id) + '</div>'
        + '</div>'
        + '<h4 class="a-sub-title">交易与活跃</h4><div class="a-detail-grid">'
        + '<div><label>公司</label><div>' + esc(u.company || '—') + '</div></div>'
        + '<div><label>地区</label><div>' + esc(u.region || '—') + '</div></div>'
        + '<div><label>订单数</label><div>' + u.orders_count + '</div></div>'
        + '<div><label>累计消费</label><div>' + money(u.total_amount) + '</div></div>'
        + '<div><label>登录次数</label><div>' + u.login_count + '</div></div>'
        + '<div><label>最后登录</label><div>' + esc(u.last_login_at || '—') + '</div></div>'
        + '</div>'
        + (u.admin ? '<div style="margin-top:12px;color:#4f46e5;font-size:12.5px;">该用户是后台管理员（等级 ' + u.admin.level_id + '）</div>' : '')
        + '<h4 class="a-sub-title">后台备注<span class="a-th-sub">仅后台可见</span></h4>'
        + '<textarea id="udNote" class="a-note-input" maxlength="200" placeholder="例如：老客户，月结；对接人是财务李经理">' + esc(u.admin_note || '') + '</textarea>'
        + '<div style="text-align:right;margin-top:8px;"><button class="a-btn a-btn-sm a-btn-primary" id="udSave">保存备注</button></div>',
      onMount: function (root) {
        root.querySelector('#udSave').addEventListener('click', function () {
          API.put('/admin/users/' + u.id, { admin_note: root.querySelector('#udNote').value.trim() })
            .then(function () { toast('备注已保存'); closeModal(); route(); })
            .catch(function (e) { toast(e.message); });
        });
      }
    });
  }

  function editNote(id, list) {
    var u = list.filter(function (x) { return x.id === id; })[0];
    if (!u) return;
    openModal({
      title: '备注 · ' + u.nickname, width: 480,
      body: '<p style="margin:0 0 12px;color:#6b7280;font-size:12.5px;">该备注只在后台可见，前台用户看不到。</p>'
        + '<div class="a-form-row"><textarea id="ntInput" maxlength="200">' + esc(u.admin_note || '') + '</textarea></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="ntSave">保存</button>',
      onMount: function (root) {
        root.querySelector('#ntSave').addEventListener('click', function () {
          API.put('/admin/users/' + id, { admin_note: root.querySelector('#ntInput').value.trim() })
            .then(function () { closeModal(); toast('已保存'); route(); })
            .catch(function (e) { toast(e.message); });
        });
      }
    });
  }

  function askBan(ids) {
    if (!ids.length) return toast('请先勾选用户');
    openModal({
      title: '限制下单', width: 520,
      body: '<p style="margin:0 0 14px;color:#4a5565;">将对 <b>' + ids.length + '</b> 个用户限制下单。</p>'
        + '<div class="a-ban-opts">'
        + '<label class="a-ban-opt is-active"><input type="radio" name="banType" value="permanent" checked><div><strong>永久封禁</strong><span>需手动解除</span></div></label>'
        + '<label class="a-ban-opt"><input type="radio" name="banType" value="temp"><div><strong>暂时封禁 7 天</strong><span>到期自动恢复</span></div></label></div>'
        + '<div class="a-form-row" style="margin-top:14px;"><label>原因</label><input id="banReason" placeholder="例如：恶意刷单"></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-danger" id="banOk">确认限制</button>',
      onMount: function (root) {
        root.querySelectorAll('.a-ban-opt input').forEach(function (input) {
          input.addEventListener('change', function () {
            root.querySelectorAll('.a-ban-opt').forEach(function (o) { o.classList.toggle('is-active', o.querySelector('input').checked); });
          });
        });
        root.querySelector('#banOk').addEventListener('click', function () {
          var type = root.querySelector('input[name="banType"]:checked').value;
          API.post('/admin/users/batch-ban', { ids: ids, type: type, days: 7, reason: root.querySelector('#banReason').value.trim() || '违反平台规则' })
            .then(function () { closeModal(); userState.sel = {}; toast('已限制'); route(); })
            .catch(function (e) { toast(e.message); });
        });
      }
    });
  }

  /* ================= 新闻 ================= */
  TITLES.news = '新闻管理';
  var newsCat = '';

  VIEWS.news = async function (root) {
    await loadCats();
    var d = await API.get('/admin/news?pageSize=100' + (newsCat ? '&category=' + encodeURIComponent(newsCat) : ''));
    var rows = d.list.map(function (n) {
      return '<tr><td class="wrap" style="max-width:420px;">' + esc(n.title) + '</td>'
        + '<td>' + esc(n.category || '—') + '</td>'
        + '<td>' + (n.status ? '<span class="a-badge green">已发布</span>' : '<span class="a-badge gray">草稿</span>') + '</td>'
        + '<td>' + (n.is_top ? '是' : '—') + '</td><td>' + n.views + '</td><td>' + esc(n.published_at || '') + '</td>'
        + '<td><button class="a-btn a-btn-sm" data-nedit="' + n.id + '">编辑</button> '
        + '<button class="a-btn a-btn-sm a-btn-danger" data-ndel="' + n.id + '">删除</button></td></tr>';
    }).join('');

    root.innerHTML = '<div class="a-card">'
      + '<div class="a-toolbar">' + catFilter('nCatFilter', 'news', newsCat)
      + '<span style="color:#6b7280;font-size:12.5px;">共 ' + d.total + ' 篇</span>'
      + '<span class="spacer"></span><button class="a-btn a-btn-primary" id="nAdd">+ 写文章</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th>标题</th><th>分类</th><th>状态</th><th>置顶</th><th>浏览</th><th>日期</th><th>操作</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="7"><div class="a-empty">还没有文章</div></td></tr>') + '</tbody></table></div></div>';

    bindCatFilter(root, 'nCatFilter', 'news', function () { return newsCat; }, function (v) { newsCat = v; }, route);
    root.querySelector('#nAdd').addEventListener('click', function () { editNews(null); });
    root.querySelectorAll('[data-nedit]').forEach(function (b) {
      b.addEventListener('click', async function () {
        try { editNews(await API.get('/admin/news/' + b.dataset.nedit)); } catch (e) { toast(e.message); }
      });
    });
    root.querySelectorAll('[data-ndel]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('确定删除这篇文章？', function () {
          API.del('/admin/news/' + b.dataset.ndel).then(function () { toast('已删除'); route(); }).catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  function editNews(n) {
    var isNew = !n;
    var data = n || { title: '', category: newsCat, status: 1, is_top: 0, published_at: new Date().toISOString().slice(0, 10), content: '' };

    openModal({
      title: isNew ? '写文章' : '编辑文章', width: 900,
      body: '<div class="a-form-row"><label>标题</label><input id="nTitle" value="' + esc(data.title) + '" placeholder="输入文章标题"></div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>分类</label>' + catField('nCat', 'news', data.category) + '</div>'
        + '<div class="a-form-row"><label>日期</label><input id="nDate" type="date" value="' + esc(data.published_at || '') + '"></div>'
        + '</div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>来源 / 作者 <span class="a-th-sub">转载时填原文出处</span></label><input id="nSource" value="' + esc(data.source || '') + '" placeholder="例如：天眼查"></div>'
        + '<div class="a-form-row"><label>原文链接</label><input id="nSourceUrl" value="' + esc(data.source_url || '') + '" placeholder="https://..."></div>'
        + '</div>'
        + '<div class="a-form-row"><label>正文</label><div id="nEditor"></div></div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>状态</label><select id="nStatus"><option value="1"' + (data.status ? ' selected' : '') + '>发布</option><option value="0"' + (!data.status ? ' selected' : '') + '>草稿</option></select></div>'
        + '<div class="a-form-row"><label>置顶</label><select id="nTop"><option value="0"' + (!data.is_top ? ' selected' : '') + '>否</option><option value="1"' + (data.is_top ? ' selected' : '') + '>是</option></select></div>'
        + '</div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="nSave">保存文章</button>',
      onMount: function (root) {
        var editor = mountEditor(root.querySelector('#nEditor'), data.content || '');
        bindCatFields(root);
        root.querySelector('#nSave').addEventListener('click', function () {
          var payload = {
            title: root.querySelector('#nTitle').value.trim(),
            categoryId: catId('news', root.querySelector('#nCat').value),
            published_at: root.querySelector('#nDate').value,
            status: Number(root.querySelector('#nStatus').value),
            is_top: Number(root.querySelector('#nTop').value),
            source: root.querySelector('#nSource').value.trim(),
            source_url: root.querySelector('#nSourceUrl').value.trim(),
            content: editor.getHTML()
          };
          if (!payload.title) return toast('请填写标题');
          var req = isNew ? API.post('/admin/news', payload) : API.put('/admin/news/' + data.id, payload);
          req.then(function () { closeModal(); toast('已保存'); route(); }).catch(function (e) { toast(e.message); });
        });
      }
    });
  }

  /* ================= 案例 ================= */
  TITLES.cases = '案例管理';
  var caseCat = '';

  VIEWS.cases = async function (root) {
    await loadCats();
    var d = await API.get('/admin/cases?pageSize=100' + (caseCat ? '&category=' + encodeURIComponent(caseCat) : ''));
    var rows = d.list.map(function (c) {
      return '<tr><td>' + (c.cover ? '<img class="thumb" src="/' + esc(c.cover) + '" alt="">' : '—') + '</td>'
        + '<td>' + esc(c.title) + '</td><td>' + esc(c.client || '—') + '</td><td>' + esc(c.category || '—') + '</td>'
        + '<td>' + (c.status ? '<span class="a-badge green">展示中</span>' : '<span class="a-badge gray">隐藏</span>') + '</td>'
        + '<td>' + c.views + '</td>'
        + '<td><button class="a-btn a-btn-sm" data-cedit="' + c.id + '">编辑</button> '
        + '<button class="a-btn a-btn-sm a-btn-danger" data-cdel="' + c.id + '">删除</button></td></tr>';
    }).join('');

    root.innerHTML = '<div class="a-card"><div class="a-toolbar">' + catFilter('cCatFilter', 'cases', caseCat)
      + '<span style="color:#6b7280;font-size:12.5px;">共 ' + d.total + ' 个案例</span>'
      + '<span class="spacer"></span><button class="a-btn a-btn-primary" id="cAdd">+ 新增案例</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr><th>封面</th><th>标题</th><th>客户</th><th>行业</th><th>状态</th><th>浏览</th><th>操作</th></tr></thead>'
      + '<tbody>' + (rows || '<tr><td colspan="7"><div class="a-empty">还没有案例</div></td></tr>') + '</tbody></table></div></div>';

    bindCatFilter(root, 'cCatFilter', 'cases', function () { return caseCat; }, function (v) { caseCat = v; }, route);
    root.querySelector('#cAdd').addEventListener('click', function () { editCase(null); });
    root.querySelectorAll('[data-cedit]').forEach(function (b) {
      b.addEventListener('click', function () {
        var item = d.list.filter(function (x) { return String(x.id) === b.dataset.cedit; })[0];
        editCase(item);
      });
    });
    root.querySelectorAll('[data-cdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('确定删除该案例？', function () {
          API.del('/admin/cases/' + b.dataset.cdel).then(function () { toast('已删除'); route(); }).catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  async function editCase(c) {
    var isNew = !c;
    var data = c || { title: '', client: '', category: caseCat, status: 1, cover: '' };
    var media = await API.get('/admin/media');

    openModal({
      title: isNew ? '新增案例' : '编辑案例', width: 680,
      body: '<div class="a-form-row"><label>标题</label><input id="csTitle" value="' + esc(data.title) + '"></div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>客户</label><input id="csClient" value="' + esc(data.client || '') + '"></div>'
        + '<div class="a-form-row"><label>行业</label>' + catField('csCat', 'cases', data.category) + '</div>'
        + '</div>'
        + '<div class="a-form-row"><label>封面</label><div class="a-cover-row">'
        + '<img id="csImg" src="/' + esc(data.cover || (media[0] ? media[0].path : '')) + '" alt="">'
        + '<select id="csCover" class="a-select" style="flex:1;">' + media.map(function (m) {
            return '<option value="' + esc(m.path) + '"' + (m.path === data.cover ? ' selected' : '') + '>' + esc(m.name) + '</option>';
          }).join('') + '</select></div></div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>摘要</label><input id="csSummary" value="' + esc(data.summary || '') + '"></div>'
        + '<div class="a-form-row"><label>排序</label><input id="csSort" type="number" value="' + (data.sort || 0) + '"></div>'
        + '</div>'
        + '<div class="a-form-row"><label>状态</label><select id="csStatus"><option value="1"' + (data.status ? ' selected' : '') + '>展示</option><option value="0"' + (!data.status ? ' selected' : '') + '>隐藏</option></select></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="csSave">保存</button>',
      onMount: function (root) {
        bindCatFields(root);
        root.querySelector('#csCover').addEventListener('change', function (e) { root.querySelector('#csImg').src = '/' + e.target.value; });
        root.querySelector('#csSave').addEventListener('click', function () {
          var payload = {
            title: root.querySelector('#csTitle').value.trim(),
            client: root.querySelector('#csClient').value.trim(),
            categoryId: catId('cases', root.querySelector('#csCat').value),
            cover: root.querySelector('#csCover').value,
            summary: root.querySelector('#csSummary').value.trim(),
            sort: Number(root.querySelector('#csSort').value) || 0,
            status: Number(root.querySelector('#csStatus').value)
          };
          if (!payload.title) return toast('请填写标题');
          var req = isNew ? API.post('/admin/cases', payload) : API.put('/admin/cases/' + data.id, payload);
          req.then(function () { closeModal(); toast('已保存'); route(); }).catch(function (e) { toast(e.message); });
        });
      }
    });
  }

  /* ================= 轮播 ================= */
  TITLES.banners = '轮播管理';
  var bannerPos = '';

  VIEWS.banners = async function (root) {
    await loadCats();
    var list = await API.get('/admin/banners' + (bannerPos ? '?position=' + encodeURIComponent(bannerPos) : ''));
    var rows = list.map(function (b) {
      return '<tr><td><img class="thumb" src="/' + esc(b.image) + '" alt=""></td>'
        + '<td>' + esc(b.title) + '</td><td>' + esc(b.position) + '</td><td>' + esc(b.link || '—') + '</td>'
        + '<td>' + b.sort + '</td>'
        + '<td>' + (b.active ? '<span class="a-badge green">启用</span>' : '<span class="a-badge gray">停用</span>') + '</td>'
        + '<td><button class="a-btn a-btn-sm" data-bedit="' + b.id + '">编辑</button> '
        + '<button class="a-btn a-btn-sm a-btn-danger" data-bdel="' + b.id + '">删除</button></td></tr>';
    }).join('');

    root.innerHTML = '<div class="a-card"><div class="a-toolbar">' + catFilter('bCatFilter', 'banners', bannerPos)
      + '<span style="color:#6b7280;font-size:12.5px;">共 ' + list.length + ' 条</span><span class="spacer"></span>'
      + '<button class="a-btn a-btn-primary" id="bAdd">+ 新增轮播</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr><th>图</th><th>标题</th><th>位置</th><th>链接</th><th>排序</th><th>状态</th><th>操作</th></tr></thead>'
      + '<tbody>' + (rows || '<tr><td colspan="7"><div class="a-empty">还没有轮播</div></td></tr>') + '</tbody></table></div></div>';

    bindCatFilter(root, 'bCatFilter', 'banners', function () { return bannerPos; }, function (v) { bannerPos = v; }, route);
    root.querySelector('#bAdd').addEventListener('click', function () { editBanner(null); });
    root.querySelectorAll('[data-bedit]').forEach(function (b) {
      b.addEventListener('click', function () {
        editBanner(list.filter(function (x) { return String(x.id) === b.dataset.bedit; })[0]);
      });
    });
    root.querySelectorAll('[data-bdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('确定删除该轮播？', function () {
          API.del('/admin/banners/' + b.dataset.bdel).then(function () { toast('已删除'); route(); }).catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  async function editBanner(b) {
    var isNew = !b;
    var data = b || { title: '', position: bannerPos || '首页首屏', image: '', link: '', sort: 0, active: 1 };
    var media = await API.get('/admin/media');

    openModal({
      title: isNew ? '新增轮播' : '编辑轮播', width: 620,
      body: '<div class="a-form-row"><label>标题</label><input id="bTitle" value="' + esc(data.title) + '"></div>'
        + '<div class="a-form-row"><label>图片</label><div class="a-cover-row">'
        + '<img id="bImg" src="/' + esc(data.image || (media[0] ? media[0].path : '')) + '" alt="">'
        + '<select id="bImage" class="a-select" style="flex:1;">' + media.map(function (m) {
            return '<option value="' + esc(m.path) + '"' + (m.path === data.image ? ' selected' : '') + '>' + esc(m.name) + '</option>';
          }).join('') + '</select></div></div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>位置</label>' + catField('bPos', 'banners', data.position) + '</div>'
        + '<div class="a-form-row"><label>排序</label><input id="bSort" type="number" value="' + data.sort + '"></div>'
        + '</div>'
        + '<div class="a-form-row"><label>链接</label><input id="bLink" value="' + esc(data.link || '') + '"></div>'
        + '<div class="a-form-row"><label>状态</label><select id="bActive"><option value="1"' + (data.active ? ' selected' : '') + '>启用</option><option value="0"' + (!data.active ? ' selected' : '') + '>停用</option></select></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="bSave">保存</button>',
      onMount: function (root) {
        bindCatFields(root);
        root.querySelector('#bImage').addEventListener('change', function (e) { root.querySelector('#bImg').src = '/' + e.target.value; });
        root.querySelector('#bSave').addEventListener('click', function () {
          var payload = {
            title: root.querySelector('#bTitle').value.trim(),
            image: root.querySelector('#bImage').value,
            position: root.querySelector('#bPos').value,
            link: root.querySelector('#bLink').value.trim(),
            sort: Number(root.querySelector('#bSort').value) || 0,
            active: Number(root.querySelector('#bActive').value)
          };
          if (!payload.image) return toast('请选择图片');
          var req = isNew ? API.post('/admin/banners', payload) : API.put('/admin/banners/' + data.id, payload);
          req.then(function () { closeModal(); toast('已保存'); route(); }).catch(function (e) { toast(e.message); });
        });
      }
    });
  }

  /* ================= 媒体库 ================= */
  TITLES.media = '媒体库';

  var mediaState = { folder: '', keyword: '', sel: {} };

  VIEWS.media = async function (root) {
    var canWrite = state.me.canWrite;
    var canDelete = state.me.canDelete;

    root.innerHTML =
      '<div class="a-media-layout">'
      +   '<aside class="a-media-side">'
      +     '<div class="a-side-head"><h2>文件夹</h2>'
      +       (canWrite ? '<button type="button" class="a-side-add" id="fAdd" title="新建文件夹">＋</button>' : '')
      +     '</div>'
      +     '<div id="fList" class="a-folder-list"><div class="a-empty" style="padding:14px 0;font-size:12px;">加载中…</div></div>'
      + '<p class="a-side-tip">把图片拖到文件夹上即可归类</p>'
      +   '</aside>'
      +   '<div class="a-media-main">'
      +     '<div class="a-toolbar">'
      +       '<input class="a-input search" id="mKw" placeholder="搜索文件名…">'
      +       '<span class="spacer"></span>'
      +       '<span id="mCount" style="color:#6b7280;font-size:12.5px;"></span>'
      +     '</div>'
      +     '<div class="a-upload-zone" id="upZone">'
      +       '<input type="file" id="upInput" accept="image/*" multiple hidden>'
      +       '<div class="a-upload-ico">⬆</div>'
      +       '<div><strong>点击或拖拽上传</strong>，会存到当前文件夹</div>'
      +       '<div class="a-upload-tip">JPG / PNG / WebP / GIF，自动压缩到 900px 以内</div>'
      +     '</div>'
      +     '<div class="a-batchbar" id="mBatch" hidden>'
      +       '<span id="mSelCount">已选 0 项</span>'
      +       '<button type="button" class="a-btn a-btn-sm" id="mMoveBtn">移动到…</button>'
      +       (canDelete ? '<button type="button" class="a-btn a-btn-sm a-btn-danger" id="mDelBtn">删除</button>' : '')
      +       '<button type="button" class="a-btn a-btn-sm" id="mClearBtn">取消选择</button>'
      +     '</div>'
      +     '<div class="a-media" id="mGrid"></div>'
      +   '</div>'
      + '</div>';

    var folders = [];
    var total = 0;
    var uncat = 0;
    var list = [];

    /* ---------- 文件夹 ---------- */
    async function loadFolders() {
      var d = await API.get('/admin/media/folders');
      folders = d.folders;
      total = d.total;
      uncat = d.uncategorized;
      paintFolders();
    }

    function paintFolders() {
      var box = root.querySelector('#fList');
      var cur = mediaState.folder;

      var html = '<div class="a-folder' + (cur === '' ? ' is-active' : '') + '" data-folder="">'
        + '<span class="a-folder-name">全部文件</span>'
        + '<span class="a-folder-count">' + total + '</span></div>'
        + '<div class="a-folder' + (cur === 'none' ? ' is-active' : '') + '" data-folder="none">'
        + '<span class="a-folder-name">未分类</span>'
        + '<span class="a-folder-count">' + uncat + '</span></div>';

      if (folders.length) {
        html += '<div class="a-folder-split">分类</div>';
        html += folders.map(function (f) {
          return '<div class="a-folder' + (String(cur) === String(f.id) ? ' is-active' : '') + '" data-folder="' + f.id + '">'
            + '<span class="a-folder-name" title="' + esc(f.name) + '">' + esc(f.name) + '</span>'
            + '<span class="a-folder-count">' + f.count + '</span>'
            + (state.me.canWrite
                ? '<span class="a-folder-ops">'
                  + '<button type="button" data-frename="' + f.id + '" title="重命名">✎</button>'
                  + (state.me.canDelete ? '<button type="button" data-fdel="' + f.id + '" title="删除">×</button>' : '')
                  + '</span>'
                : '')
            + '</div>';
        }).join('');
      }

      box.innerHTML = html;

      box.querySelectorAll('[data-folder]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          if (e.target.closest('.a-folder-ops')) return;
          mediaState.folder = el.dataset.folder;
          mediaState.sel = {};
          paintFolders();
          loadMedia();
        });

        // 拖拽文件到文件夹 = 移动
        if (canWrite) {
          el.addEventListener('dragover', function (e) {
            e.preventDefault();
            el.classList.add('is-drop');
          });
          el.addEventListener('dragleave', function () { el.classList.remove('is-drop'); });
          el.addEventListener('drop', function (e) {
            e.preventDefault();
            el.classList.remove('is-drop');
            var id = e.dataTransfer.getData('text/plain');
            if (!id) return;
            var folderId = el.dataset.folder === '' ? null : (el.dataset.folder === 'none' ? null : Number(el.dataset.folder));
            API.put('/admin/media/' + id, { folderId: folderId })
              .then(function () { toast('已移动'); loadFolders(); loadMedia(); })
              .catch(function (err) { toast(err.message); });
          });
        }
      });

      box.querySelectorAll('[data-frename]').forEach(function (b) {
        b.addEventListener('click', function () {
          var f = folders.filter(function (x) { return String(x.id) === b.dataset.frename; })[0];
          var name = prompt('重命名文件夹', f.name);
          if (name === null) return;
          name = name.trim();
          if (!name || name === f.name) return;
          API.put('/admin/media/folders/' + f.id, { name: name })
            .then(function () { toast('已重命名'); loadFolders(); })
            .catch(function (e2) { toast(e2.message); });
        });
      });

      box.querySelectorAll('[data-fdel]').forEach(function (b) {
        b.addEventListener('click', function () {
          var f = folders.filter(function (x) { return String(x.id) === b.dataset.fdel; })[0];
          confirmBox('删除文件夹「' + f.name + '」？里面的 ' + f.count + ' 张图会移到「未分类」。', function () {
            API.del('/admin/media/folders/' + f.id)
              .then(function () {
                if (String(mediaState.folder) === String(f.id)) mediaState.folder = '';
                toast('已删除');
                loadFolders();
                loadMedia();
              })
              .catch(function (e2) { toast(e2.message); });
          });
        });
      });
    }

    /* ---------- 文件列表 ---------- */
    async function loadMedia() {
      var qs = '?keyword=' + encodeURIComponent(mediaState.keyword);
      if (mediaState.folder === 'none') qs += '&folder=none';
      else if (mediaState.folder !== '') qs += '&folder=' + mediaState.folder;

      list = await API.get('/admin/media' + qs);
      paintMedia();
    }

    function paintMedia() {
      var grid = root.querySelector('#mGrid');
      root.querySelector('#mCount').textContent = '共 ' + list.length + ' 个文件';

      if (!list.length) {
        grid.innerHTML = '<div class="a-empty" style="grid-column:1/-1;">这个文件夹还是空的，上传几张图试试</div>';
        return;
      }

      grid.innerHTML = list.map(function (m) {
        var picked = !!mediaState.sel[m.id];
        return '<div class="a-media-card' + (picked ? ' is-picked' : '') + '" data-id="' + m.id + '" draggable="' + (canWrite ? 'true' : 'false') + '">'
          + '<label class="a-media-check"><input type="checkbox" data-check="' + m.id + '"' + (picked ? ' checked' : '') + '></label>'
          + '<div class="a-media-thumb"><img src="/' + esc(m.path) + '" alt="' + esc(m.name) + '" loading="lazy"></div>'
          + '<div class="a-media-meta"><span title="' + esc(m.name) + '">' + esc(m.name) + '</span></div>'
          + '<div class="a-media-actions">'
          +   '<button type="button" data-copy="' + esc(m.path) + '" title="复制路径">复制</button>'
          +   '<button type="button" data-rename="' + m.id + '" title="重命名">改名</button>'
          +   (canDelete ? '<button type="button" class="danger" data-del="' + m.id + '" title="删除">删除</button>' : '')
          + '</div>'
          + '</div>';
      }).join('');

      grid.querySelectorAll('[data-check]').forEach(function (c) {
        c.addEventListener('change', function () {
          mediaState.sel[c.dataset.check] = c.checked;
          c.closest('.a-media-card').classList.toggle('is-picked', c.checked);
          paintBatch();
        });
      });

      grid.querySelectorAll('[data-copy]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy);
          toast('已复制图片路径');
        });
      });

      grid.querySelectorAll('[data-rename]').forEach(function (b) {
        b.addEventListener('click', function () {
          var m = list.filter(function (x) { return String(x.id) === b.dataset.rename; })[0];
          openModal({
            title: '重命名文件', width: 420,
            body: '<div class="a-form-row"><label>文件名</label><input id="mnInput" maxlength="120" value="' + esc(m.name) + '"></div>',
            foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="mnSave">保存</button>',
            onMount: function (r) {
              r.querySelector('#mnInput').focus();
              r.querySelector('#mnSave').addEventListener('click', function () {
                var v = r.querySelector('#mnInput').value.trim();
                if (!v) return toast('文件名不能为空');
                API.put('/admin/media/' + m.id, { name: v })
                  .then(function () { closeModal(); toast('已重命名'); loadMedia(); })
                  .catch(function (e2) { toast(e2.message); });
              });
            }
          });
        });
      });

      grid.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          confirmBox('确定删除这张图？', function () {
            API.del('/admin/media/' + b.dataset.del)
              .then(function () { toast('已删除'); loadFolders(); loadMedia(); })
              .catch(function (e2) { toast(e2.message); });
          });
        });
      });

      grid.querySelectorAll('.a-media-card').forEach(function (card) {
        if (!canWrite) return;
        card.addEventListener('dragstart', function (e) {
          e.dataTransfer.setData('text/plain', card.dataset.id);
          e.dataTransfer.effectAllowed = 'move';
          card.classList.add('is-dragging');
        });
        card.addEventListener('dragend', function () { card.classList.remove('is-dragging'); });
      });

      paintBatch();
    }

    function paintBatch() {
      var n = Object.keys(mediaState.sel).filter(function (k) { return mediaState.sel[k]; }).length;
      var bar = root.querySelector('#mBatch');
      if (!bar) return;
      bar.hidden = n === 0;
      root.querySelector('#mSelCount').textContent = '已选 ' + n + ' 项';
    }

    /* ---------- 新建文件夹 ---------- */
    var addBtn = root.querySelector('#fAdd');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openModal({
          title: '新建文件夹', width: 420,
          body: '<div class="a-form-row"><label>名称</label><input id="nfInput" maxlength="50" placeholder="例如：2026 展会"></div>',
          foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="nfSave">创建</button>',
          onMount: function (r) {
            r.querySelector('#nfInput').focus();
            r.querySelector('#nfSave').addEventListener('click', function () {
              var v = r.querySelector('#nfInput').value.trim();
              if (!v) return toast('请填写名称');
              API.post('/admin/media/folders', { name: v })
                .then(function (d) {
                  closeModal();
                  toast('已创建');
                  mediaState.folder = String(d.id);
                  loadFolders();
                  loadMedia();
                })
                .catch(function (e2) { toast(e2.message); });
            });
          }
        });
      });
    }

    /* ---------- 批量操作 ---------- */
    var moveBtn = root.querySelector('#mMoveBtn');
    if (moveBtn) {
      moveBtn.addEventListener('click', function () {
        var ids = Object.keys(mediaState.sel).filter(function (k) { return mediaState.sel[k]; }).map(Number);
        if (!ids.length) return toast('请先选择文件');
        openModal({
          title: '移动到文件夹', width: 440,
          body: '<div class="a-form-row"><label>目标文件夹</label><select id="mvSel">'
            + '<option value="">未分类</option>'
            + folders.map(function (f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('')
            + '</select></div><p style="font-size:12.5px;color:#6b7280;margin:8px 0 0;">共 ' + ids.length + ' 张图将被移动</p>',
          foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="mvSave">移动</button>',
          onMount: function (r) {
            r.querySelector('#mvSave').addEventListener('click', function () {
              var v = r.querySelector('#mvSel').value;
              API.post('/admin/media/batch', { ids: ids, folderId: v === '' ? null : Number(v) })
                .then(function () {
                  closeModal();
                  mediaState.sel = {};
                  toast('已移动');
                  loadFolders();
                  loadMedia();
                })
                .catch(function (e2) { toast(e2.message); });
            });
          }
        });
      });
    }

    var delBtn = root.querySelector('#mDelBtn');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        var ids = Object.keys(mediaState.sel).filter(function (k) { return mediaState.sel[k]; }).map(Number);
        if (!ids.length) return toast('请先选择文件');
        confirmBox('删除选中的 ' + ids.length + ' 张图？', function () {
          Promise.all(ids.map(function (id) { return API.del('/admin/media/' + id); }))
            .then(function () { mediaState.sel = {}; toast('已删除'); loadFolders(); loadMedia(); })
            .catch(function (e2) { toast(e2.message); });
        });
      });
    }

    root.querySelector('#mClearBtn').addEventListener('click', function () {
      mediaState.sel = {};
      paintMedia();
    });

    /* ---------- 搜索 + 上传 ---------- */
    var kw = root.querySelector('#mKw');
    var kwTimer = null;
    kw.value = mediaState.keyword;
    kw.addEventListener('input', function () {
      clearTimeout(kwTimer);
      kwTimer = setTimeout(function () {
        mediaState.keyword = kw.value.trim();
        loadMedia();
      }, 250);
    });

    var input = root.querySelector('#upInput');
    var zone = root.querySelector('#upZone');
    zone.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      uploadImages(input.files, function () { loadFolders(); loadMedia(); }, mediaState.folder === '' || mediaState.folder === 'none' ? null : Number(mediaState.folder));
    });
    ['dragover', 'dragenter'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('is-drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('is-drag'); });
    });
    zone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files.length) {
        uploadImages(e.dataTransfer.files, function () { loadFolders(); loadMedia(); },
          mediaState.folder === '' || mediaState.folder === 'none' ? null : Number(mediaState.folder));
      }
    });

    await loadFolders();
    await loadMedia();
  };


  /* ================= 预约 ================= */
  TITLES.appointments = '在线预约';

  var apptState = { sel: {} };

  VIEWS.appointments = async function (root) {
    var d = await API.get("/admin/appointments?pageSize=50");
    var st = ['待处理', '已联系', '已成交', '已关闭'];
    var badge = ['orange', 'blue', 'green', 'gray'];

    var rows = d.list.map(function (a) {
      return '<tr>'
        + '<td><input type="checkbox" class="appt-check" data-id="' + a.id + '"' + (apptState.sel[a.id] ? ' checked' : '') + '></td>'
        + '<td>' + (a.status === 0 ? '<span class="appt-new">新</span>' : '') + esc(a.name) + '</td>'
        + '<td>' + esc(a.phone) + '</td><td>' + esc(a.company || '—') + '</td>'
        + '<td class="wrap">' + esc(a.content || '') + '</td>'
        + '<td><span class="a-badge ' + badge[a.status] + '">' + st[a.status] + '</span></td>'
        + '<td>' + esc(a.source === 'contact' ? '联系我们' : '在线预约') + '</td><td>' + esc(a.created_at) + '</td>'
        + '<td>' + (a.status === 0 ? '<button class="a-btn a-btn-sm" data-appt="' + a.id + '">标记已联系</button> ' : '')
        + '<button class="a-btn a-btn-sm a-btn-danger" data-adel="' + a.id + '">删除</button></td></tr>';
    }).join('');

    var pending = d.list.filter(function (a) { return a.status === 0; }).length;

    root.innerHTML = '<div class="a-card"><div class="a-toolbar">'
      + '<span style="color:#6b7280;font-size:12.5px;">共 ' + d.total + ' 条，待处理 ' + pending + ' 条（已置顶）</span>'
      + '<span class="spacer"></span>'
      + '<button class="a-btn a-btn-danger" id="apptBatchDel">批量删除</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th style="width:34px;"><input type="checkbox" id="apptAll"></th>'
      + '<th>姓名</th><th>电话</th><th>公司</th><th>需求</th><th>状态</th><th>来源</th><th>提交时间</th><th>操作</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="9"><div class="a-empty">暂无预约</div></td></tr>') + '</tbody></table></div></div>';

    function selected() {
      return Object.keys(apptState.sel).filter(function (k) { return apptState.sel[k]; }).map(Number);
    }

    root.querySelectorAll(".appt-check").forEach(function (c) {
      c.addEventListener("change", function () { apptState.sel[c.dataset.id] = c.checked; });
    });

    var all = root.querySelector("#apptAll");
    if (all) all.addEventListener("change", function () {
      d.list.forEach(function (a) { apptState.sel[a.id] = all.checked; });
      route();
    });

    root.querySelector("#apptBatchDel").addEventListener("click", function () {
      var ids = selected();
      if (!ids.length) return toast("请先勾选要删除的预约");
      confirmBox("确定删除选中的 " + ids.length + " 条预约？", function () {
        API.post("/admin/appointments/batch-delete", { ids: ids })
          .then(function (r) { apptState.sel = {}; toast("已删除 " + r.deleted + " 条"); route(); })
          .catch(function (e) { toast(e.message); });
      });
    });

    root.querySelectorAll('[data-appt]').forEach(function (b) {
      b.addEventListener('click', function () {
        API.put('/admin/appointments/' + b.dataset.appt + '/status', { status: 1 })
          .then(function () { toast('已标记'); route(); }).catch(function (e) { toast(e.message); });
      });
    });
    root.querySelectorAll('[data-adel]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('删除该预约？', function () {
          API.del('/admin/appointments/' + b.dataset.adel).then(function () { toast('已删除'); route(); }).catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  /* ================= 联系通道 ================= */
  TITLES.contacts = '联系通道';

  VIEWS.contacts = async function (root) {
    var list = await API.get('/admin/contacts');

    function iconCell(c) {
      if (!c.icon) return '<span style="color:#c3c9d4;">—</span>';
      if (c.icon.indexOf('/') < 0) return '<span style="font-size:17px;">' + esc(c.icon) + '</span>';
      return '<img class="a-icon-thumb" src="/' + esc(c.icon) + '" alt="">';
    }

    var rows = list.map(function (c) {
      return '<tr><td>' + iconCell(c) + '</td><td>' + esc(c.title) + '</td><td>' + esc(c.type) + '</td><td>' + esc(c.channel_value) + '</td>'
        + '<td>' + (c.visible ? '<span class="a-badge green">显示</span>' : '<span class="a-badge gray">隐藏</span>') + '</td>'
        + '<td>' + c.sort + '</td>'
        + '<td><button class="a-btn a-btn-sm" data-cedit2="' + c.id + '">编辑</button> '
        + '<button class="a-btn a-btn-sm a-btn-danger" data-cdel2="' + c.id + '">删除</button></td></tr>';
    }).join('');

    root.innerHTML = '<div class="a-card"><div class="a-toolbar">'
      + '<span style="color:#6b7280;font-size:12.5px;">显示在前台「联系我们」页面，编辑时可更换图标</span>'
      + '<span class="spacer"></span><button class="a-btn a-btn-primary" id="chAdd">+ 新增通道</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr><th style="width:60px;">图标</th><th>名称</th><th>类型</th><th>内容</th><th>状态</th><th>排序</th><th>操作</th></tr></thead>'
      + '<tbody>' + (rows || '<tr><td colspan="7"><div class="a-empty">还没有通道</div></td></tr>') + '</tbody></table></div></div>';

    function form(c) {
      var types = ['phone', 'mobile', 'email', 'wechat', 'official', 'address', 'hours', 'fax', 'whatsapp'];
      var icon = c ? (c.icon || '') : '';

      openModal({
        title: c ? '编辑通道' : '新增通道',
        width: 560,
        body: '<div class="a-form-row"><label>名称</label><input id="chTitle" value="' + esc(c ? c.title : '') + '"></div>'
          + '<div class="a-form-cols">'
          + '<div class="a-form-row"><label>类型</label><select id="chType">' + types.map(function (t) {
              return '<option' + (c && c.type === t ? ' selected' : '') + '>' + t + '</option>';
            }).join('') + '</select></div>'
          + '<div class="a-form-row"><label>排序</label><input id="chSort" type="number" value="' + (c ? c.sort : 99) + '"></div>'
          + '</div>'
          + '<div class="a-form-row"><label>内容</label><input id="chValue" value="' + esc(c ? c.channel_value : '') + '"></div>'
          + '<div class="a-form-row"><label>图标</label><div class="a-icon-picker">'
          +   '<span class="a-icon-preview" id="chIconPreview"></span>'
          +   '<button type="button" class="a-btn a-btn-sm" id="chIconPick">选择图标</button>'
          +   '<button type="button" class="a-btn a-btn-sm" id="chIconClear">清除</button>'
          +   '<span class="a-icon-hint">也可直接用 emoji</span>'
          + '</div></div>'
          + '<div class="a-form-row"><label>是否显示</label><select id="chVisible"><option value="1"' + (!c || c.visible ? ' selected' : '') + '>显示</option><option value="0"' + (c && !c.visible ? ' selected' : '') + '>隐藏</option></select></div>',
        foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="chSave">保存</button>',
        onMount: function (root2) {
          var preview = root2.querySelector('#chIconPreview');

          function paintIcon() {
            if (!icon) {
              preview.innerHTML = '<span class="a-icon-empty">无</span>';
              return;
            }
            preview.innerHTML = icon.indexOf('/') < 0
              ? '<span style="font-size:20px;">' + esc(icon) + '</span>'
              : '<img src="/' + esc(icon) + '" alt="">';
          }
          paintIcon();

          root2.querySelector('#chIconPick').addEventListener('click', function () {
            pickIcon(icon, function (path) { icon = path; paintIcon(); });
          });
          root2.querySelector('#chIconClear').addEventListener('click', function () { icon = ''; paintIcon(); });

          root2.querySelector('#chSave').addEventListener('click', function () {
            var payload = {
              title: root2.querySelector('#chTitle').value.trim(),
              type: root2.querySelector('#chType').value,
              channel_value: root2.querySelector('#chValue').value.trim(),
              icon: icon,
              sort: Number(root2.querySelector('#chSort').value) || 0,
              visible: Number(root2.querySelector('#chVisible').value)
            };
            if (!payload.title || !payload.channel_value) return toast('名称和内容不能为空');
            var req = c ? API.put('/admin/contacts/' + c.id, payload) : API.post('/admin/contacts', payload);
            req.then(function () { closeModal(); toast('已保存'); route(); }).catch(function (e) { toast(e.message); });
          });
        }
      });
    }

    root.querySelector('#chAdd').addEventListener('click', function () { form(null); });
    root.querySelectorAll('[data-cedit2]').forEach(function (b) {
      b.addEventListener('click', function () {
        form(list.filter(function (x) { return String(x.id) === b.dataset.cedit2; })[0]);
      });
    });
    root.querySelectorAll('[data-cdel2]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('删除该通道？', function () {
          API.del('/admin/contacts/' + b.dataset.cdel2).then(function () { toast('已删除'); route(); }).catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  /* ================= 管理员 ================= */
  TITLES.admins = '管理员与权限';

  VIEWS.admins = async function (root) {
    var list = await API.get('/admin/admins');
    var levels = await API.get('/admin/levels');

    var rows = list.map(function (a) {
      return '<tr><td>' + esc(a.real_name) + '<br><small style="color:#9aa1ad;">@' + esc(a.username) + '</small></td>'
        + '<td>' + esc(a.phone || '—') + '</td>'
        + '<td><span class="a-badge blue">' + a.level_id + ' · ' + esc(a.level_name) + '</span></td>'
        + '<td>' + (a.status ? '<span class="a-badge green">正常</span>' : '<span class="a-badge red">禁用</span>') + '</td>'
        + '<td>' + esc(a.last_login_at || '—') + '</td><td>' + a.login_count + '</td>'
        + '<td><button class="a-btn a-btn-sm" data-alevel="' + a.id + '">改等级</button> '
        + '<button class="a-btn a-btn-sm ' + (a.status ? 'a-btn-danger' : '') + '" data-atoggle="' + a.id + '" data-status="' + a.status + '">' + (a.status ? '禁用' : '启用') + '</button></td></tr>';
    }).join('');

    var abilities = [
      ['浏览所有模块', true, true, true],
      ['新增 / 编辑', true, true, false],
      ['删除', true, false, false]
    ];

    root.innerHTML = '<div class="a-card">'
      + '<div class="a-toolbar"><span style="color:#6b7280;font-size:12.5px;">从用户中选择并赋予后台权限</span>'
      + '<span class="spacer"></span><button class="a-btn a-btn-primary" id="aAdd">+ 添加管理员</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th>管理员</th><th>手机号</th><th>等级</th><th>状态</th><th>最后登录</th><th>登录次数</th><th>操作</th>'
      + '</tr></thead><tbody>' + rows + '</tbody></table></div></div>'
      + '<div class="a-card"><h2>等级权限矩阵</h2><div style="overflow-x:auto;"><table class="a-matrix"><thead><tr><th>能力</th>'
      + levels.map(function (l) { return '<th>' + esc(l.name) + '</th>'; }).join('')
      + '</tr></thead><tbody>' + abilities.map(function (row) {
          return '<tr><td>' + row[0] + '</td>' + [1, 2, 3].map(function (i) {
            return '<td class="' + (row[i] ? 'yes' : 'no') + '">' + (row[i] ? '✓' : '·') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';

    root.querySelector('#aAdd').addEventListener('click', pickUserForAdmin);
    root.querySelectorAll('[data-alevel]').forEach(function (b) {
      b.addEventListener('click', function () {
        var item = list.filter(function (x) { return String(x.id) === b.dataset.alevel; })[0];
        openModal({
          title: '修改「' + item.real_name + '」等级', width: 460,
          body: '<div class="a-form-row"><label>等级</label><select id="lvSel">' + levels.map(function (l) {
            return '<option value="' + l.id + '"' + (l.id === item.level_id ? ' selected' : '') + '>' + esc(l.name) + '</option>';
          }).join('') + '</select></div>',
          foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="lvSave">保存</button>',
          onMount: function (r) {
            r.querySelector('#lvSave').addEventListener('click', function () {
              API.put('/admin/admins/' + item.id, { level: Number(r.querySelector('#lvSel').value) })
                .then(function () { closeModal(); toast('已保存'); route(); }).catch(function (e) { toast(e.message); });
            });
          }
        });
      });
    });
    root.querySelectorAll('[data-atoggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        API.put('/admin/admins/' + b.dataset.atoggle, { status: b.dataset.status === '1' ? 0 : 1 })
          .then(function () { toast('已更新'); route(); }).catch(function (e) { toast(e.message); });
      });
    });
  };

  async function pickUserForAdmin() {
    var users = await API.get('/admin/users?pageSize=100');
    var levels = await API.get('/admin/levels');
    var admins = await API.get('/admin/admins');
    var adminUserIds = admins.map(function (a) { return a.user_id; });

    var wrap = openPicker({
      title: '选择用户并赋予后台权限', width: 720,
      body: '<input class="a-input search" id="pkSearch" placeholder="搜索昵称 / 手机号 / 公司" style="width:100%;margin-bottom:12px;">'
        + '<div class="a-pick-list" id="pkList"></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="pkNext" disabled>下一步：设置等级</button>',
      onMount: function (root) {
        var chosen = null;
        function render(kw) {
          var list = users.list.filter(function (u) {
            return !kw || (u.nickname + u.phone + u.company).indexOf(kw) >= 0;
          });
          root.querySelector('#pkList').innerHTML = list.length ? list.map(function (u) {
            var exists = adminUserIds.indexOf(u.id) >= 0;
            return '<div class="a-pick-row' + (exists ? ' is-disabled' : '') + '" data-uid="' + u.id + '">'
              + '<span class="a-avatar">' + esc(u.nickname.slice(0, 1)) + '</span>'
              + '<div class="a-pick-main"><strong>' + esc(u.nickname) + '</strong><small>' + esc(u.phone || '') + ' · ' + esc(u.company || '') + '</small></div>'
              + (exists ? '<span class="a-badge gray">已是管理员</span>' : '<span class="a-badge green">可选</span>')
              + '</div>';
          }).join('') : '<div class="a-empty">没有匹配的用户</div>';

          root.querySelectorAll('.a-pick-row:not(.is-disabled)').forEach(function (row) {
            row.addEventListener('click', function () {
              root.querySelectorAll('.a-pick-row').forEach(function (r) { r.classList.remove('is-active'); });
              row.classList.add('is-active');
              chosen = Number(row.dataset.uid);
              root.querySelector('#pkNext').disabled = false;
            });
          });
        }
        render('');
        root.querySelector('#pkSearch').addEventListener('input', function (e) { render(e.target.value.trim()); });
        root.querySelector('#pkNext').addEventListener('click', function () {
          if (!chosen) return;
          wrap.remove();
          openModal({
            title: '设置管理等级', width: 460,
            body: '<div class="a-form-row"><label>等级</label><select id="newLv">' + levels.map(function (l) {
              return '<option value="' + l.id + '">' + esc(l.name) + '（' + l.description + '）</option>';
            }).join('') + '</select></div>'
              + '<p style="margin:12px 0 0;font-size:12.5px;color:#6b7280;">该用户直接用他自己的前台账号密码登录后台，不需要额外设置密码。</p>',
            foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="newSave">确认添加</button>',
            onMount: function (r) {
              r.querySelector('#newSave').addEventListener('click', function () {
                API.post('/admin/admins', {
                  userId: chosen,
                  level: Number(r.querySelector('#newLv').value)
                }).then(function () { closeModal(); toast('已添加'); route(); }).catch(function (e) { toast(e.message); });
              });
            }
          });
        });
      }
    });
  }

  /* ================= 设置 ================= */
  TITLES.settings = '站点设置';

  VIEWS.settings = async function (root) {
    var s = await API.get('/admin/settings');
    var qrPath = s.footer_qr || '';

    var BASIC = [
      ['site_name', '站点名称'], ['site_short', '简称'], ['site_phone', '咨询电话'], ['site_phone2', '销售直线'],
      ['site_email', '邮箱'], ['site_address', '地址'], ['site_whatsapp', 'WhatsApp 号码']
    ];
    var FOOTER = [
      ['footer_hours', '工作时间'], ['footer_fax', '传真'],
      ['footer_copyright', '版权署名'], ['site_icp', 'ICP 备案号'], ['footer_police', '公安备案号（选填）'],
      ['footer_badges', '资质标签（用 | 分隔）']
    ];

    var SHOWS = [
      ['footer_show_about', '公司简介栏', '左侧：公司名、简介、资质标签'],
      ['footer_show_nav', '快速导航栏', '首页 / 关于 / 产品 / 案例 等'],
      ['footer_show_products', '产品中心栏', '按产品分类自动生成'],
      ['footer_show_contact', '联系我们栏', '地址、电话、邮箱、二维码'],
      ['footer_show_bottom', '底部版权条', '© 年份 公司名 + 备案号']
    ];

    var OAUTH = [
      ['oauth_google_enabled', 'Google 登录'],
      ['oauth_facebook_enabled', 'Facebook 登录'],
      ['oauth_linkedin_enabled', 'LinkedIn 登录'],
      ['oauth_wechat_enabled', '微信登录']
    ];

    function on(v) { return String(v === undefined ? '0' : v) !== '0'; }

    function input(f) {
      return '<div class="a-form-row"><label>' + f[1] + '</label>'
        + '<input data-key="' + f[0] + '" value="' + esc(s[f[0]] || '') + '"></div>';
    }

    function sw(key, title, desc) {
      return '<label class="a-switch a-switch-row">'
        + '<input type="checkbox" data-sw="' + key + '"' + (on(s[key]) ? ' checked' : '') + '>'
        + '<span class="a-switch-track"><span class="a-switch-thumb"></span></span>'
        + '<span class="a-switch-label">'
        +   '<b>' + title + '</b>'
        +   (desc ? '<i>' + desc + '</i>' : '')
        + '</span></label>';
    }

    root.innerHTML =
      '<div class="a-card a-card--tone-blue"><h2>基本信息</h2>'
      + '<p class="a-card-hint">这些内容会自动同步到页头热线、联系我们页和联系通道</p>'
      + '<div class="a-form-cols">' + BASIC.map(input).join('') + '</div></div>'

      + '<div class="a-card a-card--tone-green" style="margin-top:18px;"><h2>页脚内容</h2>'
      + '<p class="a-card-hint">显示在前台每页最下方的区域，改完刷新前台即可看到</p>'
      + '<div class="a-form-row"><label>公司简介</label>'
      +   '<textarea data-key="footer_about" rows="3" maxlength="300">' + esc(s.footer_about || '') + '</textarea></div>'
      + '<div class="a-form-cols">' + FOOTER.map(input).join('') + '</div>'
      + '<div class="a-form-row"><label>公众号二维码</label>'
      +   '<div class="a-icon-picker">'
      +     '<span class="a-icon-preview" id="qrPreview"></span>'
      +     '<button type="button" class="a-btn a-btn-sm" id="qrPick">选择图片</button>'
      +     '<button type="button" class="a-btn a-btn-sm" id="qrClear">清除</button>'
      +     '<span class="a-icon-hint">留空则不显示二维码</span>'
      +   '</div></div></div>'

      + '<div class="a-card a-card--tone-amber" style="margin-top:18px;"><h2>页脚显示项</h2>'
      + '<p class="a-card-hint">全部关闭时，前台页脚整块隐藏，不会留空白</p>'
      + SHOWS.map(function (x) { return sw(x[0], x[1], x[2]); }).join('') + '</div>'

      + '<div class="a-card a-card--tone-red" style="margin-top:18px;"><h2>登录方式</h2>'
      + '<p class="a-card-hint">关闭后，前台对应的登录按钮会置灰，直接访问接口也会被拒绝</p>'
      + OAUTH.map(function (x) { return sw(x[0], x[1], ''); }).join('') + '</div>'

      + '<div class="a-card a-card--tone-purple" style="margin-top:18px;"><h2>SEO</h2>'
      + '<p class="a-card-hint">留空则用默认标题和描述</p>'
      + '<div class="a-form-row"><label>关键词</label><input data-key="seo_keywords" value="' + esc(s.seo_keywords || '') + '"></div>'
      + '<div class="a-form-row"><label>描述</label><textarea data-key="seo_description" rows="3">' + esc(s.seo_description || '') + '</textarea></div>'
      + '</div>'

      + '<div class="a-save-bar">'
      +   '<button class="a-btn a-btn-primary" id="sSave">保存全部设置</button>'
      +   '<a class="a-btn" href="index.html" target="_blank" rel="noopener">查看前台</a>'
      + '</div>';

    var preview = root.querySelector('#qrPreview');
    function paintQr() {
      preview.innerHTML = qrPath
        ? '<img src="/' + esc(qrPath) + '" alt="">'
        : '<span class="a-icon-empty">无</span>';
    }
    paintQr();

    root.querySelector('#qrPick').addEventListener('click', function () {
      pickMedia('选择二维码图片', function (path) { qrPath = path; paintQr(); });
    });
    root.querySelector('#qrClear').addEventListener('click', function () { qrPath = ''; paintQr(); });

    root.querySelector('#sSave').addEventListener('click', function () {
      var payload = {};
      root.querySelectorAll('[data-key]').forEach(function (el) { payload[el.dataset.key] = el.value.trim(); });
      root.querySelectorAll('[data-sw]').forEach(function (el) { payload[el.dataset.sw] = el.checked ? '1' : '0'; });
      payload.footer_qr = qrPath;

      API.put('/admin/settings', payload)
        .then(function () { toast('已保存，刷新前台即可看到效果'); })
        .catch(function (e) { toast(e.message); });
    });
  };


  /* ================= 日志中心 ================= */
  TITLES.logs = '日志中心';

  var logTab = 'messages';
  var logFilter = { channel: '', status: '', q: '', page: 1 };

  /* ---------- 数据库浏览器（仅最高管理员） ---------- */
  var dbTable = '';
  var dbPage = 1;
  var dbQuery = '';

  async function viewDatabase(root, stats) {
    var me = state.me || {};
    var myLevel = Number(me.level_id != null ? me.level_id : me.level);
    if (myLevel !== 1) {
      root.innerHTML = '<div class="a-card"><div class="a-empty">只有最高管理员可以访问数据库</div></div>';
      return;
    }

    var tables = await API.get('/admin/db/tables');
    if (!dbTable) dbTable = tables[0] ? tables[0].name : '';

    var info = dbTable ? await API.get('/admin/db/' + encodeURIComponent(dbTable)
      + '?page=' + dbPage + '&pageSize=20' + (dbQuery ? '&q=' + encodeURIComponent(dbQuery) : '')) : null;

    var tableOptions = tables.map(function (t) {
      return '<option value="' + esc(t.name) + '"' + (t.name === dbTable ? ' selected' : '') + '>'
        + esc(t.name) + '  (' + t.rows + ')</option>';
    }).join('');

    /* 关联提示 */
    var relHtml = '';
    if (info && info.relations) {
      var out = (info.relations.outbound || []).map(function (r) {
        return '<li>本表 <b>' + esc(r.col) + '</b> → 引用 <b>' + esc(r.refTable) + '.' + esc(r.refCol) + '</b></li>';
      }).join('');
      var inb = (info.relations.inbound || []).map(function (r) {
        return '<li><b>' + esc(r.tbl) + '.' + esc(r.col) + '</b> → 引用本表</li>';
      }).join('');
      if (out || inb) {
        relHtml = '<div class="a-db-rel">'
          + '<strong>关联关系</strong>'
          + (out ? '<div class="a-db-rel-h">本表指向</div><ul>' + out + '</ul>' : '')
          + (inb ? '<div class="a-db-rel-h">被以下表引用（删除时会被拦截）</div><ul>' + inb + '</ul>' : '')
          + '</div>';
      }
    }

    var head = '', body = '';
    if (info && info.columns) {
      head = info.columns.map(function (c) {
        return '<th>' + esc(c.name) + (c.fk ? ' <span class="a-fk-tag">FK</span>' : '') + '</th>';
      }).join('');
      body = (info.list || []).map(function (row) {
        var tds = info.columns.map(function (c) {
          var v = row[c.name];
          var txt = (v === null || v === undefined) ? 'NULL' : String(v);
          var short = txt.length > 40 ? txt.slice(0, 40) + '…' : txt;
          var cls = (v === null || v === undefined) ? 'a-db-null' : '';
          return '<td class="' + cls + '" title="' + esc(txt.slice(0, 200)) + '">' + esc(short) + '</td>';
        }).join('');
        return '<tr data-row="' + esc(String(row[info.pk])) + '">' + tds
          + '<td class="a-db-ops">'
          + '<button class="a-btn a-btn-sm a-btn-read" data-edit="' + esc(String(row[info.pk])) + '">编辑</button>'
          + (info.writable ? '<button class="a-btn a-btn-sm a-btn-danger" data-del="' + esc(String(row[info.pk])) + '">删除</button>' : '')
          + '</td></tr>';
      }).join('');
    }

    var totalPage = info ? Math.max(1, Math.ceil(info.total / info.pageSize)) : 1;

    root.innerHTML =
      '<div class="a-card"><div class="a-toolbar">'
      + '<select id="dbSel" class="a-select" style="width:260px;">' + tableOptions + '</select>'
      + '<input id="dbQ" placeholder="搜索表内文本…" value="' + esc(dbQuery) + '" style="width:200px;">'
      + '<button class="a-btn a-btn-primary" id="dbSearch">查询</button>'
      + '<span class="spacer"></span>'
      + (info ? '<span style="color:#6b7280;font-size:12.5px;">' + esc(info.table) + ' · 共 ' + info.total + ' 行'
          + (info.writable ? '' : ' · 只读') + '</span>' : '')
      + '</div>'
      + '<div class="a-db-warn">⚠️ 这里只能改<strong>数据行</strong>，不能改表结构；删除前会检查关联表。改动立即生效。</div>'
      + relHtml
      + '<div class="a-table-wrap"><table class="a-table a-db-table"><thead><tr>' + head
      + '<th style="width:130px;">操作</th></tr></thead><tbody>'
      + (body || '<tr><td colspan="' + ((info ? info.columns.length : 1) + 1) + '"><div class="a-empty">没有数据</div></td></tr>')
      + '</tbody></table></div>'
      + '<div class="a-toolbar" style="margin-top:12px;">'
      + '<button class="a-btn a-btn-sm" id="dbPrev"' + (dbPage <= 1 ? ' disabled' : '') + '>上一页</button>'
      + '<span style="color:#6b7280;font-size:12.5px;">第 ' + dbPage + ' / ' + totalPage + ' 页</span>'
      + '<button class="a-btn a-btn-sm" id="dbNext"' + (dbPage >= totalPage ? ' disabled' : '') + '>下一页</button>'
      + '</div></div>';

    root.querySelector('#dbSel').addEventListener('change', function (e) {
      dbTable = e.target.value; dbPage = 1; dbQuery = ''; route();
    });
    root.querySelector('#dbSearch').addEventListener('click', function () {
      dbQuery = root.querySelector('#dbQ').value.trim(); dbPage = 1; route();
    });
    root.querySelector('#dbPrev').addEventListener('click', function () { dbPage -= 1; route(); });
    root.querySelector('#dbNext').addEventListener('click', function () { dbPage += 1; route(); });

    root.querySelectorAll('[data-edit]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var row = (info.list || []).filter(function (x) { return String(x[info.pk]) === b.dataset.edit; })[0];
        editDbRow(info, row);
      });
    });

    root.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        askDeleteRow(info, b.dataset.del);
      });
    });
  }

  /* 删除前先查引用，有引用就弹关联提示 */
  async function askDeleteRow(info, id) {
    var refs = [];
    try {
      var r = await API.get('/admin/db/' + encodeURIComponent(info.table) + '/' + encodeURIComponent(id) + '/refs');
      refs = (r && r.refs) || [];
    } catch (e) { /* 查不到就按无引用处理 */ }

    if (!refs.length) {
      confirmBox('确定删除 ' + info.table + ' 里主键为 ' + id + ' 的这一行？删除后不可恢复。', function () {
        doDelete(info.table, id, false);
      });
      return;
    }

    var listHtml = refs.map(function (x) {
      return '<li><b>' + esc(x.table) + '.' + esc(x.column) + '</b> 有 <b>' + x.rows + '</b> 行指向它</li>';
    }).join('');

    openModal({
      title: '无法直接删除 · 存在关联数据',
      width: 560,
      body: '<p style="color:#b45309;font-size:13px;margin:0 0 10px;">'
        + '这一行被下面这些数据引用，直接删除会产生孤儿数据：</p>'
        + '<ul class="a-db-reflist">' + listHtml + '</ul>'
        + '<p style="font-size:12.5px;color:#6b7280;margin:12px 0 0;">'
        + '建议先处理这些关联记录（改指向或删除），再来删这一行。'
        + '如果确定要强制删除，关联表里的对应字段会变成无效值。</p>',
      foot: '<button class="a-btn" data-close>取消</button>'
        + '<button class="a-btn a-btn-danger" id="dbForceDel">强制删除</button>',
      onMount: function (r) {
        r.querySelector('#dbForceDel').addEventListener('click', function () {
          doDelete(info.table, id, true);
        });
      }
    });
  }

  function doDelete(table, id, force) {
    var url = '/admin/db/' + encodeURIComponent(table) + '/' + encodeURIComponent(id) + (force ? '?force=1' : '');
    API.del(url)
      .then(function () { closeModal(); toast('已删除'); route(); })
      .catch(function (err) { toast(err.message); });
  }

  function editDbRow(info, row) {
    var LONG = ['text', 'mediumtext', 'longtext'];
    var fields = info.columns.map(function (c) {
      var v = row[c.name];
      var val = (v === null || v === undefined) ? '' : String(v);
      var readonly = c.colKey === 'PRI' ? ' readonly' : '';
      var input = LONG.indexOf(c.type) >= 0
        ? '<textarea data-col="' + esc(c.name) + '" rows="3"' + readonly + '>' + esc(val) + '</textarea>'
        : '<input data-col="' + esc(c.name) + '" value="' + esc(val) + '"' + readonly + '>';
      var fkHint = c.fk ? ' · <span class="a-fk-hint">关联 ' + esc(c.fk.table) + '.' + esc(c.fk.column) + '</span>' : '';
      return '<div class="a-form-row"><label>' + esc(c.name)
        + ' <span class="a-th-sub">' + esc(c.type) + (c.nullable === 'YES' ? ' · 可空' : '') + '</span>' + fkHint + '</label>'
        + input + '</div>';
    }).join('');

    openModal({
      title: '编辑 · ' + info.table + ' #' + row[info.pk],
      width: 720,
      body: '<p style="font-size:12.5px;color:#b45309;margin:0 0 12px;">'
        + '只能改这一行的数据，不能改字段结构；主键不可修改；清空内容保存为 NULL。</p>' + fields,
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="dbSave">保存</button>',
      onMount: function (r) {
        r.querySelector('#dbSave').addEventListener('click', function () {
          var values = {};
          r.querySelectorAll('[data-col]').forEach(function (el) {
            if (el.hasAttribute('readonly')) return;
            values[el.dataset.col] = el.value;
          });
          API.put('/admin/db/' + encodeURIComponent(info.table) + '/' + encodeURIComponent(row[info.pk]), { values: values })
            .then(function () { closeModal(); toast('已保存'); route(); })
            .catch(function (err) { toast(err.message); });
        });
      }
    });
  }

  VIEWS.logs = async function (root) {
    var stats = await API.get('/admin/logs/stats');

    /* 数据库标签页单独处理 */
    if (logTab === 'database') {
      root.innerHTML = '<div class="a-tabs">'
        + '<button class="a-tab" data-ltab="messages">发送记录</button>'
        + '<button class="a-tab" data-ltab="server">服务器日志</button>'
        + '<button class="a-tab is-active" data-ltab="database">数据库</button>'
        + '</div><div id="dbHost"></div>';
      root.querySelectorAll('[data-ltab]').forEach(function (b) {
        b.addEventListener('click', function () { logTab = b.dataset.ltab; route(); });
      });
      await viewDatabase(root.querySelector('#dbHost'), stats);
      return;
    }

    var CH = { sms: '短信', email: '邮件' };
    var CH_CLS = { sms: 'green', email: 'blue' };
    var SCENE = {
      verify_code: '验证码', welcome: '欢迎邮件', order: '订单通知',
      appointment: '预约通知', test: '测试发送'
    };

    function sceneName(s) { return SCENE[s] || s || '—'; }

    var tabs = '<div class="a-tabs">'
      + '<button class="a-tab' + (logTab === 'messages' ? ' is-active' : '') + '" data-ltab="messages">发送记录</button>'
      + '<button class="a-tab' + (logTab === 'server' ? ' is-active' : '') + '" data-ltab="server">服务器日志</button>'
      + '<button class="a-tab' + (logTab === 'database' ? ' is-active' : '') + '" data-ltab="database">数据库</button>'
      + '</div>';

    var statCards = '<div class="a-grid a-grid-4" style="margin-bottom:16px;">'
      + '<div class="a-card a-stat a-card--tone-green"><span class="label">今日短信</span><span class="value">' + stats.today.sms + '</span>'
      +   '<span class="delta">失败 ' + stats.today.smsFail + ' 条 · 约 ¥' + stats.today.smsCost + '</span></div>'
      + '<div class="a-card a-stat a-card--tone-blue"><span class="label">今日邮件</span><span class="value">' + stats.today.email + '</span>'
      +   '<span class="delta">失败 ' + stats.today.emailFail + ' 条 · 免费</span></div>'
      + '<div class="a-card a-stat a-card--tone-amber"><span class="label">累计短信</span><span class="value">' + stats.allTime.sms + '</span>'
      +   '<span class="delta">估算花费 ¥' + stats.allTime.smsCost + '</span></div>'
      + '<div class="a-card a-stat a-card--tone-purple"><span class="label">累计邮件</span><span class="value">' + stats.allTime.email + '</span>'
      +   '<span class="delta">自有 SMTP，不产生费用</span></div>'
      + '</div>';

    if (logTab === 'server') {
      root.innerHTML = tabs + statCards
        + '<div class="a-card"><div class="a-toolbar">'
        +   '<h2 style="margin:0;">服务器日志 <span class="a-th-sub">console.log 尾部</span></h2>'
        +   '<span class="spacer"></span>'
        +   '<select id="logLines" class="a-select" style="width:110px;">'
        +     '<option value="200">200 行</option><option value="500">500 行</option><option value="1000">1000 行</option>'
        +   '</select>'
        +   '<button class="a-btn a-btn-read" id="logRefresh">刷新</button>'
        + '</div>'
        + '<pre id="logBox" class="a-logbox">加载中…</pre></div>';

      async function loadServer() {
        var n = root.querySelector('#logLines').value;
        var box = root.querySelector('#logBox');
        box.textContent = '加载中…';
        try {
          var d = await API.get('/admin/logs/server?lines=' + n);
          box.textContent = d.text || '（暂无日志）';
          box.scrollTop = box.scrollHeight;
        } catch (e) {
          box.textContent = e.message;
        }
      }
      root.querySelector('#logRefresh').addEventListener('click', loadServer);
      root.querySelector('#logLines').addEventListener('change', loadServer);
      loadServer();
      return;
    }

    /* ---------- 发送记录 ---------- */
    var qs = '/admin/logs/messages?page=' + logFilter.page + '&pageSize=30'
      + (logFilter.channel ? '&channel=' + logFilter.channel : '')
      + (logFilter.status ? '&status=' + logFilter.status : '')
      + (logFilter.q ? '&q=' + encodeURIComponent(logFilter.q) : '');
    var data = await API.get(qs);

    var rows = data.list.map(function (m) {
      return '<tr data-log="' + m.id + '" style="cursor:pointer;">'
        + '<td style="white-space:nowrap;color:#6b7280;font-size:12px;">' + esc((m.created_at || '').slice(5, 16)) + '</td>'
        + '<td><span class="a-badge ' + (CH_CLS[m.channel] || 'gray') + '">' + (CH[m.channel] || m.channel) + '</span></td>'
        + '<td style="font-size:12.5px;">' + esc(sceneName(m.scene)) + '</td>'
        + '<td style="font-size:12.5px;">' + esc(m.account) + '</td>'
        + '<td class="a-log-content">' + esc((m.content || m.subject || '').slice(0, 60)) + '</td>'
        + '<td>' + (m.status === 'ok'
            ? '<span class="a-badge green">成功</span>'
            : '<span class="a-badge red">失败</span>') + '</td>'
        + '<td style="font-size:12px;color:#6b7280;">' + esc(m.provider || '—') + '</td>'
        + '</tr>';
    }).join('');

    var totalPage = Math.max(1, Math.ceil(data.total / data.pageSize));

    root.innerHTML = tabs + statCards
      + '<div class="a-card"><div class="a-toolbar">'
      +   '<select id="lgCh" class="a-select" style="width:110px;">'
      +     '<option value="">全部类型</option>'
      +     '<option value="sms"' + (logFilter.channel === 'sms' ? ' selected' : '') + '>短信</option>'
      +     '<option value="email"' + (logFilter.channel === 'email' ? ' selected' : '') + '>邮件</option>'
      +   '</select>'
      +   '<select id="lgSt" class="a-select" style="width:110px;">'
      +     '<option value="">全部状态</option>'
      +     '<option value="ok"' + (logFilter.status === 'ok' ? ' selected' : '') + '>成功</option>'
      +     '<option value="fail"' + (logFilter.status === 'fail' ? ' selected' : '') + '>失败</option>'
      +   '</select>'
      +   '<input id="lgQ" placeholder="搜索手机号 / 邮箱 / 内容" value="' + esc(logFilter.q) + '" style="width:220px;">'
      +   '<button class="a-btn a-btn-primary" id="lgSearch">查询</button>'
      +   '<span class="spacer"></span>'
      +   '<span style="color:#6b7280;font-size:12.5px;">共 ' + data.total + ' 条 · 短信按 ¥' + stats.price.sms + '/条估算</span>'
      +   '<button class="a-btn a-btn-danger" id="lgClean">清理 30 天前</button>'
      + '</div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th style="width:120px;">时间</th><th style="width:70px;">类型</th><th style="width:90px;">场景</th>'
      + '<th style="width:180px;">收件方</th><th>内容摘要</th><th style="width:70px;">状态</th><th style="width:110px;">服务商</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="7"><div class="a-empty">还没有发送记录</div></td></tr>') + '</tbody></table></div>'
      + '<div class="a-toolbar" style="margin-top:12px;">'
      +   '<button class="a-btn a-btn-sm" id="lgPrev"' + (data.page <= 1 ? ' disabled' : '') + '>上一页</button>'
      +   '<span style="color:#6b7280;font-size:12.5px;">第 ' + data.page + ' / ' + totalPage + ' 页</span>'
      +   '<button class="a-btn a-btn-sm" id="lgNext"' + (data.page >= totalPage ? ' disabled' : '') + '>下一页</button>'
      + '</div></div>';

    root.querySelectorAll('[data-ltab]').forEach(function (b) {
      b.addEventListener('click', function () { logTab = b.dataset.ltab; route(); });
    });
    root.querySelector('#lgSearch').addEventListener('click', function () {
      logFilter.channel = root.querySelector('#lgCh').value;
      logFilter.status = root.querySelector('#lgSt').value;
      logFilter.q = root.querySelector('#lgQ').value.trim();
      logFilter.page = 1;
      route();
    });
    root.querySelector('#lgPrev').addEventListener('click', function () { logFilter.page -= 1; route(); });
    root.querySelector('#lgNext').addEventListener('click', function () { logFilter.page += 1; route(); });
    root.querySelector('#lgClean').addEventListener('click', function () {
      confirmBox('删除 30 天前的发送记录？只删记录，不影响其他数据。', function () {
        API.del('/admin/logs/messages?before=30')
          .then(function (r) { toast('已删除 ' + r.deleted + ' 条'); route(); })
          .catch(function (e) { toast(e.message); });
      });
    });

    root.querySelectorAll('[data-log]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        var m = data.list.filter(function (x) { return String(x.id) === tr.dataset.log; })[0];
        if (!m) return;
        openModal({
          title: '发送详情 · #' + m.id,
          width: 620,
          body: '<div class="a-form-cols">'
            + '<div class="a-form-row"><label>类型</label><input value="' + esc(CH[m.channel] || m.channel) + '" readonly></div>'
            + '<div class="a-form-row"><label>状态</label><input value="' + (m.status === 'ok' ? '成功' : '失败') + '" readonly></div>'
            + '<div class="a-form-row"><label>场景</label><input value="' + esc(sceneName(m.scene)) + '" readonly></div>'
            + '<div class="a-form-row"><label>服务商</label><input value="' + esc(m.provider || '—') + '" readonly></div>'
            + '</div>'
            + '<div class="a-form-row"><label>收件方</label><input value="' + esc(m.account) + '" readonly></div>'
            + '<div class="a-form-row"><label>时间</label><input value="' + esc(m.created_at) + '" readonly></div>'
            + (m.subject ? '<div class="a-form-row"><label>标题</label><input value="' + esc(m.subject) + '" readonly></div>' : '')
            + (m.biz_id ? '<div class="a-form-row"><label>服务商流水号</label><input value="' + esc(m.biz_id) + '" readonly></div>' : '')
            + (m.ip ? '<div class="a-form-row"><label>来源 IP</label><input value="' + esc(m.ip) + '" readonly></div>' : '')
            + (m.error ? '<div class="a-form-row"><label>失败原因</label><textarea rows="2" readonly>' + esc(m.error) + '</textarea></div>' : '')
            + '<div class="a-form-row"><label>内容摘要</label><textarea rows="5" readonly>' + esc(m.content || '（无）') + '</textarea></div>',
          foot: '<button class="a-btn" data-close>关闭</button>'
        });
      });
    });
  };


  /* ================= 消息模板 ================= */
  TITLES.templates = '消息模板';
  var tplTab = '';

  VIEWS.templates = async function (root) {
    var d = await API.get('/admin/templates' + (tplTab ? '?channel=' + tplTab : ''));
    var list = d.list;
    var sample = d.sample || {};

    var CH = { sms: '短信', email: '邮件' };
    var CH_CLS = { sms: 'blue', email: 'purple' };

    var rows = list.map(function (t) {
      return '<tr>'
        + '<td><span class="a-badge ' + CH_CLS[t.channel] + '">' + CH[t.channel] + '</span></td>'
        + '<td>' + esc(t.name) + '<div class="a-tpl-code">' + esc(t.code) + '</div></td>'
        + '<td class="a-tpl-body"><div class="a-tpl-body-in">' + esc(t.preview_text || '') + '</div></td>'
        + '<td>' + (t.enabled ? '<span class="a-badge green">启用</span>' : '<span class="a-badge gray">停用</span>') + '</td>'
        + '<td class="a-tpl-remark">' + esc(t.remark || '—') + '</td>'
        + '<td><button class="a-btn a-btn-sm" data-tedit="' + t.id + '">编辑</button> '
        + '<button class="a-btn a-btn-sm a-btn-read" data-ttest="' + t.id + '">测试</button> '
        + '<button class="a-btn a-btn-sm a-btn-danger" data-tdel="' + t.id + '">删除</button></td>'
        + '</tr>';
    }).join('');

    root.innerHTML = '<div class="a-card">'
      + '<div class="a-tabs">'
      + ['', 'sms', 'email'].map(function (k) {
          return '<button class="a-tab' + (tplTab === k ? ' is-active' : '') + '" data-ttab="' + k + '">'
            + (k === '' ? '全部' : CH[k]) + '</button>';
        }).join('')
      + '</div>'
      + '<div class="a-toolbar"><span style="color:#6b7280;font-size:12.5px;">共 ' + list.length + ' 条 · 文案里的 {{变量}} 会被实际内容替换</span>'
      + '<span class="spacer"></span><button class="a-btn a-btn-primary" id="tAdd">+ 新建模板</button></div>'
      + '<div class="a-table-wrap"><table class="a-table"><thead><tr>'
      + '<th style="width:70px;">渠道</th><th>名称 / 标识</th><th>文案预览</th><th style="width:80px;">状态</th><th>备注</th><th style="width:190px;">操作</th>'
      + '</tr></thead><tbody>' + (rows || '<tr><td colspan="6"><div class="a-empty">还没有模板</div></td></tr>') + '</tbody></table></div></div>';

    root.querySelectorAll('[data-ttab]').forEach(function (b) {
      b.addEventListener('click', function () { tplTab = b.dataset.ttab; route(); });
    });
    root.querySelector('#tAdd').addEventListener('click', function () { editTpl(null, sample); });
    root.querySelectorAll('[data-tedit]').forEach(function (b) {
      b.addEventListener('click', function () {
        editTpl(list.filter(function (x) { return String(x.id) === b.dataset.tedit; })[0], sample);
      });
    });
    root.querySelectorAll('[data-ttest]').forEach(function (b) {
      b.addEventListener('click', function () {
        var tpl = list.filter(function (x) { return String(x.id) === b.dataset.ttest; })[0];
        openModal({
          title: '测试发送 · ' + tpl.name, width: 440,
          body: '<div class="a-form-row"><label>' + (tpl.channel === 'sms' ? '接收手机号' : '接收邮箱') + '</label>'
            + '<input id="ttTo" placeholder="' + (tpl.channel === 'sms' ? '例如 13900001111' : 'name@example.com') + '"></div>'
            + '<p style="font-size:12.5px;color:#6b7280;margin:8px 0 0;">验证码统一发 123456，仅用于测试文案。</p>',
          foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="ttGo">发送</button>',
          onMount: function (r) {
            r.querySelector('#ttGo').addEventListener('click', function () {
              var to = r.querySelector('#ttTo').value.trim();
              if (!to) return toast('请填写接收地址');
              API.post('/admin/templates/' + tpl.id + '/test', { to: to })
                .then(function (res) {
                  closeModal();
                  toast(res.mock ? '已发送（本地 console 模式，验证码见服务端日志）' : '已发送');
                })
                .catch(function (e) { toast(e.message); });
            });
          }
        });
      });
    });
    root.querySelectorAll('[data-tdel]').forEach(function (b) {
      b.addEventListener('click', function () {
        confirmBox('删除这个模板？程序里如果还在调用会发不出去。', function () {
          API.del('/admin/templates/' + b.dataset.tdel)
            .then(function () { toast('已删除'); route(); })
            .catch(function (e) { toast(e.message); });
        });
      });
    });
  };

  function editTpl(t, sample) {
    var isNew = !t;
    var data = t || { channel: 'sms', code: '', name: '', subject: '', body: '', provider_template: '', enabled: 1, remark: '' };

    function previewHtml(body) {
      return String(body || '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, function (m, k) {
        return sample[k] !== undefined ? sample[k] : '{{' + k + '}}';
      });
    }

    openModal({
      title: isNew ? '新建模板' : '编辑模板', width: 720,
      body: '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>渠道</label><select id="tCh"' + (isNew ? '' : ' disabled') + '>'
        + '<option value="sms"' + (data.channel === 'sms' ? ' selected' : '') + '>短信</option>'
        + '<option value="email"' + (data.channel === 'email' ? ' selected' : '') + '>邮件</option>'
        + '</select></div>'
        + '<div class="a-form-row"><label>调用标识</label><input id="tCode" value="' + esc(data.code) + '" placeholder="verify_code"></div>'
        + '</div>'
        + '<div class="a-form-row"><label>模板名称</label><input id="tName" value="' + esc(data.name) + '" placeholder="注册验证码"></div>'
        + '<div class="a-form-row" id="tSubjectRow"' + (data.channel === 'email' ? '' : ' hidden') + '><label>邮件标题</label><input id="tSubject" value="' + esc(data.subject || '') + '"></div>'
        + '<div class="a-form-row"><label>文案内容</label><textarea id="tBody" rows="7" placeholder="支持 {{code}} 这样的变量">' + esc(data.body) + '</textarea></div>'
        + '<div class="a-form-row"><label>短信服务商模板编号 <span class="a-th-sub">短信专用，阿里云后台申请到的 SMS_xxx</span></label><input id="tProvider" value="' + esc(data.provider_template || '') + '"></div>'
        + '<div class="a-form-cols">'
        + '<div class="a-form-row"><label>状态</label><select id="tEnabled"><option value="1"' + (data.enabled ? ' selected' : '') + '>启用</option><option value="0"' + (!data.enabled ? ' selected' : '') + '>停用</option></select></div>'
        + '<div class="a-form-row"><label>备注</label><input id="tRemark" value="' + esc(data.remark || '') + '" placeholder="什么时候发送"></div>'
        + '</div>'
        + '<div class="a-form-row"><label>效果预览</label><div class="a-tpl-preview" id="tPreview"></div></div>',
      foot: '<button class="a-btn" data-close>取消</button><button class="a-btn a-btn-primary" id="tSave">保存</button>',
      onMount: function (root2) {
        var bodyEl = root2.querySelector('#tBody');
        var prev = root2.querySelector('#tPreview');
        function paint() { prev.innerHTML = previewHtml(bodyEl.value) || '<span style="color:#b0b6c3;">（空）</span>'; }
        bodyEl.addEventListener('input', paint);
        paint();

        root2.querySelector('#tCh').addEventListener('change', function (e) {
          root2.querySelector('#tSubjectRow').hidden = e.target.value !== 'email';
        });

        root2.querySelector('#tSave').addEventListener('click', function () {
          var payload = {
            channel: root2.querySelector('#tCh').value,
            code: root2.querySelector('#tCode').value.trim(),
            name: root2.querySelector('#tName').value.trim(),
            subject: root2.querySelector('#tSubject').value.trim(),
            body: root2.querySelector('#tBody').value,
            provider_template: root2.querySelector('#tProvider').value.trim(),
            enabled: Number(root2.querySelector('#tEnabled').value),
            remark: root2.querySelector('#tRemark').value.trim()
          };
          if (!payload.code) return toast('请填写调用标识');
          if (!payload.name) return toast('请填写名称');
          if (!payload.body.trim()) return toast('请填写文案');
          var req = isNew ? API.post('/admin/templates', payload) : API.put('/admin/templates/' + data.id, payload);
          req.then(function () { closeModal(); toast('已保存'); route(); })
            .catch(function (e) { toast(e.message); });
        });
      }
    });
  }


  /* ================= TikTok 发布 ================= */
  TITLES.tiktok = 'TikTok 发布';

  VIEWS.tiktok = async function (root) {
    var st = await API.get('/admin/tiktok/status');

    var statusCard = '<div class="a-tk-grid">'
      + '<div class="a-tk-card">'
      +   '<div class="a-tk-label">应用配置</div>'
      +   '<div class="a-tk-value ' + (st.configured ? 'ok' : 'no') + '">' + (st.configured ? '已填写 ' + esc(st.clientKey) : '未配置') + '</div>'
      + '</div>'
      + '<div class="a-tk-card">'
      +   '<div class="a-tk-label">账号连接</div>'
      +   '<div class="a-tk-value ' + (st.connected && !st.expired ? 'ok' : 'no') + '">'
      +     (st.connected ? (st.expired ? '授权已过期' : '已连接' + (st.displayName ? ' · ' + esc(st.displayName) : '')) : '未连接')
      +   '</div>'
      + '</div>'
      + '<div class="a-tk-card">'
      +   '<div class="a-tk-label">授权到期</div>'
      +   '<div class="a-tk-value">' + (st.expiresAt ? esc(String(st.expiresAt).replace('T', ' ').slice(0, 19)) : '—') + '</div>'
      + '</div>'
      + '</div>';

    root.innerHTML = '<div class="a-card">'
      + '<div class="a-card-head"><h2>上传到 TikTok（草稿箱）</h2>'
      +   '<span class="a-th-sub">视频传到你的 TikTok 草稿箱，再用手机 App 点发布，最稳妥</span></div>'
      + statusCard
      + '<div class="a-tk-section">'
      +   '<h3>第一步：填开发者应用</h3>'
      +   '<p class="a-tk-desc">去 <a href="https://developers.tiktok.com/" target="_blank" rel="noopener">developers.tiktok.com</a> 建应用，把 Client Key / Client Secret 填这里。</p>'
      +   '<div class="a-form-cols">'
      +     '<div class="a-form-row"><label>Client Key</label><input id="tkKey" placeholder="例如 awxxxxxxxxxxxx"></div>'
      +     '<div class="a-form-row"><label>Client Secret</label><input id="tkSecret" type="password" placeholder="只保存不显示"></div>'
      +   '</div>'
      +   '<div class="a-form-row"><label>回调地址（复制到 TikTok 应用后台）</label>'
      +     '<div class="a-link-row"><input id="tkCallback" readonly value="' + esc(st.callbackUrl) + '"><button class="a-btn a-btn-sm" id="tkCopyCb">复制</button></div>'
      +   '</div>'
      +   '<div class="a-tk-actions"><button class="a-btn a-btn-primary" id="tkSave">保存配置</button></div>'
      + '</div>'
      + '<div class="a-tk-section">'
      +   '<h3>第二步：连接账号</h3>'
      +   '<p class="a-tk-desc">点下面的按钮会跳转到 TikTok 授权页，登录并同意后自动回来。</p>'
      +   '<div class="a-tk-actions">'
      +     '<button class="a-btn a-btn-primary" id="tkConnect">连接 TikTok</button>'
      +     (st.connected ? '<button class="a-btn a-btn-danger" id="tkDisconnect">断开连接</button>' : '')
      +   '</div>'
      + '</div>'
      + '<div class="a-tk-section">'
      +   '<h3>第三步：选视频上传</h3>'
      +   '<p class="a-tk-desc">支持 MP4，建议 100MB 以内。上传过程中别关页面。</p>'
      +   '<div class="a-tk-drop" id="tkDrop">'
      +     '<input type="file" id="tkFile" accept="video/mp4" hidden>'
      +     '<div class="a-tk-drop-inner"><div class="a-tk-drop-ico">▶</div><div>点这里选择视频</div><div class="a-th-sub">MP4，200MB 以内</div></div>'
      +   '</div>'
      +   '<div class="a-tk-progress" id="tkProgress" style="display:none;"><div class="a-tk-bar"><i id="tkBar"></i></div><span id="tkPct">0%</span></div>'
      + '</div>'
      + '</div>';

    var $ = function (s) { return root.querySelector(s); };

    $('#tkCopyCb').addEventListener('click', function () {
      copyText($('#tkCallback').value).then(function () { toast('回调地址已复制'); });
    });

    $('#tkSave').addEventListener('click', async function () {
      var key = $('#tkKey').value.trim();
      var secret = $('#tkSecret').value.trim();
      if (!key || !secret) return toast('两个都要填');
      try {
        await API.post('/admin/tiktok/config', { clientKey: key, clientSecret: secret });
        toast('配置已保存');
        route();
      } catch (e) { toast(e.message); }
    });

    $('#tkConnect').addEventListener('click', async function () {
      try {
        var r = await API.get('/admin/tiktok/connect-url');
        location.href = r.url;
      } catch (e) { toast(e.message); }
    });

    var dis = $('#tkDisconnect');
    if (dis) {
      dis.addEventListener('click', function () {
        confirmBox('断开后需要重新授权，确定？', async function () {
          try { await API.post('/admin/tiktok/disconnect', {}); toast('已断开'); route(); } catch (e) { toast(e.message); }
        });
      });
    }

    // 选文件 + 上传
    var drop = $('#tkDrop'), fileInput = $('#tkFile'), prog = $('#tkProgress'), bar = $('#tkBar'), pct = $('#tkPct');
    drop.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      if (!st.connected) return toast('请先连接 TikTok');
      if (f.size > 200 * 1024 * 1024) return toast('视频超过 200MB');
      if (f.size > 60 * 1024 * 1024 && !confirm('视频有 ' + Math.round(f.size / 1048576) + 'MB，上传可能较久，继续？')) return;

      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/tiktok/upload', true);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('x-file-name', encodeURIComponent(f.name));
      xhr.withCredentials = true;

      prog.style.display = 'flex';
      xhr.upload.onprogress = function (e) {
        if (!e.lengthComputable) return;
        var p = Math.round(e.loaded / e.total * 100);
        bar.style.width = p + '%';
        pct.textContent = p + '%';
      };
      xhr.onload = function () {
        var j = {};
        try { j = JSON.parse(xhr.responseText); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300 && j.ok) {
          bar.style.width = '100%'; pct.textContent = '完成';
          toast('已上传到 TikTok 草稿箱，打开 App 点发布即可');
        } else {
          pct.textContent = '失败';
          toast((j && j.message) || ('上传失败（HTTP ' + xhr.status + '）'));
        }
      };
      xhr.onerror = function () { pct.textContent = '失败'; toast('网络中断，请重试'); };
      xhr.send(f);
    });
  };

  /* ================= 启动 ================= */
  async function boot() {
    try {
      state.me = await API.get('/admin/me');
    } catch (e) {
      // 没有权限 / 权限被停用 → 回首页提示；未登录 → 去前台登录页
      if (e.code === 'NO_ADMIN_RIGHT' || e.code === 'ADMIN_DISABLED') {
        document.body.innerHTML = '<div class="a-deny"><div><h1>无法进入后台</h1><p>'
          + esc(e.message) + '</p><a class="a-btn a-btn-primary" href="index.html">返回首页</a></div></div>';
        return;
      }
      location.replace('login.html?next=admin.html');
      return;
    }
    document.body.classList.add(state.me.canDelete ? 'perm-admin' : (state.me.canWrite ? 'perm-edit' : 'perm-read'));
    renderShell();
    window.addEventListener('hashchange', route);
    if (!location.hash) location.hash = '#dashboard';
    route();
  }

  boot();
})();
