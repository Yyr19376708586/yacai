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
