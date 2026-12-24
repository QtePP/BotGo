# PaymentGo 0.3.0 · Windows 账号版交接

本版先解决安装、登录、账号隔离和退出。默认使用已有的 WinForms、WebView2、DSH Web 和 Node。只有原生主进程确认本人后才启动工作台。七个页面共享当前窗口的账号状态，HiLog 仍作为可选侧栏插件。UAT 壳版本是 0.3.0，内置的官方 DSH 版本仍为 0.4.0-alpha.1。

## 使用者会看到什么

1. 在获准的 Windows 环境打开单个 `PaymentGo-UAT-Setup.exe`，确认当前用户安装。它内置工作台、Node、DSH、SDK 库和卸载程序。测试机需已有 .NET Framework 4.8 与 WebView2 Evergreen Stable。无需另放 ZIP、修改 PATH 或安装系统 Node。
2. 如显示“企业登录未配置”，停止在此页是预期行为。请让企业部署方在接入下方接口后下发权威地址。应用不提供个人输入服务器地址、演练账号跳过登录或手动粘贴凭据的入口。
3. 配置生效后，在主窗口点击“使用企业账号登录”，在系统浏览器完成企业授权。浏览器返回本机 PaymentGo。重复打开应用只唤醒现有主窗口。
4. 登录成功后，从页面上方账号名称打开账号详情。点击“核验本人”会重新请求当前身份。选择“退出登录”并确认后，原工作台立即隐藏。旧的本地服务、门户和授权处理完成后才可换人。关闭、隐藏到托盘和主动注销各自处理，隐藏不会退出。
5. 单独验证企业身份、模型和业务门户。当前工作台保留演练业务和本地规则模型，完成账号登录不代表模型、门户或外部消息系统已上线。

这是未签名的测试构建。使用独立渠道核对安装器 SHA-256。企业正式上线还需审批、签名和软件中心分发。遇到 Windows 或组织策略阻止执行时，不要绕过策略。

## 管理员如何接入

主程序从 **64 位注册表** `HKLM\SOFTWARE\PaymentGo\UAT` 的 `Authority` 字符串值读取固定 HTTPS 源。值只包含协议、批准的 DNS 主机以及可选端口，不包含路径、用户信息、查询、片段、Cookie 或密钥。应用启动时读取，修改后需完全退出再打开。通用包不写此策略。配置为空或无效时，不启动 DSH 或打开任何浏览器。固定接口前缀为 `/paymentgo/auth/`。如果组织接口不同，在可信适配器里映射字段与路径，禁止由前端传入任意地址。

以下是此实现采用的接入约定。尚未在真实企业网关确认。

| 入口 | 最小责任 | 接入代码 |
|---|---|---|
| GET `desktop/start` | 绑定客户端、实例、state 和 S256 challenge。企业网关确认主体与授权后签发一次性短票。 | [系统浏览器与 HTTPS 适配器](../shell/account/HttpsDesktopApi.cs) |
| Windows 协议 | `paymentgo-uat:/auth/callback?state=…&nonce=…`，只允许原本的字段顺序，均为 43 字符 base64url。回调进程只转发，不参与选主。 | [主进程入口](../shell/account/UatProgram.cs) · [进程通信](../shell/account/UatInstance.cs) |
| POST `desktop/exchange` | 在同一事务里校验实例、state、nonce、verifier、授权和有效期，只消费一次并签发可撤销会话。 | [参考服务](../server/desktop/README.md) |
| GET `me` | 主进程携应用会话查询本人。仅确认后发布账号 ID、名称、状态、修订号和受控原因。 | [原生会话](../shell/account/DesktopAuth.cs) |
| POST `logout` | 成功后原令牌再调用 `me` 必须是 401。明确停权或主体变化撤销存量授权，临时服务故障单独报告。 | [服务端事务](../server/desktop/auth.mjs) |

`nonce` 在这个协议中是一次性票据。应用令牌仅在主进程内存中使用，浏览器跳转、命令行、IPC 和 React 均不接收该令牌。短票也需要保护，不能把完整回调 URL、启动参数、换票请求和授权头写入日志或上报。不要通过复制 Cookie、读取浏览器资料、按 IP 推断员工或关闭证书校验解决企业单点登录问题。系统浏览器与持有证明的设计参考 [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.html) 和 [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html)，这里没有假设企业网关一定使用某一种身份协议。

服务端的参考实现提供事务和接口示例。内网应复用真实身份服务、会话服务与准入检查，将条件消费和会话签发放在同一原子操作内。上游暂不可用时保持未确认。客户端只接受不超过 900 秒的授权，超时回到登录。刷新只重新核验主体，不延长授权。正在换票时取消或关闭，晚到的凭据需要撤销。系统强退、断电或网络故障可能使服务端撤销无法确认，服务端到期机制仍然必要。

## 窗口和工作区

[主窗](../shell/account/UatWindow.cs) 在登录前只显示原生界面。收到账号后，按受信源与账号 ID 的组合生成独立目录名，在 `%LOCALAPPDATA%\PaymentGo-UAT-Data\Accounts` 下分离 SQLite、工作目录与浏览器数据。目录摘要用于分区，不提供静态数据加密。此版本不搬运旧演练目录或正式 DSH 历史。接入已有系统前需要验证企业侧账号与已有目录的一对一映射。

[受信桥](../shell/account/AuthWebView.cs) 仅绑定已认证的主文档。门户页、远程地址和 iframe 不获得账号接口。桥两端都检查命令与状态。主窗 JS 只有读取、发起、取消、核验、退出五类固定意图。[WindowSession](../ui/account/WindowSession.ts) 和 [页面装配](../ui/account/desk.mjs) 通过 [React 插件入口](../ui/client.mjs) 统一接入。跨账号的异步结果在提交前校验会话修订号。参阅 [Microsoft WebView2 安全指南](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security)。

## 与 Multica 的对照

| 位置 | 公开上游可核对的行为 | 本项目决策 |
|---|---|---|
| [桌面入口](https://github.com/multica-ai/multica/blob/main/apps/desktop/src/main/index.ts) | 注册协议、获取单实例锁、处理第二实例和冷启动深链 | 复用单主窗原则。UAT 只接受未过期的本机待处理登录。孤立回调不能自行成为主实例。 |
| [浏览器回调](https://github.com/multica-ai/multica/blob/main/apps/web/app/auth/callback/page.tsx) | 校验并消费浏览器授权状态，控制重复处理 | 服务端再校验实例和持有证明，桌面通过 `me` 确认账号。 |
| [公开的深链风险讨论](https://github.com/multica-ai/multica/issues/1119) | 讨论直接传递长期令牌的风险和短期交接方式 | 使用一次性票据，真实应用令牌不进入回调 URI。 |

以上仅对照公开上游。钱包内源分支、当前运行版本、W3 认证回调及现有 Spring Boot 接口均无本次现场证据。请在内网核对实际提交、登录按钮、系统回调、发票与消费、本人查询和注销各自的文件、服务归属与状态码。对实际受控测试账号验证，勿回传私有源码、真实地址或凭据。

## 构建与验证

在干净 Windows 账号上，使用已审批的离线输入。按[依赖复现说明](windows-source.md)核对 `dsh-x64.zip`，并在同一依赖目录放入 WebView2 SDK 1.0.4402.50 的 `webview.nupkg` 和 Roslyn 4.14.0 的 `compiler.nupkg`。分发的浏览器产物已入仓，无需执行 npm install。改动前端时，使用 esbuild 0.25.12 执行 `node scripts/build.mjs`。

```powershell
py -3 -B scripts/build_uat.py --deps D:/approved --output D:/pg-clean --arch x64
```

该编排命令要求 Python 3.10 以上、.NET Framework 编译器、已有 WebView2 以及尚未配置真实账号的专用测试环境。输出目录须为新的本地短路径。构建将启动锁定的主窗口并执行本机探针，成功后 `distribution` 下仅有安装 EXE。已配置企业地址或有用户数据的电脑请勿运行干净机探针。管理员也可使用下列分步方式。

1. 构建端执行 `python3 -B scripts/uat_package.py inputs inputs.zip`，将 17 项编译输入和 24 项运行文件按固定顺序导出。用标准 ZIP 解压到 Windows 新目录。
2. 使用[构建说明](build.md)中的 Framework csc 命令生成 BuildDesktop 工具。运行 `BuildDesktop.exe src webview.nupkg compiler.nupkg x64 x64 --uat`。显式编译 4 个账户基础文件、主窗与入口等源文件。发布模式不嵌入旧版网页自测或测试身份。
3. 用 Framework csc x64 编译 [HostProbe.cs](../tests/account/HostProbe.cs)，引用 System、System.Core、System.Web.Extensions。运行 `HostProbe.exe x64/PaymentGo.exe inputs.zip dsh-x64.zip qa-x64/uat-probe.json`，将 x64 与 qa-x64 两个目录一起打包为 result.zip。
4. 执行 `python3 -B scripts/uat_package.py pack --arch x64 --runtime dsh-x64.zip --overlay inputs.zip --result result.zip --out payload.zip`，再以 `python3 -B scripts/uat_package.py verify --arch x64 payload.zip` 核验实际 PE、CLR 入口、摘要、依赖与测试隔离。
5. 按[原生安装器说明](../installer/README.md)将载荷内嵌到单个 EXE。已有 Inno 环境可选用 [Inno 构建入口](../installer/inno/README.md)。[Inno 官方说明](https://jrsoftware.org/inno-setup/downloads)明确提供 7 系列。本项目优先使用 7，兼容 6，按实际编译器诊断处理，无需固定降级。

测试说明与边界见[本轮验收记录](account-validation.md)。
