# 雅彩官网 API 文档

Base URL：`http://localhost:3000/api`

统一返回格式：

```json
{ "ok": true, "data": ... }            // 成功
{ "ok": false, "error": "原因", "code": "ERR_CODE" }   // 失败
```

分页接口返回：

```json
{ "ok": true, "data": { "list": [], "total": 0, "page": 1, "pageSize": 20, "pages": 1 } }
```

鉴权：基于 `express-session` 的 Cookie（`yacai.sid`，httpOnly）。
调用方需携带 Cookie（浏览器自动；脚本用 `-WebSession` / `credentials: 'include'`）。

---

## 一、前台公开接口（无需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/public/site` | 站点配置 + 联系通道 |
| GET | `/public/categories?type=product\|news\|case\|banner` | 分类列表 |
| GET | `/public/products?category=&keyword=&page=` | 产品列表（含图集） |
| GET | `/public/products/:id` | 产品详情 |
| GET | `/public/news?category=&keyword=&page=` | 新闻列表 |
| GET | `/public/news/:id` | 新闻详情（自动 +1 浏览） |
| GET | `/public/cases?category=&page=` | 案例列表 |
| GET | `/public/cases/:id` | 案例详情 |
| GET | `/public/banners?position=` | 轮播图 |
| POST | `/public/appointments` | 提交在线预约 |
| POST | `/public/track` | 访问埋点（PV/UV 数据源） |

预约请求体：

```json
{ "name": "张先生", "phone": "13900000001", "company": "某公司", "content": "需求描述", "source": "web" }
```

埋点请求体：

```json
{ "visitorId": "uuid", "path": "/products.html", "referrer": "https://google.com" }
```

---

## 二、前台用户

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/send-code` | 发送验证码（开发环境返回 `devCode`） |
| POST | `/auth/register` | 注册 |
| POST | `/auth/login` | 登录 |
| POST | `/auth/logout` | 退出 |
| GET | `/auth/me` | 当前用户 |
| POST | `/auth/reset-password` | 找回密码 |

登录后：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/user/profile` | 我的资料 |
| PUT | `/user/profile` | 修改资料 |
| GET | `/user/orders` | 我的订单 |
| POST | `/user/orders` | 下单 |

下单请求体：

```json
{
  "productId": 1,
  "qtyKg": 200,
  "region": "cn",
  "contactName": "张先生",
  "phone": "13900000001",
  "address": "上海市…",
  "remark": "开专票"
}
```

规则：
- 起订 25 kg
- 国内单笔 ≤ 500 kg，海外 ≤ 100 kg（`.env` 可调）
- 被限制下单的账号返回 `403 ORDER_BLOCKED`，有效期内的临时限制不能下单

---

## 三、后台

### 登录

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/admin/login` | 账号密码登录 |
| POST | `/admin/logout` | 退出 |
| GET | `/admin/me` | 当前管理员 + 等级权限 |
| GET | `/admin/levels` | 权限等级列表 |

登录返回包含 `level / level_name / canWrite / canDelete`。

权限：`管理` 可写可删；`编辑` 可写不可删；`只读` 只读。
越权访问返回 `403`（`READONLY` / `NO_DELETE`）。

### 内容

| 方法 | 路径 | 说明 |
|---|---|---|
| GET/POST | `/admin/categories` | 分类列表（带使用数）/ 新建 |
| PUT/DELETE | `/admin/categories/:id` | 改名 / 删除（有数据时拒绝） |
| GET/POST | `/admin/products` | 商品列表 / 新建 |
| GET/PUT/DELETE | `/admin/products/:id` | 详情 / 修改 / 删除 |
| GET/POST | `/admin/news` | 文章列表 / 新建 |
| GET/PUT/DELETE | `/admin/news/:id` | 详情 / 修改 / 删除 |
| GET/POST | `/admin/cases` | 案例列表 / 新建 |
| PUT/DELETE | `/admin/cases/:id` | 修改 / 删除 |
| GET/POST | `/admin/banners` | 轮播列表 / 新建 |
| PUT/DELETE | `/admin/banners/:id` | 修改 / 删除 |
| GET | `/admin/media/folders` | 文件夹列表（含文件数） |
| POST | `/admin/media/folders` | 新建文件夹 |
| PUT | `/admin/media/folders/:id` | 重命名文件夹 |
| DELETE | `/admin/media/folders/:id` | 删除文件夹（文件回到未分类） |
| PUT | `/admin/media/:id` | 文件改名 / 移动到文件夹 |
| POST | `/admin/media/batch` | 批量移动 |
| GET | `/admin/media` | 媒体列表 |
| DELETE | `/admin/media/:id` | 删除记录 |
| POST | `/admin/media/upload` | 上传图片（base64） |

上传请求体：

```json
{ "name": "封面", "data": "data:image/png;base64,..." }
```

### 运营

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/orders?status=&keyword=&page=` | 订单列表 |
| GET | `/admin/orders/:id` | 订单详情（含明细与状态日志） |
| PUT | `/admin/orders/:id/status` | 改状态 |
| POST | `/admin/orders/batch-status` | 批量改状态 |
| POST | `/admin/orders/batch-delete` | 批量删除 |
| GET | `/admin/users?status=active\|banned&keyword=` | 用户列表 |
| GET | `/admin/users/:id` | 用户详情（含订单、管理员信息） |
| PUT | `/admin/users/:id` | 改资料 / 备注 |
| PUT | `/admin/users/:id/ban` | 限制下单（permanent / temp） |
| PUT | `/admin/users/:id/unban` | 解除限制 |
| POST | `/admin/users/batch-ban` | 批量限制 |
| POST | `/admin/users/batch-unban` | 批量解除 |
| POST | `/admin/users/batch-delete` | 批量删除 |
| GET | `/admin/appointments?status=` | 预约列表 |
| POST | `/admin/appointments/batch-delete` | 批量删除预约 |
| PUT | `/admin/appointments/:id/status` | 标记状态 |
| GET/POST | `/admin/contacts` | 联系通道 |
| PUT/DELETE | `/admin/contacts/:id` | 修改 / 删除 |
| GET/POST | `/admin/admins` | 管理员列表 / 新增 |
| PUT/DELETE | `/admin/admins/:id` | 修改 / 删除 |
| GET/PUT | `/admin/settings` | 站点配置 |

限制下单请求体：

```json
{ "type": "temp", "days": 7, "reason": "恶意刷单" }
```

### 统计

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/stats/dashboard?range=7d\|3m\|1y` | 仪表盘 |
| GET | `/admin/stats/traffic?range=` | PV/UV 序列 |
| GET | `/admin/stats/users?range=` | 新增趋势 / 活跃分布 / 消费 TOP5 |

统计口径：
- **PV**：`page_views` 行数（排除爬虫）
- **UV**：`COUNT(DISTINCT visitor_id)`，按天或按月分桶
- `7d` 按天、`3m` / `1y` 按月，缺失的桶补 0

---

## 四、状态码约定

| 状态码 | 场景 |
|---|---|
| 200 / 201 | 成功 |
| 400 | 参数错误、超出限购、分类被占用 |
| 401 | 未登录 / 密码错误 |
| 403 | 权限不足、账号被限制下单 |
| 404 | 资源不存在 |
| 500 | 服务端异常 |

## 消息模板（短信 / 邮件）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/admin/templates` | 列表（可带 `?channel=sms|email`），附带渲染预览 |
| POST | `/admin/templates` | 新建 |
| PUT | `/admin/templates/:id` | 修改 |
| DELETE | `/admin/templates/:id` | 删除 |
| POST | `/admin/templates/:id/test` | 测试发送（短信走真实通道，console 模式写日志） |

文案支持 `{{变量}}`，常用变量：`code` `minutes` `site` `nickname` `name` `orderNo` `product` `qty` `amount`。
程序里用 `src/utils/templates.js` 的 `build(channel, code, vars)` 取模板并渲染。

## 站点设置项（settings 表）

后台「站点设置」保存到 key-value 表，`GET /api/public/site` 会原样返回给前台。

| key | 说明 |
|---|---|
| site_name / site_short | 公司名、简称 |
| site_phone / site_email / site_address | 联系方式 |
| site_icp | ICP 备案号（页脚带工信部链接） |
| site_whatsapp | WhatsApp 号码 |
| seo_keywords / seo_description | SEO |
| order_limit_cn / order_limit_intl | 下单限购（kg） |
| footer_about | 页脚公司简介 |
| footer_hours / footer_fax | 页脚工作时间、传真 |
| footer_copyright | 页脚版权署名 |
| footer_police | 公安备案号（留空不显示） |
| footer_badges | 资质标签，`|` 分隔 |
| footer_qr | 公众号二维码图片路径（留空不显示） |