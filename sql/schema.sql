-- ==========================================================
-- 雅彩官网数据库结构 v2
-- MySQL 8.0+ / utf8mb4
-- 与当前后台功能对齐：三级权限、分类字典、限单类型、媒体库、访问统计
-- ==========================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `page_views`;
DROP TABLE IF EXISTS `sessions`;
DROP TABLE IF EXISTS `settings`;
DROP TABLE IF EXISTS `contact_channels`;
DROP TABLE IF EXISTS `appointments`;
DROP TABLE IF EXISTS `media`;
DROP TABLE IF EXISTS `media_folders`;
DROP TABLE IF EXISTS `banners`;
DROP TABLE IF EXISTS `cases`;
DROP TABLE IF EXISTS `news`;
DROP TABLE IF EXISTS `order_status_logs`;
DROP TABLE IF EXISTS `order_items`;
DROP TABLE IF EXISTS `orders`;
DROP TABLE IF EXISTS `product_images`;
DROP TABLE IF EXISTS `products`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `user_addresses`;
DROP TABLE IF EXISTS `user_traffic_daily`;
DROP TABLE IF EXISTS `user_login_logs`;
DROP TABLE IF EXISTS `admin_operation_logs`;
DROP TABLE IF EXISTS `admin_login_logs`;
DROP TABLE IF EXISTS `admins`;
DROP TABLE IF EXISTS `admin_levels`;
DROP TABLE IF EXISTS `users`;

SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------
-- 1. 管理员等级（三级：管理 / 编辑 / 只读）
-- ----------------------------------------------------------
CREATE TABLE `admin_levels` (
  `id`          TINYINT UNSIGNED NOT NULL,
  `code`        VARCHAR(20)      NOT NULL COMMENT 'manage / edit / readonly',
  `name`        VARCHAR(30)      NOT NULL,
  `can_write`   TINYINT(1)       NOT NULL DEFAULT 0 COMMENT '能否新增/编辑',
  `can_delete`  TINYINT(1)       NOT NULL DEFAULT 0 COMMENT '能否删除',
  `description` VARCHAR(100)     DEFAULT NULL,
  `created_at`  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='后台权限等级';

-- ----------------------------------------------------------
-- 2. 前台用户
-- ----------------------------------------------------------
CREATE TABLE `users` (
  `id`            INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  `username`      VARCHAR(50)    NOT NULL COMMENT '登录账号',
  `password_hash` VARCHAR(100)   NOT NULL,
  `nickname`      VARCHAR(50)    NOT NULL,
  `phone`         VARCHAR(30)    DEFAULT NULL,
  `email`         VARCHAR(100)   DEFAULT NULL,
  `company`       VARCHAR(100)   DEFAULT NULL,
  `region`        VARCHAR(50)    DEFAULT NULL,
  `avatar`        VARCHAR(255)   DEFAULT NULL,

  `status`        TINYINT(1)     NOT NULL DEFAULT 1 COMMENT '1 正常 / 0 限制下单',
  `ban_type`      ENUM('permanent','temp') DEFAULT NULL,
  `ban_until`     DATE           DEFAULT NULL,
  `ban_reason`    VARCHAR(100)   DEFAULT NULL,
  `admin_note`    VARCHAR(200)   DEFAULT NULL COMMENT '后台备注，前台不可见',

  `wechat`        VARCHAR(50)    DEFAULT NULL,
  `google_id`     VARCHAR(80)    DEFAULT NULL,
  `facebook_id`   VARCHAR(80)    DEFAULT NULL,
  `linkedin_id`   VARCHAR(80)    DEFAULT NULL,

  `activity`      TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '0 沉睡 1 低 2 中 3 高',
  `orders_count`  INT UNSIGNED   NOT NULL DEFAULT 0,
  `total_amount`  DECIMAL(12,2)  NOT NULL DEFAULT 0.00,
  `last_login_at` DATETIME       DEFAULT NULL,
  `login_count`   INT UNSIGNED   NOT NULL DEFAULT 0,

  `created_at`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username` (`username`),
  UNIQUE KEY `uk_phone` (`phone`),
  KEY `idx_status` (`status`),
  KEY `idx_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='前台注册用户';

-- ----------------------------------------------------------
-- 3. 后台管理员
-- ----------------------------------------------------------
CREATE TABLE `admins` (
  `id`            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `user_id`       INT UNSIGNED  NOT NULL COMMENT '授权的前台用户，账号密码统一在 users 表',
  `level_id`      TINYINT UNSIGNED NOT NULL DEFAULT 3 COMMENT '1 管理 / 2 编辑 / 3 只读',
  `status`        TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '1 启用 / 0 停用',
  `last_login_at` DATETIME      DEFAULT NULL,
  `login_count`   INT UNSIGNED  NOT NULL DEFAULT 0,
  `created_at`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user` (`user_id`),
  KEY `idx_level` (`level_id`),
  CONSTRAINT `fk_admin_user`  FOREIGN KEY (`user_id`)  REFERENCES `users` (`id`)        ON DELETE CASCADE,
  CONSTRAINT `fk_admin_level` FOREIGN KEY (`level_id`) REFERENCES `admin_levels` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='后台管理授权（账号即前台用户）';

-- ----------------------------------------------------------
-- 4. 登录与操作日志
-- ----------------------------------------------------------
CREATE TABLE `admin_login_logs` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_id`   INT UNSIGNED    NOT NULL,
  `ip`         VARCHAR(45)     DEFAULT NULL,
  `ua`         VARCHAR(255)    DEFAULT NULL,
  `success`    TINYINT(1)      NOT NULL DEFAULT 1,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_admin_time` (`admin_id`, `created_at`),
  CONSTRAINT `fk_all_admin` FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='后台登录日志';

CREATE TABLE `admin_operation_logs` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `admin_id`   INT UNSIGNED    NOT NULL,
  `module`     VARCHAR(30)     NOT NULL,
  `action`     VARCHAR(20)     NOT NULL COMMENT 'create / update / delete',
  `target_id`  VARCHAR(50)     DEFAULT NULL,
  `detail`     TEXT            DEFAULT NULL,
  `ip`         VARCHAR(45)     DEFAULT NULL,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_admin_time` (`admin_id`, `created_at`),
  KEY `idx_module` (`module`),
  CONSTRAINT `fk_aol_admin` FOREIGN KEY (`admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='后台操作审计';

CREATE TABLE `user_login_logs` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED    NOT NULL,
  `ip`         VARCHAR(45)     DEFAULT NULL,
  `ua`         VARCHAR(255)    DEFAULT NULL,
  `success`    TINYINT(1)      NOT NULL DEFAULT 1,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_time` (`user_id`, `created_at`),
  CONSTRAINT `fk_ull_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户登录日志';

CREATE TABLE `user_traffic_daily` (
  `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`        INT UNSIGNED    NOT NULL,
  `stat_date`      DATE            NOT NULL,
  `page_views`     INT UNSIGNED    NOT NULL DEFAULT 0,
  `order_count`    INT UNSIGNED    NOT NULL DEFAULT 0,
  `login_count`    INT UNSIGNED    NOT NULL DEFAULT 0,
  `last_active_at` DATETIME        DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_date` (`user_id`, `stat_date`),
  KEY `idx_date` (`stat_date`),
  CONSTRAINT `fk_utd_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户每日活跃统计';

-- ----------------------------------------------------------
CREATE TABLE `user_addresses` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `receiver`   VARCHAR(50)  NOT NULL COMMENT '收货人',
  `phone`      VARCHAR(30)  NOT NULL,
  `province`   VARCHAR(50)  DEFAULT NULL,
  `city`       VARCHAR(50)  DEFAULT NULL,
  `district`   VARCHAR(50)  DEFAULT NULL,
  `detail`     VARCHAR(255) NOT NULL COMMENT '详细地址',
  `is_default` TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user` (`user_id`),
  CONSTRAINT `fk_addr_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户收货地址';

-- 5. 分类字典（商品 / 新闻 / 案例 / 轮播位置）
-- ----------------------------------------------------------
CREATE TABLE `categories` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `type`       ENUM('product','news','case','banner') NOT NULL,
  `name`       VARCHAR(50)  NOT NULL,
  `sort`       INT          NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_type_name` (`type`, `name`),
  KEY `idx_type` (`type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分类字典';

-- ----------------------------------------------------------
-- 6. 商品
-- ----------------------------------------------------------
CREATE TABLE `products` (
  `id`          INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `category_id` INT UNSIGNED  DEFAULT NULL,
  `title`       VARCHAR(100)  NOT NULL,
  `subtitle`    VARCHAR(100)  DEFAULT NULL,
  `price`       DECIMAL(10,2) NOT NULL DEFAULT 0.00 COMMENT '元/吨',
  `unit`        VARCHAR(10)   NOT NULL DEFAULT '吨',
  `cover`       VARCHAR(255)  DEFAULT NULL,
  `detail`      LONGTEXT      DEFAULT NULL COMMENT '富文本详情',
  `status`      TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '1 上架 0 下架',
  `sort`        INT           NOT NULL DEFAULT 0,
  `sales`       INT UNSIGNED  NOT NULL DEFAULT 0,
  `created_at`  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category_id`),
  KEY `idx_status_sort` (`status`, `sort`),
  CONSTRAINT `fk_product_cat` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='产品';

CREATE TABLE `product_images` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` INT UNSIGNED NOT NULL,
  `path`       VARCHAR(255) NOT NULL,
  `sort`       INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_product` (`product_id`),
  CONSTRAINT `fk_pi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='产品图集';

-- ----------------------------------------------------------
-- 7. 订单
-- ----------------------------------------------------------
CREATE TABLE `orders` (
  `id`           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `order_no`     VARCHAR(30)   NOT NULL,
  `user_id`      INT UNSIGNED  DEFAULT NULL,
  `contact_name` VARCHAR(50)   NOT NULL,
  `phone`        VARCHAR(30)   NOT NULL,
  `region`       ENUM('cn','intl') NOT NULL DEFAULT 'cn',
  `address`      VARCHAR(255)  DEFAULT NULL,
  `remark`       VARCHAR(255)  DEFAULT NULL,
  `amount`       DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `status`       TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0待处理 1已确认 2已发货 3已收货 4已结款 5已取消',
  `pay_method`   VARCHAR(30)   DEFAULT NULL,
  `created_at`   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_order_no` (`order_no`),
  KEY `idx_user` (`user_id`),
  KEY `idx_status_time` (`status`, `created_at`),
  CONSTRAINT `fk_order_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单';

CREATE TABLE `order_items` (
  `id`         INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `order_id`   INT UNSIGNED  NOT NULL,
  `product_id` INT UNSIGNED  DEFAULT NULL,
  `title`      VARCHAR(100)  NOT NULL COMMENT '下单时的商品名快照',
  `price`      DECIMAL(10,2) NOT NULL COMMENT '单价（元/吨）',
  `qty_kg`     DECIMAL(10,2) NOT NULL COMMENT '数量（公斤）',
  `subtotal`   DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_order` (`order_id`),
  CONSTRAINT `fk_oi_order`   FOREIGN KEY (`order_id`)   REFERENCES `orders` (`id`)   ON DELETE CASCADE,
  CONSTRAINT `fk_oi_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单明细';

CREATE TABLE `order_status_logs` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id`    INT UNSIGNED    NOT NULL,
  `from_status` TINYINT UNSIGNED DEFAULT NULL,
  `to_status`   TINYINT UNSIGNED NOT NULL,
  `admin_id`    INT UNSIGNED    DEFAULT NULL,
  `remark`      VARCHAR(255)    DEFAULT NULL,
  `created_at`  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_order` (`order_id`),
  CONSTRAINT `fk_osl_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='订单状态变更记录';

-- ----------------------------------------------------------
-- 8. 内容
-- ----------------------------------------------------------
CREATE TABLE `news` (
  `id`           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id`  INT UNSIGNED DEFAULT NULL,
  `title`        VARCHAR(150) NOT NULL,
  `cover`        VARCHAR(255) DEFAULT NULL,
  `summary`      VARCHAR(255) DEFAULT NULL,
  `content`      LONGTEXT     DEFAULT NULL,
  `status`       TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1 发布 0 草稿',
  `is_top`       TINYINT(1)   NOT NULL DEFAULT 0,
  `views`        INT UNSIGNED NOT NULL DEFAULT 0,
  `published_at` DATE         DEFAULT NULL,
  `created_at`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category_id`),
  KEY `idx_status_time` (`status`, `published_at`),
  CONSTRAINT `fk_news_cat` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='新闻文章';

CREATE TABLE `cases` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id` INT UNSIGNED DEFAULT NULL,
  `title`       VARCHAR(150) NOT NULL,
  `client`      VARCHAR(100) DEFAULT NULL,
  `cover`       VARCHAR(255) DEFAULT NULL,
  `summary`     VARCHAR(255) DEFAULT NULL,
  `content`     LONGTEXT     DEFAULT NULL,
  `status`      TINYINT(1)   NOT NULL DEFAULT 1,
  `views`       INT UNSIGNED NOT NULL DEFAULT 0,
  `sort`        INT          NOT NULL DEFAULT 0,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_category` (`category_id`),
  CONSTRAINT `fk_case_cat` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='工程案例';

CREATE TABLE `banners` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title`      VARCHAR(100) NOT NULL,
  `position`   VARCHAR(50)  NOT NULL DEFAULT '首页首屏',
  `image`      VARCHAR(255) NOT NULL,
  `link`       VARCHAR(255) DEFAULT NULL,
  `sort`       INT          NOT NULL DEFAULT 0,
  `active`     TINYINT(1)   NOT NULL DEFAULT 1,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_position` (`position`, `sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='轮播图';

-- ----------------------------------------------------------
-- 9. 媒体库
-- ----------------------------------------------------------
CREATE TABLE `media_folders` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`       VARCHAR(50)  NOT NULL,
  `sort`       INT          NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='媒体库文件夹';

CREATE TABLE `media` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(120) NOT NULL,
  `folder_id`   INT UNSIGNED DEFAULT NULL COMMENT '所属文件夹，NULL 为未分类',
  `path`        VARCHAR(255) NOT NULL,
  `type`        VARCHAR(20)  NOT NULL DEFAULT 'image',
  `size`        INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '字节',
  `uploaded_by` INT UNSIGNED DEFAULT NULL,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_path` (`path`),
  KEY `idx_created` (`created_at`),
  KEY `idx_folder` (`folder_id`),
  CONSTRAINT `fk_media_folder` FOREIGN KEY (`folder_id`) REFERENCES `media_folders` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='媒体文件';

-- ----------------------------------------------------------
-- 10. 客户联系
-- ----------------------------------------------------------
CREATE TABLE `appointments` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(50)  NOT NULL,
  `phone`       VARCHAR(30)  NOT NULL,
  `company`     VARCHAR(100) DEFAULT NULL,
  `content`     VARCHAR(500) DEFAULT NULL,
  `source`      ENUM('web','contact') NOT NULL DEFAULT 'web',
  `status`      TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0待处理 1已联系 2已成交 3已关闭',
  `handled_by`  VARCHAR(50)  DEFAULT NULL,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_status_time` (`status`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='在线预约/留言';

CREATE TABLE `contact_channels` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `type`          VARCHAR(20)  NOT NULL COMMENT 'phone/mobile/email/wechat/official/address/hours/fax',
  `title`         VARCHAR(50)  NOT NULL,
  `channel_value` VARCHAR(255) NOT NULL,
  `icon`          VARCHAR(255) DEFAULT NULL COMMENT '图标路径或 emoji，为空时按 type 兜底',
  `visible`       TINYINT(1)   NOT NULL DEFAULT 1,
  `sort`          INT          NOT NULL DEFAULT 0,
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sort` (`sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='联系通道';

-- ----------------------------------------------------------
-- 11. 站点配置
-- ----------------------------------------------------------
CREATE TABLE `settings` (
  `skey`       VARCHAR(64) NOT NULL,
  `svalue`     TEXT        DEFAULT NULL,
  `updated_at` DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`skey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='键值配置';

-- ----------------------------------------------------------
-- 12. 访问统计
-- ----------------------------------------------------------
CREATE TABLE `page_views` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `visitor_id` CHAR(36)        NOT NULL COMMENT '前端 localStorage 生成',
  `path`       VARCHAR(191)    NOT NULL,
  `referrer`   VARCHAR(255)    DEFAULT NULL,
  `ua`         VARCHAR(255)    DEFAULT NULL,
  `ip`         VARCHAR(45)     DEFAULT NULL,
  `is_bot`     TINYINT(1)      NOT NULL DEFAULT 0,
  `created_at` DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_created` (`created_at`),
  KEY `idx_visitor_time` (`visitor_id`, `created_at`),
  KEY `idx_path` (`path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='页面访问明细（PV/UV 数据源）';

-- ----------------------------------------------------------
-- 会话（express-session 存储，服务重启不掉线）
-- ----------------------------------------------------------
CREATE TABLE `sessions` (
  `sid`     VARCHAR(128)    NOT NULL,
  `data`    MEDIUMTEXT      NOT NULL COMMENT '序列化后的 session JSON',
  `expires` BIGINT UNSIGNED NOT NULL COMMENT '过期时间，毫秒时间戳',
  PRIMARY KEY (`sid`),
  KEY `idx_expires` (`expires`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='登录会话';
-- ----------------------------------------------------------
-- 短信 / 邮件文案模板
-- ----------------------------------------------------------
CREATE TABLE `message_templates` (
  `id`                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `channel`           ENUM('sms','email') NOT NULL COMMENT '短信 / 邮件',
  `code`              VARCHAR(50)  NOT NULL COMMENT '程序调用标识',
  `name`              VARCHAR(80)  NOT NULL,
  `subject`           VARCHAR(200) DEFAULT NULL COMMENT '邮件标题',
  `body`              TEXT         NOT NULL COMMENT '文案，支持 {{变量}}',
  `provider_template` VARCHAR(80)  DEFAULT NULL COMMENT '短信服务商模板编号',
  `enabled`           TINYINT(1)   NOT NULL DEFAULT 1,
  `remark`            VARCHAR(200) DEFAULT NULL,
  `updated_at`        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_channel_code` (`channel`,`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='短信/邮件文案模板';

-- 短信 / 邮件收发记录（后台「日志中心」用）
CREATE TABLE IF NOT EXISTS `message_logs` (
    `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `channel`    ENUM('sms','email') NOT NULL COMMENT '短信 / 邮件',
    `scene`      VARCHAR(40)  NOT NULL DEFAULT '' COMMENT '业务场景：verify_code / welcome / order / appointment / test',
    `account`    VARCHAR(120) NOT NULL COMMENT '接收手机号或邮箱',
    `subject`    VARCHAR(200) DEFAULT NULL COMMENT '邮件标题',
    `content`    TEXT         DEFAULT NULL COMMENT '内容摘要（验证码已打码）',
    `status`     ENUM('ok','fail') NOT NULL DEFAULT 'ok',
    `provider`   VARCHAR(40)  DEFAULT NULL COMMENT 'aliyun-pnvs / smtp / console',
    `biz_id`     VARCHAR(80)  DEFAULT NULL COMMENT '服务商流水号',
    `error`      VARCHAR(255) DEFAULT NULL COMMENT '失败原因',
    `ip`         VARCHAR(64)  DEFAULT NULL,
    `user_id`    INT UNSIGNED DEFAULT NULL,
    `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_channel_time` (`channel`, `created_at`),
    KEY `idx_status` (`status`),
    KEY `idx_account` (`account`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='短信/邮件收发记录';


-- 视频：可挂到商品上，也可独立作为社媒视频
CREATE TABLE IF NOT EXISTS `videos` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` INT UNSIGNED DEFAULT NULL COMMENT 'NULL=社媒视频，不绑定商品',
  `platform`   VARCHAR(20)  NOT NULL DEFAULT 'tiktok' COMMENT 'tiktok/douyin/youtube/other',
  `title`      VARCHAR(120) NOT NULL DEFAULT '',
  `title_en`   VARCHAR(160) DEFAULT NULL,
  `url`        VARCHAR(500) NOT NULL,
  `cover`      VARCHAR(255) DEFAULT NULL,
  `sort`       INT          NOT NULL DEFAULT 0,
  `status`     TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1 显示 0 隐藏',
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_product` (`product_id`),
  KEY `idx_status_sort` (`status`, `sort`),
  CONSTRAINT `fk_video_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='视频（商品关联 / 社媒展示）';


-- TikTok 发布授权（单行配置表）
CREATE TABLE IF NOT EXISTS `tiktok_auth` (
  `id`            TINYINT      NOT NULL DEFAULT 1,
  `client_key`    VARCHAR(128) DEFAULT NULL,
  `client_secret` VARCHAR(255) DEFAULT NULL,
  `access_token`  VARCHAR(2048) DEFAULT NULL,
  `refresh_token` VARCHAR(2048) DEFAULT NULL,
  `open_id`       VARCHAR(128) DEFAULT NULL,
  `scope`         VARCHAR(255) DEFAULT NULL,
  `expires_at`    DATETIME     DEFAULT NULL,
  `display_name`  VARCHAR(120) DEFAULT NULL,
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='TikTok 开发者应用与授权';
