/**
 * PM2 配置（生产环境进程管理）
 *
 * 用法：
 *   npm install -g pm2
 *   pm2 start ecosystem.config.js
 *   pm2 save && pm2 startup     # 开机自启
 *
 * 常用命令：
 *   pm2 logs yacai        看日志
 *   pm2 restart yacai     发布后重启（会话存 MySQL，不会掉登录）
 *   pm2 reload yacai      平滑重载
 *   pm2 monit             监控
 */
module.exports = {
  apps: [
    {
      name: 'yacai',
      script: 'src/app.js',
      cwd: __dirname,

      // 单进程即可。要多进程时改成 'max'，
      // 会话已在 MySQL 里，多进程之间可以共享登录态。
      instances: 1,
      exec_mode: 'fork',

      env: {
        NODE_ENV: 'production',
        PORT: 3000
      },

      // 内存超过 500M 自动重启，兜底防泄漏
      max_memory_restart: '500M',

      // 日志（PM2 默认放 ~/.pm2/logs，这里固定到项目目录便于排查）
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      merge_logs: true,
      time: true,

      // 优雅退出：给进程 10 秒处理完在途请求
      kill_timeout: 10000,
      wait_ready: false,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000
    }
  ]
};
