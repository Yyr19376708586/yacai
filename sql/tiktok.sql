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
