# PaymentGo 桌面登录参考服务

这是独立的 UAT 契约验证模块。它不启动监听器，不提供 W3 身份，不在桌面发行包运行。内网 AuthController、DesktopAuthorizationService、SessionService、企业网关及生产数据库均待对接。只在隔离临时库运行 SQL。

## 复测

在仓库根目录使用 Node 24.24.0，无需安装依赖。第二条命令只访问本机 IPv4 回环。

```sh
node --test tests/account/server.test.mjs
node --test tests/account/server-fixture.test.mjs
```

第一项测试组包含 16 个工作线程、16 个独立 SQLite 连接竞争同一票据。数据库触发器分别验证签发、批量撤销中途出错时的事务回滚。关闭再打开数据库后，测试会复核旧令牌及重新登录结果。第二项在独立进程内走完整 HTTP 表单、换票、本人查询、换人和撤销复验。它使用合成身份，不涉及企业认证、Windows 协议唤醒或 PostgreSQL。

## 接入约定

服务端宿主在固定且获准的 HTTPS 入口创建专用的 `node:sqlite` 连接，注入受信网关。网关负责核验企业身份、登录回调、浏览器事务、应用准入和本人确认。禁止把请求头、IP、查询串、客户端给出的账号或浏览器跳转本身当作身份。网关必须实现以下三个方法。

- `begin({clientId, state, browserKey, expiresAt}, req)` 建立独立浏览器事务。服务端保存映射，用受保护的 HttpOnly、Secure Cookie 和防跨站请求措施绑定发起浏览器。可返回固定的获准跳转 `{status: 303, location, cookie}` 或同源确认页 `{status: 200, type: 'text/html', body, cookie}`。不得把 browserKey 放在页面或 URL 中。
- `verifyApproval(req)` 在企业回调及用户确认都已通过后，返回 `{authenticated: true, approved: true, clientId, state, browserKey, accountId}`。从受信映射恢复应用及账号，从浏览器事务恢复关联值。拒绝时返回空值。企业回调地址与桌面交接链接各自固定。
- `lookup(accountId, clientId)` 同步返回 `{id, displayName, enabled: true, authorized: true}`，授权、换票及每次本人查询都会复核。明确停用或撤权时，返回原账号的有效 `id` 及 `enabled: false` 或 `authorized: false`。临时故障时抛出异常，禁止用停用标志代替未知结果。对接异步数据源时，需将准入复查和签发迁入原服务事务。每次业务调用仍需独立检查资源权限。

当复核确认账号停用、应用准入被撤回，或网关返回另一个有效账号 ID 时，服务端会在同一事务内撤销原账号已签发的所有桌面会话。其他账号保持独立。当前请求的授权或换票写入会回滚，撤销提交后才返回拒绝结果。恢复准入后须重新登录，旧令牌不能重新生效。上游异常、空结果或无法判断准入的残缺资料返回 503，保留原会话原有期限。撤销落库失败也返回 503，需排查并复验。参考实现仅在复核时获知变化，主动推送撤权需由内网服务另行接入。

```js
import { createDesktopAuth, sendDesktopResponse } from './auth.mjs';
const dispatch = createDesktopAuth({ db, gateway });
const handle = async (req, res) => sendDesktopResponse(res, await dispatch(req));
```

宿主负责校验 Host、HTTPS、限流、请求超时及停机清理，使用 Node 的 IncomingMessage 和 ServerResponse。在代理、应用、崩溃诊断和审计链路关闭 URL 查询、Location、请求体、响应体、Cookie 和认证头的记录。不要将桌面令牌转交工作台页面或本地 DSH 后端。

| 方法及路径，前缀为 `/paymentgo/auth/` | 输入及结果 |
|---|---|
| GET `desktop/start` | 只接受 `client_id=paymentgo-uat`、`instanceId`、`state`、`code_challenge_method=S256` 和 `code_challenge`。独立随机量为 32 字节无填充 base64url。事务上限 5 分钟。 |
| POST `desktop/confirm` | 本参考模块的网关确认接入点。受信确认只能签发一次。返回链接只含 `paymentgo-uat:/auth/callback?state=<43>&nonce=<43>`，票据 60 秒内有效且不超过原事务。 |
| POST `desktop/exchange` | JSON 仅含 `client_id`、`instanceId`、`state`、`nonce` 和 `code_verifier`。服务端计算 S256。提交后返回 `{accessToken, expiresIn}`，有效期 900 秒。 |
| GET `me` | Authorization Bearer 有效时仅返回 `{id, displayName}`。失效、撤销、失去准入或账号映射变化返回 401。复核暂不可用返回 503。 |
| POST `logout` | Authorization Bearer 仅撤销所持会话，成功 204。同一用户的其他令牌独立生效。 |

[授权表](uat-reference.sql)和[条件更新](consume.sql)保留同一份命名参数 SQL。[SQLite 辅助表](sqlite.sql)记录浏览器事务与应用会话。参考实现以服务端毫秒时钟实现 `clock_timestamp()`，使用 `BEGIN IMMEDIATE`，只存 state、浏览器密钥、nonce 和令牌的摘要及 verifier 的 S256 挑战值。过期即时拒绝，后续启动登录时清理过期记录。取消时主窗口废弃 verifier，迟到的已知令牌需撤销。响应丢失应记录为未确认，由现有服务对账，禁止自动重试写入。

## 仅供测试的登录页

`node tests/account/server-fixture.mjs <新建的空目录>` 只监听 `127.0.0.1` 随机端口。标准输出仅一行 `{"type":"ready","port":数字}`。标准输入发送 `stop` 后退出。夹具使用内存数据库和回环 HTTP，浏览器点击 `button#approve` 确认，再点击 `a#complete` 打开深链。合成账号依授权次序轮换 Fixture Alpha 与 Fixture Beta。夹具不接受外部账号选择。

临时目录仅保留 `counts.json`。其中 `starts`、`approved`、`exchanged`、`me`、`loggedOut` 统计成功请求，`distinctUsers` 统计本人查询返回的不同账号数，`denied` 统计被拒的外部认证请求。每次成功注销后夹具用原令牌向同一服务再发一次 HTTP 本人查询，仅在收到 401 时累计 `oldToken401`。这次内部复验单独计数。测试夹具及参考服务均不得装入桌面发行包。
