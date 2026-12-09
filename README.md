# 雅彩官网（yacaiProjevt）

上海上雅塑料高分子材料有限公司官网。前后台均为原生 HTML/CSS/JS，后端 Node + Express + MySQL。

---

## 怎么启动（不用装任何 IDE）

项目里有三个双击就能用的脚本，都在 `D:\雅彩网页项目-yacaiProjevt\` 下：

| 脚本 | 什么时候用 |
|---|---|
| **启动项目.bat** | 平时启动网站（桌面还有一个同名快捷方式） |
| **停止项目.bat** | 关了黑窗口还占着端口，或想重启时 |
| **初始化数据库.bat** | 第一次用，或想恢复演示数据（会清空现有数据） |

### 第一次用

1. 双击 **初始化数据库.bat**，等它跑完（会建 21 张表并写入演示数据）
2. 双击 **启动项目.bat**
3. 浏览器自动打开 http://localhost:3000

### 以后每次

双击桌面的 **启动雅彩官网** 快捷方式（或项目里的 `启动项目.bat`）就行。

脚本会自动做三件事：
- 检查 MySQL，没启动就帮你启动
- 检查 Node.js
- 启动服务并打开浏览器

> 弹出的黑色命令行窗口**不要关**，关掉就等于停止网站。
> 如果提示「服务已经在运行」，说明之前已经起过了，点确定直接用。

### 账号（前台后台共用一套）

后台权限只是账号的一个附加属性，账号本身还是普通前台用户。

- 有后台权限的账号登录前台后，头像旁会显示「管理员」，用户面板里出现「进入后台 →」
- 点「进入后台」直接打开 `/admin.html`，不用再登录一次
- 没有权限的账号打开 `/admin.html` 会看到「该账号没有后台权限」

> 账号密码不写进文档。要看当前有哪些账号：

```bash
mysql -uroot -p -e "USE yacai; SELECT username, nickname FROM users;"
```

创建账号 / 授予权限：

```bash
node scripts/add-user.js  <账号> <密码> [昵称] [手机号]   # 建前台账号
node scripts/add-admin.js <账号或手机号> [等级 1-3]        # 给已有账号加后台权限
```

### 后台入口

- 地址：http://localhost:3000/admin-login.html（与前台同一套账号，也可以从用户面板直接进）
- 登录页不显示任何演示账号，避免上线后泄露
### 只想自己敲命令

```bash
cd /d D:\雅彩网页项目-yacaiProjevt
npm run db:init -- --seed   # 第一次
npm start                   # 启动
```

同样要保证 MySQL 在运行（`D:\MySQL\启动MySQL.bat`）。
## 部署到服务器

完整步骤见 [docs/deploy.md](docs/deploy.md)（Nginx + PM2 + MySQL + HTTPS 证书）。

要点：

| 项目 | 说明 |
|---|---|
| 会话存储 | 存 MySQL `sessions` 表，**重启 / 发布不会掉登录** |
| 进程管理 | `pm2 start ecosystem.config.js`，已配日志、内存上限、优雅退出 |
| 反向代理 | Nginx 反代到 3000，`.env` 里 `TRUST_PROXY=1` |
| HTTPS | 证书配好后 `COOKIE_SECURE=true`（生产环境默认就是 true） |
| 静态缓存 | HTML/JS/CSS 走协商缓存，图片上线后缓存 7 天 |
| 压缩 | 已开 gzip |

发布新版本：

```bash
git pull
npm install --omit=dev   # package.json 有变动时
pm2 reload yacai
```

三个容易踩的坑：

1. **`COOKIE_SECURE=true` 却在用 http 访问** → 浏览器不保存 Cookie，表现是「登录成功但刷新又变未登录」
2. **`SESSION_SECRET` 每次部署都改**（比如用了随机生成脚本）→ 所有已登录用户掉线，部署后固定不动
3. **Nginx 没传 `X-Forwarded-Proto`** → Node 认为请求不是 HTTPS，同样不下发 Cookie


## 目录结构

```
yacaiProjevt/
├─ site/                     前端站点（可直接双击 HTML 预览）
│  ├─ *.html                 首页/关于/产品/案例/新闻/预约/联系/登录 + 后台两个页面
│  └─ assets/
│     ├─ css/                style / pages / auth / user-widget / product-modal / admin
│     ├─ js/                 i18n · common · product-modal · auth · track · admin*
│     └─ images/             brand / hero / login / products / cases / news
├─ src/                      后端
│  ├─ app.js                 入口：会话、静态站、路由挂载
│  ├─ config/                env.js（配置）· db.js（连接池/事务）
│  ├─ middlewares/           auth.js（用户/管理员/写/删）· error.js
│  ├─ routes/
│  │  ├─ public.js           公开接口
│  │  ├─ auth.js             用户注册登录找回
│  │  ├─ user.js             用户中心 + 下单
│  │  └─ admin/              auth · content · ops · stats · upload
│  └─ utils/                 respond · common · password
├─ sql/                      schema.sql（21 表）· seed.sql（演示数据）
├─ scripts/                  init-db.js · gen-db-doc.js · check-i18n.js
├─ docs/                     api.md · database.md · preview/（截图）
└─ reference/                原站镜像（不参与部署）
```

---

## 数据库

21 张表，按模块分组：

| 分组 | 表 |
|---|---|
| 权限 | `admin_levels` `admins` `admin_login_logs` `admin_operation_logs` |
| 用户 | `users` `user_login_logs` `user_traffic_daily` |
| 内容 | `categories` `products` `product_images` `news` `cases` `banners` `media` |
| 交易 | `orders` `order_items` `order_status_logs` |
| 联系 | `appointments` `contact_channels` `settings` |
| 统计 | `page_views` |

设计要点：
- 分类统一到 `categories(type)`，商品/新闻/案例用 `category_id` 外键，轮播位置存字符串
- 用户限单：`status` + `ban_type`(permanent/temp) + `ban_until` + `ban_reason`
- 所有时间字段带默认值，`updated_at` 自动维护
- 删除策略：订单明细/图集/日志用 CASCADE，商品/分类用 SET NULL

完整字段见 [docs/database.md](docs/database.md)。

---

## 后端接口

完整清单见 [docs/api.md](docs/api.md)。概要：

| 前缀 | 说明 | 鉴权 |
|---|---|---|
| `/api/public/*` | 站点配置、产品、新闻、案例、轮播、预约、埋点 | 无 |
| `/api/auth/*` | 注册、登录、退出、找回密码、验证码 | 无 |
| `/api/user/*` | 资料、我的订单、下单 | 用户会话 |
| `/api/admin/*` | 登录、内容 CRUD、运营管理、统计、上传 | 管理员会话 |

权限：`管理` 可写可删，`编辑` 可写不可删，`只读` 只读，越权返回 403。

业务规则：
- 起订 25 kg；国内单笔 ≤ 500 kg，海外 ≤ 100 kg（`.env` / `settings` 可调）
- 限单账号下单返回 `403 ORDER_BLOCKED`，带原因和到期日
- 分类被引用时不能删除
- PV = `page_views` 行数（排除爬虫），UV = `COUNT(DISTINCT visitor_id)`，按天/按月分桶

---

## 双端适配

前台所有页面都做了响应式，手机、平板、电脑同一套代码。

| 断点 | 覆盖设备 | 主要变化 |
|---|---|---|
| > 960px | 电脑 | 横向导航 + 热线 + 登录按钮 |
| ≤ 1100px | 平板横屏 / 小笔记本 | 网格 2 列，侧栏落到下方 |
| ≤ 960px | 平板竖屏 | 导航收进汉堡菜单，热线进菜单底部 |
| ≤ 720px | 手机竖屏 | 卡片单列，筛选条横向滑动，表单控件放大到 16px |
| ≤ 420px | 小屏手机 | 头部收紧，管理员标签隐藏 |

实现方式：

- 样式集中在 `site/assets/css/responsive.css`，在所有 CSS 之后加载，只做覆盖，不改原文件
- 移动端菜单由 `common.js` 自动注入（`nav-toggle` 按钮 + 抽屉面板），所有页面通用
- 已实测 320 / 390 / 768 / 1440 四个宽度下 `scrollWidth ≤ viewport`，没有横向滚动条

几个针对手机的细节：

- 分类筛选条不再换行占三行，改成横向滑动
- 输入框在手机上统一 16px，避免 iOS 聚焦时自动放大页面
- Toast 位置抬高，避开右下角的 WhatsApp 悬浮按钮
- 产品弹窗在手机上从底部弹出，占满宽度
- 首屏图片在手机上加深遮罩，保证白色按钮可读

后台管理页（admin.html）仍按桌面使用设计，没做手机适配。

## 前端要点

- **零外链**：CSS/JS/字体/图片全本地，`file://` 双击可预览（此时不埋点）
- **中英切换**：右上角 `EN / 中文`，字典在 `assets/js/i18n-dict.js`（289 条），`node scripts/check-i18n.js` 可查漏翻
- **产品弹窗**：图集、规格、数量（25kg 步进）、国内外限购、订购表单
- **限单提示**：被限制的用户点「立即订购」弹友好说明，仍可浏览与预约
- **WhatsApp**：右下角浮动按钮 + 联系页按钮，号码在 `assets/js/common.js` 顶部 `WA` 配置
- **后台**：深色侧栏 + 靛蓝主色，见 `assets/css/admin.css` 顶部变量

---

## 前后端已全部打通

| 模块 | 状态 |
|---|---|
| 首页 | 产品卡片、新闻列表从 `/api/public/*` 渲染 |
| 产品展示 | 分类筛选 + 列表 + 弹窗详情（图集、规格、限购、下单）全部走接口 |
| 新闻资讯 | 分类筛选 + 分页列表 + 详情页 `news-detail.html?id=` |
| 工程案例 | 行业筛选 + 列表 + 弹窗详情 |
| 联系我们 | 联系通道从 `contact_channels` 渲染 |
| 在线预约 | 表单提交写入 `appointments` |
| 登录 / 注册 / 找回密码 | 后台会话认证，验证码走 `/api/auth/send-code` |
| 用户弹窗 | 读取 `/api/auth/me`，显示绑定、限单状态、管理员入口 |
| 下单 | `/api/user/orders`，限购与限单由服务端校验 |
| 后台 12 个页面 | 全部 CRUD 对接 `/api/admin/*`，分类管理已并入各列表页 |
| 访问统计 | `track.js` 上报 → `page_views` → 仪表盘 PV/UV |

已删除的旧实现：
- `admin-data.js` / `admin-gate.js` / `admin-index.js`（前端模拟数据与伪票据）
- 各页面里写死的产品卡、新闻列表、联系方式

### 下一步可做

- 第三方登录（Google / LinkedIn / Facebook / 微信）接入 OAuth
- 短信 / 邮件服务商对接（现在验证码只在开发环境返回 `devCode`）
- 图片走对象存储，替换本地 `assets/uploads`
- 后台操作日志页面（表已建，接口已写入，只差展示）
## 页脚

每页最下方的深色区域由 site/assets/js/footer.js 渲染，内容全部来自后台「站点设置 → 页脚信息」：

- 公司名与简介、资质标签（ISO 9001 / RoHS / REACH…）
- 快速导航（固定 6 项）
- 产品中心（取前 6 个商品分类，后台改分类自动同步）
- 联系信息（地址、电话、传真、邮箱、工作时间）+ 可选公众号二维码
- 底栏：© 年份 公司名 版权所有 + ICP 备案号（链到工信部）+ 公安备案号（选填）

> 页脚是前端渲染的（JS 读取 /api/public/site）。如果以后很在意百度收录，可以改成服务端注入，页面结构和数据都不用动。

## 媒体库

后台「媒体库」支持文件夹分类：

- 左侧是文件夹列表（全部 / 未分类 / 自定义），带文件数量
- 新建、重命名、删除文件夹；删除后里面的图片自动回到「未分类」
- 上传的图片直接进当前选中的文件夹
- 把图片卡片**拖到左侧文件夹**即可归类，也可以多选后「移动到…」
- 卡片悬浮显示：复制路径 / 改名 / 删除

## 消息模板

后台「系统 → 消息模板」统一管理短信和邮件文案：

- 短信 / 邮件分开，同一个 `code` 在不同渠道是两套文案
- 文案里用 `{{变量}}`，比如 `{{code}}`、`{{minutes}}`、`{{orderNo}}`
- 编辑时右侧实时预览（用示例数据替换变量）
- 短信模板额外有「服务商模板编号」（阿里云申请到的 `SMS_xxx`）
- 每条都能「测试发送」，console 模式会把验证码打到服务端日志

代码里取模板：

```js
const tpl = await templates.build('sms', 'verify_code', { code: '123456', minutes: 5 });
```

## 图标库

本地图标放在 `site/assets/images/icons/`，后台「联系通道」编辑时点「选择图标」即可挑选。

已内置 17 个（全部本地文件，无外链）：

| 品牌 | 通用 |
|---|---|
| wechat · whatsapp · facebook · google · linkedin · telegram · youtube · weibo · alipay | phone · mobile · mail · location · clock · fax · globe · chat |

来源：品牌图标来自 [simple-icons](https://simpleicons.org/)（CC0），通用图标来自 [Bootstrap Icons](https://icons.getbootstrap.com/)（MIT）。
需要新增图标时，把 svg/png 丢进这个目录，刷新后台就能在列表里选到。

## 上线前的安全检查

- [ ] `.env` 里 `NODE_ENV=production`
- [ ] `.env` 里**没有** `ALLOW_DEV_CODE=true`（有的话验证码会明文返回，任何人可重置任意账号密码）
- [ ] `SESSION_SECRET` 是随机长字符串，且部署后不再修改
- [ ] 用真实管理员账号登录过，并确认后台登录页不显示任何演示账号
- [ ] 数据库里没有 `admin` / `user01` 这类演示账号（`SELECT username FROM users;` 检查）
- [ ] 不要在生产环境执行 `node scripts/init-db.js --seed`（脚本已加拦截，必须 `--force` 才会写入）
- [ ] ICP 备案号已换成真实号码
- [ ] 媒体库、新闻、案例里的演示图片和示例数据已替换