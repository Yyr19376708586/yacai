# 部署到服务器

面向 Ubuntu 22.04 / Debian 12，Nginx + PM2 + MySQL。Windows Server 也可以照做，只是命令换成 Windows 版。

---

## 一、准备

服务器上装好：

```bash
# Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# MySQL 8
sudo apt install -y mysql-server

# 进程管理 + Nginx
sudo npm install -g pm2
sudo apt install -y nginx
```

把项目传到服务器，比如 `/var/www/yacai`。

---

## 二、数据库

```bash
sudo mysql -uroot -p
```

```sql
CREATE DATABASE yacai DEFAULT CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 单独建个账号，不要用 root 跑网站
CREATE USER 'yacai'@'localhost' IDENTIFIED BY '换成强密码';
GRANT ALL PRIVILEGES ON yacai.* TO 'yacai'@'localhost';
FLUSH PRIVILEGES;
```

导入表结构（**会清空同名表**，首次部署或重置演示数据时用）：

```bash
cd /var/www/yacai
node scripts/init-db.js --seed     # 带演示数据
# 或
node scripts/init-db.js            # 只要空表
```

> 已经上线有数据了，就不要再跑 `init-db`，只跑增量 SQL。

---

## 三、配置 .env

```bash
cp .env.example .env
nano .env
```

必须改的几项：

```ini
NODE_ENV=production
PORT=3000
TRUST_PROXY=1                 # 前面有 Nginx 就填 1
COOKIE_SECURE=true            # 走 HTTPS 必须 true

DB_USER=yacai
DB_PASSWORD=你的数据库密码
DB_NAME=yacai

SESSION_SECRET=用下面的命令生成
```

生成会话密钥：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **SESSION_SECRET 部署后就不要再改了**，改了等于让所有已登录的人掉线。

---

## 四、启动

```bash
mkdir -p logs
npm install --omit=dev
pm2 start ecosystem.config.js
pm2 save
pm2 startup        # 按提示执行它输出的那行命令，实现开机自启
```

检查：

```bash
curl http://127.0.0.1:3000/api/health
# {"ok":true,"data":{"status":"up",...}}
```

常用命令：

```bash
pm2 logs yacai          # 看日志
pm2 restart yacai       # 发布后重启（登录态不会丢）
pm2 reload yacai        # 平滑重载
pm2 status
```

---

## 五、Nginx 反代 + HTTPS

`/etc/nginx/sites-available/yacai`：

```nginx
server {
    listen 80;
    server_name yacai.cc www.yacai.cc;

    # 传文件走这里，别让 Node 处理静态大文件（可选，现在的量级直接反代也够）
    client_max_body_size 12m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 上传图片用的 base64，超时放宽
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }
}
```

启用 + 证书：

```bash
sudo ln -s /etc/nginx/sites-available/yacai /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 免费证书，自动续期
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d yacai.cc -d www.yacai.cc
```

> 开了 HTTPS 之后，`.env` 里的 `COOKIE_SECURE` 必须是 `true`，否则浏览器保存不了登录 Cookie。

---

## 六、发布新版本

```bash
cd /var/www/yacai
git pull                # 或重新上传
npm install --omit=dev  # package.json 有变动时
pm2 reload yacai
```

因为会话存在 MySQL 里，**重启不会让用户重新登录**。

---

## 七、常见问题

**登录后刷新又变回未登录**
- `COOKIE_SECURE=true` 但访问的是 http → 浏览器不保存 Cookie。要么上 HTTPS，要么临时设 `COOKIE_SECURE=false`
- Nginx 少了 `X-Forwarded-Proto`，`TRUST_PROXY` 又没配

**502 Bad Gateway**
- Node 没起来：`pm2 logs yacai` 看报错
- 端口不一致：`.env` 的 `PORT` 要和 Nginx 里 `proxy_pass` 对上

**连不上数据库**
- `mysql -uyacai -p` 手动试一下
- 云服务器安全组不要对公网开放 3306，只给本机

**想换成 Redis 存会话**
- 装 `redis` + `connect-redis`，把 `src/app.js` 里的 `store` 换掉即可，其他代码不用动。
- 现在的量级（单机、日活几百）用 MySQL 完全够，不用折腾。

---

## 八、目录与权限

```
/var/www/yacai
├── src/                后端
├── site/               前端静态页（含 assets/uploads 上传目录）
├── sql/                建表与演示数据
├── scripts/            初始化、加账号
├── logs/               PM2 日志
└── .env                环境变量（不要提交到 git）
```

上传目录要可写：

```bash
sudo chown -R www-data:www-data /var/www/yacai/site/assets/uploads
sudo chmod -R 755 /var/www/yacai/site/assets/uploads
```

如果 Node 进程跑在别的用户下，就把所有者改成那个用户。
