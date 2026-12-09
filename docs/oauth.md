# 第三方登录（OAuth 2.0）

登录页底部四个按钮：Google / LinkedIn / Facebook / 微信。

**没配置的渠道会自动置灰**（点击提示「暂未开通」），配好环境变量重启即可点亮，不需要改代码。

---

## 一、通用配置

`.env` 里加：

```ini
OAUTH_BASE_URL=https://yacai.cc
```

回调地址统一是：

```
https://yacai.cc/api/auth/oauth/{provider}/callback
```

四个 provider 分别是 `google` / `linkedin` / `facebook` / `wechat`。

> 本地调试时 `OAUTH_BASE_URL=http://localhost:3000`，但第三方平台通常要求公网 HTTPS 回调，所以本地一般用下面的「模拟渠道」验证流程。

---

## 二、Google

1. 打开 [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. 先建项目 → 「OAuth 同意屏幕」，用户类型选**外部**，填应用名称、支持邮箱
3. 「凭据」→ 创建凭据 → **OAuth 客户端 ID** → 应用类型选 **Web 应用**
4. 已获授权的重定向 URI 填：

   ```
   https://yacai.cc/api/auth/oauth/google/callback
   ```

5. 拿到 Client ID / Client Secret 填进 `.env`：

   ```ini
   GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=xxx
   ```

6. 同意屏幕没发布时只有测试账号能登录，正式上线要点「发布应用」

---

## 三、LinkedIn

1. 打开 [LinkedIn Developers](https://www.linkedin.com/developers/apps) → Create app
2. 关联一个 Company Page（必填）
3. 「Products」里申请 **Sign In with LinkedIn using OpenID Connect**
4. 「Auth」页签里，Authorized redirect URLs 填：

   ```
   https://yacai.cc/api/auth/oauth/linkedin/callback
   ```

5. 填入 `.env`：

   ```ini
   LINKEDIN_CLIENT_ID=xxx
   LINKEDIN_CLIENT_SECRET=xxx
   ```

> 用的是新版 OIDC 接口（`/v2/userinfo`），老的 `r_liteprofile` 接口已经废弃。

---

## 四、Facebook

1. 打开 [Meta for Developers](https://developers.facebook.com/apps) → 创建应用 → 类型选「消费者」
2. 添加产品 **Facebook 登录** → 设置
3. 「有效 OAuth 跳转 URI」填：

   ```
   https://yacai.cc/api/auth/oauth/facebook/callback
   ```

4. 「设置 → 基本」里拿 App ID / App Secret：

   ```ini
   FACEBOOK_APP_ID=xxx
   FACEBOOK_APP_SECRET=xxx
   ```

5. 应用默认是**开发模式**，只有管理员/测试员能登录；上线要在「应用审核」里申请 `email` 和 `public_profile` 权限并切换到正式模式

> 注意：Facebook 不保证返回邮箱（用户可以用手机号注册）。没有邮箱时我们只按 Facebook ID 识别账号。

---

## 五、微信（开放平台·网站应用）

1. 打开 [微信开放平台](https://open.weixin.qq.com/) → 管理中心 → 网站应用 → 创建
2. 需要**企业主体认证**（个人号不行），审核一般 1~3 个工作日
3. 授权回调域填（**只填域名，不带路径**）：

   ```
   yacai.cc
   ```

4. 审核通过后拿 AppID / AppSecret：

   ```ini
   WECHAT_APP_ID=xxx
   WECHAT_APP_SECRET=xxx
   ```

5. 回调地址：

   ```
   https://yacai.cc/api/auth/oauth/wechat/callback
   ```

> 微信登录走的是扫码（`snsapi_login`），PC 端正常；手机微信内打开时体验一般，需要的话可以再加公众号网页授权。

---

## 六、账号是怎么对应的

首次第三方登录时按这个顺序处理：

1. **已绑定过**：`users.google_id / linkedin_id / facebook_id / wechat` 里有这个 ID → 直接登录
2. **邮箱相同**：第三方返回的邮箱和已有账号一致 → 视为同一人，自动补绑，登录
3. **都没有**：新建一个账号
   - 用户名：优先用邮箱前缀，没有就用 `google_xxxx`
   - 昵称：第三方返回的名字
   - 密码：随机生成（**不能密码登录**，需要的话走「忘记密码」设置）

已登录用户也可以在「用户面板 → 绑定账号」里手动绑定/解绑（这个是自己填账号名，和 OAuth 是两套；OAuth 登录成功后写入的是同一批字段）。

---

## 七、本地怎么验证（不需要真账号）

`.env` 里加：

```ini
OAUTH_ALLOW_MOCK=true
```

然后访问：

```
http://localhost:3000/api/auth/oauth/mock
```

会走一遍和真实渠道完全相同的流程（换 token → 取用户 → 建号/绑定 → 建会话），只是用假数据。生产环境这个入口永远关闭。

验证完记得把这个变量删掉。

---

## 八、常见问题

**点按钮没反应 / 一直置灰**
- `.env` 里的 ID/Secret 没填，或填了没重启服务
- `GET /api/auth/oauth/providers` 可以直接看每个渠道的 ready 状态

**回调报 redirect_uri_mismatch**
- 平台里登记的地址必须和 `OAUTH_BASE_URL + /api/auth/oauth/{provider}/callback` **完全一致**（https、域名、大小写、结尾斜杠）

**登录后回到首页而不是原页面**
- 发起登录时带 `?next=/products.html`，回调后会跳回去
- `next` 只接受站内相对路径，防止开放重定向

**微信登录提示「返回异常」**
- 检查 AppSecret 是否正确、回调域是否已备案审核通过
- 微信接口返回的 `errmsg` 会打到服务端日志里
