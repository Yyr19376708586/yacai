-- 视频本地文件：上传或下载后存在这里，前台用 HTML5 播放
ALTER TABLE `videos` ADD COLUMN `file` VARCHAR(255) DEFAULT NULL COMMENT '本地视频路径' AFTER `cover`;