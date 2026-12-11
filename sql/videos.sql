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
