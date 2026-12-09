# 雅彩官网 · 数据库结构

> 共 **23** 张表、**220** 个字段、**18** 条外键关系

数据库：`yacai`　字符集：`utf8mb4`　引擎：`InnoDB`

---

## admin_levels

*管理员等级与权限模板*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | tinyint unsigned | N | PK |  |  |
| `level` | tinyint unsigned | N | UNI |  | 等级值，越小权限越高 |
| `name` | varchar(30) | N |  |  | 等级名称 |
| `description` | varchar(200) | Y |  |  |  |
| `permissions` | json | N |  |  | 模块权限键数组 |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## admin_login_logs

*管理员登录日志*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | bigint unsigned | N | PK |  |  |
| `admin_id` | int unsigned | N | IDX |  |  |
| `ip` | varchar(45) | Y |  |  |  |
| `user_agent` | varchar(255) | Y |  |  |  |
| `success` | tinyint | N |  | 1 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `admin_id` → `admins.id`

## admin_operation_logs

*后台操作日志*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | bigint unsigned | N | PK |  |  |
| `admin_id` | int unsigned | N | IDX |  |  |
| `module` | varchar(30) | N | IDX |  |  |
| `action` | varchar(30) | N |  |  | create/update/delete/login... |
| `target_type` | varchar(30) | Y |  |  |  |
| `target_id` | int unsigned | Y |  |  |  |
| `detail` | text | Y |  |  |  |
| `ip` | varchar(45) | Y |  |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `admin_id` → `admins.id`

## admins

*后台管理员*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `username` | varchar(50) | N | UNI |  |  |
| `password` | varchar(255) | N |  |  | bcrypt |
| `real_name` | varchar(50) | Y |  |  |  |
| `avatar` | varchar(255) | Y |  |  |  |
| `email` | varchar(100) | Y |  |  |  |
| `phone` | varchar(30) | Y |  |  |  |
| `level` | tinyint unsigned | N | IDX | 3 |  |
| `status` | tinyint | N |  | 1 | 1正常 0禁用 |
| `last_login_at` | datetime | Y |  |  |  |
| `last_login_ip` | varchar(45) | Y |  |  |  |
| `login_count` | int unsigned | N |  | 0 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `level` → `admin_levels.level`

## appointments

*在线预约*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `user_id` | int unsigned | Y | IDX |  | 登录用户可关联 |
| `name` | varchar(50) | N |  |  |  |
| `phone` | varchar(30) | N |  |  |  |
| `email` | varchar(100) | Y |  |  |  |
| `company` | varchar(100) | Y |  |  |  |
| `content` | text | N |  |  | 需求描述 |
| `source_page` | varchar(30) | N |  | appointment |  |
| `status` | tinyint | N | IDX | 0 | 0待处理 1已联系 2已成交 3已关闭 |
| `handled_by` | int unsigned | Y | IDX |  |  |
| `handled_at` | datetime | Y |  |  |  |
| `remark` | varchar(500) | Y |  |  |  |
| `ip` | varchar(45) | Y |  |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `handled_by` → `admins.id`；`user_id` → `users.id`

## banners

*轮播图/广告位*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `position` | varchar(30) | N | IDX | home_top | 位置：home_top/home_mid/about... |
| `title` | varchar(100) | Y |  |  |  |
| `image` | varchar(255) | N |  |  |  |
| `link` | varchar(255) | Y |  |  |  |
| `sort` | int | N |  | 0 |  |
| `is_active` | tinyint | N |  | 1 |  |
| `start_at` | datetime | Y |  |  |  |
| `end_at` | datetime | Y |  |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## case_categories

*工程案例分类*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `name` | varchar(50) | N |  |  |  |
| `slug` | varchar(50) | N | UNI |  |  |
| `sort` | int | N |  | 0 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## cases

*工程案例*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `category_id` | int unsigned | Y | IDX |  |  |
| `title` | varchar(150) | N |  |  |  |
| `client_name` | varchar(100) | Y |  |  | 客户名称 |
| `industry` | varchar(50) | Y |  |  | 行业 |
| `cover` | varchar(255) | Y |  |  |  |
| `summary` | varchar(500) | Y |  |  |  |
| `content` | longtext | Y |  |  |  |
| `sort` | int unsigned | N |  | 0 |  |
| `views` | int unsigned | N |  | 0 |  |
| `is_published` | tinyint | N | IDX | 1 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `category_id` → `case_categories.id`

## contact_channels

*联系方式配置*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `type` | varchar(20) | N | IDX |  | phone/mobile/email/wechat/official/map/qq/fax/hours |
| `title` | varchar(50) | N |  |  |  |
| `value` | varchar(255) | N |  |  |  |
| `extra` | text | Y |  |  | 附加信息，如地图坐标、二维码图片路径 |
| `sort` | int | N |  | 0 |  |
| `is_visible` | tinyint | N |  | 1 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## media

*媒体资源库*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `filename` | varchar(255) | N |  |  | 原始文件名 |
| `path` | varchar(255) | N |  |  | 相对路径 /uploads/... |
| `mime` | varchar(100) | Y |  |  |  |
| `size` | int unsigned | N |  | 0 | 字节 |
| `width` | int unsigned | Y |  |  |  |
| `height` | int unsigned | Y |  |  |  |
| `module` | varchar(30) | Y | IDX |  | 所属模块：product/news/case/banner |
| `uploader_admin_id` | int unsigned | Y | IDX |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `uploader_admin_id` → `admins.id`

## news

*新闻资讯*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `category_id` | int unsigned | Y | IDX |  |  |
| `title` | varchar(200) | N |  |  |  |
| `cover` | varchar(255) | Y |  |  |  |
| `summary` | varchar(500) | Y |  |  |  |
| `content` | longtext | Y |  |  |  |
| `author_admin_id` | int unsigned | Y | IDX |  |  |
| `views` | int unsigned | N |  | 0 |  |
| `is_published` | tinyint | N | IDX | 1 |  |
| `is_top` | tinyint | N |  | 0 |  |
| `published_at` | datetime | Y |  |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `author_admin_id` → `admins.id`；`category_id` → `news_categories.id`

## news_categories

*新闻分类*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `name` | varchar(50) | N |  |  |  |
| `slug` | varchar(50) | N | UNI |  |  |
| `sort` | int | N |  | 0 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## order_items

*订单明细*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `order_id` | int unsigned | N | IDX |  |  |
| `product_id` | int unsigned | Y | IDX |  |  |
| `product_title` | varchar(150) | N |  |  | 下单时快照 |
| `product_cover` | varchar(255) | Y |  |  |  |
| `price` | decimal(10,2) | N |  | 0.00 |  |
| `quantity` | decimal(10,2) | N |  | 1.00 |  |
| `subtotal` | decimal(12,2) | N |  | 0.00 |  |

**外键：** `order_id` → `orders.id`；`product_id` → `products.id`

## order_status_logs

*订单状态变更记录*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | bigint unsigned | N | PK |  |  |
| `order_id` | int unsigned | N | IDX |  |  |
| `from_status` | tinyint | Y |  |  |  |
| `to_status` | tinyint | N |  |  |  |
| `operator_type` | tinyint | N |  | 1 | 1管理员 2用户 3系统 |
| `operator_id` | int unsigned | Y |  |  |  |
| `remark` | varchar(255) | Y |  |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `order_id` → `orders.id`

## orders

*订单*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `order_no` | varchar(32) | N | UNI |  | 业务单号 |
| `user_id` | int unsigned | N | IDX |  |  |
| `contact_name` | varchar(50) | N |  |  |  |
| `contact_phone` | varchar(30) | N |  |  |  |
| `contact_address` | varchar(255) | Y |  |  |  |
| `total_amount` | decimal(12,2) | N |  | 0.00 |  |
| `status` | tinyint | N | IDX | 0 | 0未接收/待处理 1已确认 2已发货 3已收货 4已取消 |
| `remark` | varchar(500) | Y |  |  | 用户备注 |
| `admin_remark` | varchar(500) | Y |  |  | 后台备注 |
| `confirmed_at` | datetime | Y |  |  |  |
| `shipped_at` | datetime | Y |  |  |  |
| `received_at` | datetime | Y |  |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `user_id` → `users.id`

## pages

*单页内容与 SEO*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `slug` | varchar(50) | N | UNI |  | index/about/culture/contact... |
| `title` | varchar(150) | Y |  |  |  |
| `keywords` | varchar(255) | Y |  |  |  |
| `description` | varchar(500) | Y |  |  |  |
| `content` | longtext | Y |  |  |  |
| `is_published` | tinyint | N |  | 1 |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## product_categories

*产品分类*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `name` | varchar(50) | N |  |  |  |
| `slug` | varchar(50) | N | UNI |  |  |
| `cover` | varchar(255) | Y |  |  |  |
| `description` | varchar(255) | Y |  |  |  |
| `sort` | int | N |  | 0 |  |
| `status` | tinyint | N |  | 1 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## product_images

*产品图片*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `product_id` | int unsigned | N | IDX |  |  |
| `image` | varchar(255) | N |  |  |  |
| `sort` | int | N |  | 0 |  |

**外键：** `product_id` → `products.id`

## products

*产品*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `category_id` | int unsigned | Y | IDX |  |  |
| `title` | varchar(150) | N |  |  |  |
| `subtitle` | varchar(150) | Y |  |  |  |
| `cover` | varchar(255) | Y |  |  |  |
| `summary` | varchar(500) | Y |  |  |  |
| `content` | longtext | Y |  |  |  |
| `price` | decimal(10,2) | N |  | 0.00 | 单价，0 表示面议 |
| `market_price` | decimal(10,2) | Y |  |  |  |
| `unit` | varchar(20) | N |  | 吨 |  |
| `min_order_qty` | decimal(10,2) | N |  | 1.00 |  |
| `stock` | decimal(12,2) | N |  | 0.00 |  |
| `views` | int unsigned | N |  | 0 |  |
| `sales` | int unsigned | N |  | 0 |  |
| `is_published` | tinyint | N | IDX | 1 |  |
| `is_recommended` | tinyint | N |  | 0 |  |
| `sort` | int | N |  | 0 |  |
| `created_by` | int unsigned | Y | IDX |  |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `created_by` → `admins.id`；`category_id` → `product_categories.id`

## settings

*站点配置*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `k` | varchar(50) | N | PK |  |  |
| `v` | text | Y |  |  |  |
| `remark` | varchar(200) | Y |  |  |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

## user_login_logs

*用户登录日志*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | bigint unsigned | N | PK |  |  |
| `user_id` | int unsigned | N | IDX |  |  |
| `ip` | varchar(45) | Y |  |  |  |
| `user_agent` | varchar(255) | Y |  |  |  |
| `success` | tinyint | N |  | 1 |  |
| `created_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

**外键：** `user_id` → `users.id`

## user_traffic_daily

*用户每日流量统计*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | bigint unsigned | N | PK |  |  |
| `user_id` | int unsigned | N | IDX |  |  |
| `stat_date` | date | N | IDX |  |  |
| `page_views` | int unsigned | N |  | 0 |  |
| `order_count` | int unsigned | N |  | 0 |  |
| `login_count` | int unsigned | N |  | 0 |  |
| `last_active_at` | datetime | Y |  |  |  |

**外键：** `user_id` → `users.id`

## users

*前台注册用户*

| 字段 | 类型 | 空 | 键 | 默认 | 说明 |
|---|---|---|---|---|---|
| `id` | int unsigned | N | PK |  |  |
| `username` | varchar(50) | N | UNI |  |  |
| `password` | varchar(255) | N |  |  |  |
| `nickname` | varchar(50) | Y |  |  |  |
| `avatar` | varchar(255) | Y |  |  |  |
| `phone` | varchar(30) | Y | IDX |  |  |
| `email` | varchar(100) | Y |  |  |  |
| `gender` | tinyint | N |  | 0 | 0未知 1男 2女 |
| `company` | varchar(100) | Y |  |  |  |
| `status` | tinyint | N | IDX | 1 | 1正常 0封禁 |
| `ban_reason` | varchar(200) | Y |  |  |  |
| `ban_until` | datetime | Y |  |  | NULL 表示永久 |
| `last_login_at` | datetime | Y |  |  |  |
| `last_login_ip` | varchar(45) | Y |  |  |  |
| `login_count` | int unsigned | N |  | 0 |  |
| `register_ip` | varchar(45) | Y |  |  |  |
| `created_at` | datetime | N | IDX | CURRENT_TIMESTAMP |  |
| `updated_at` | datetime | N |  | CURRENT_TIMESTAMP |  |

