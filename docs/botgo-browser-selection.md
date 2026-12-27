# BotGo 浏览器与桌面控制选型

2026-12-27。以 [工程锁](../scripts/locks/index.json) 指向的 [DSH 0.4.0-alpha.1](https://github.com/deepseek-ai/deepseek-harness/tree/e018ed8b99eca2bef24dcd5299146e4e9ab002c4) 为准。核对了上游 [Browser use](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/browser-use.md) 和 [Computer use](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/computer-use.md) 的现行说明。动态分支仅供参考。

**选用 `playwright-core@1.66.1` 加 BotGo 自有适配层。** 同一执行实例只配置一个浏览器执行方，每项任务独占一个隔离上下文中的目标 `Page`。DSH 编排受限工具步骤，Web 侧栏的画面、输入和交还后的读取都落在这个对象上。浏览器由宿主管理，不能把 DSH 的注册表当页面句柄使用。保留原演练配置，不新增候选插件，不要求用户连接个人浏览器。

## 版本与使用边界

本表记录源码和发行包静态核对。未运行候选插件。Web 列区分上游可提供的界面与本工程实际装配。只有同一页随机标记不变、手改值由 Bot 读回且服务端提交计数为 1 的实测才可判定交接通过。

| 组件与许可 | Web 与同页交接 | 权限、依赖与清理 | 本版决策 |
| --- | --- | --- | --- |
| [Playwright Core 1.66.1](https://registry.npmjs.org/playwright-core/1.66.1) · Apache-2.0 | [Page](https://playwright.dev/docs/api/class-page) 支持截图和鼠标、键盘输入。侧栏、交接状态及失联处理由 BotGo 提供 | Node ≥20，独立 Chromium 运行文件。只用自有 [BrowserContext](https://playwright.dev/docs/api/class-browsercontext)，结束时关闭上下文并释放本任务订阅，退出时关闭自有浏览器 | **采用，固定版本**。浏览器组件许可和发行清单另核 |
| [DSH browser-use](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/docs/subsystems/browser-use.md) · 0.4.0-alpha.1 · [MIT](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/LICENSE) | [注册表](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/browser-use/browser-use/src/index.ts) 只登记 provider 名称，拒绝第二次注册，没有通用取页接口 | 需在同一 Cordis 组合显式挂载一个 provider。停止接收工具调用，等在途操作及资源释放后再撤销注册 | 保留单一执行方约束。[原 Windows 清单](../scripts/locks/source-graph.json) 的 `sources` 不含该服务和实验提供方 |
| [DSH Playwright MCP 适配器](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/experimental/browser-use-playwright-mcp/src/index.ts) · 0.4.0-alpha.1 · MIT，调用 [@playwright/mcp 0.0.80](https://registry.npmjs.org/@playwright%2fmcp/0.0.80) · [Apache-2.0](https://github.com/microsoft/playwright-mcp) | [上游锁定](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/experimental/browser-use-playwright-mcp/package.json) 的 MCP 依赖 Playwright 与 Core 1.63.0-alpha-2026-08-31。提供 Chromium 工具，未见带操作权交接的 Web 侧栏 | 每个活动 Agent 持有客户端。启动模式使用隔离浏览器，销毁会话时清理。外部连接模式仅断开连接，外部浏览器另有所有者 | **未装配**。不能用额外 provider 接管同页，也不混用 MCP 新版依赖 |
| [@cjylzs/dsh-browser 0.3.3](https://registry.npmjs.org/@cjylzs%2fdsh-browser/0.3.3) · [MIT](https://github.com/CJYLZS/dsh-browser) | 声明 Web 客户端、右侧标签和实时镜像，支持向原页输入。未核实接管前等待在途 Agent 操作结束和断流锁定。宿主包中未见 `browserUse.register` | Node ≥22.19，`playwright-core ^1.63.0`、`ws ^8.21.3`、`@deepseek-ai/schemastery ^3.18.4`。需浏览器进程、侧栏插槽、受信连接与流路由。默认临时 Profile。会话销毁触发池清理，卸载触发关闭浏览器、路由及连接 | **仅候选**。不能依靠 DSH 注册表自动阻止其与其他执行方并存 |
| [dsh-pilot-browser 0.9.1](https://registry.npmjs.org/dsh-pilot-browser/0.9.1) · [MIT](https://github.com/LeafRider058/dsh-pilot-browser) | 声明 Web 客户端和右侧面板。可见接管、暂停、交还及条件式 `browserUse` 注册。未核实接管前排空、交还后重识别和晚到操作丢弃 | Node ≥22，`playwright-core ^1.52.0`、`ws ^8.18.0`。需 DSH 插槽、会话和已认证 HTTP / WebSocket。默认共享 Profile，支持临时模式。卸载有清计时器、注销、断开连接和释放浏览器逻辑 | **仅候选**。默认共享状态不满足本次并行隔离要求 |
| [DSH 原生 CUA 0.4.0-alpha.1](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/docs/subsystems/computer-use.md) · MIT | 标准 Web 组合按平台选择 helper。作用域是系统应用与窗口，必须另做窗口控制和急停验收 | [macOS](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/computer-use/cua-macos/README.md) 使用 Swift helper，辅助功能、屏幕录制及应用授权分开检查。[Windows](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/computer-use/cua-windows/README.md) 使用 .NET / UI Automation。仅允许本人确认的测试窗口，停止时释放输入、窗口所有权和自有连接 | **保留原禁用策略**。单 provider 不能代替跨会话桌面互斥。未通过原生实测时不可声称可用 |

## 为什么不能直接安装

- [原工程锁图](../scripts/locks/source-graph.json) 固定 Cordis `4.2.2-alpha.3`、Loader `1.2.2-alpha.3`、Schemastery `3.20.2-alpha.3`。按 [node-semver 的预发布匹配规则](https://github.com/npm/node-semver#prerelease-tags)，默认解析时，CJ 的 Cordis `^4.0.4`、Loader `^1.0.5`、DSH `>=0.1.7-rc.1` 范围未覆盖这些对应预发布版。Pilot 的 DSH 范围显式包含 `0.4.0-alpha.1`，其可选 Cordis peer `>=4.0.0` 同样未覆盖锁中的预发布版。两者均未在本工程通过真实加载和卸载验收，不能靠强制安装判定兼容。
- [原 Web 组合](../runtime/launch.mjs) 叠加 [评审限制](../runtime/review.patch.yml) 和 [演练限制](../runtime/rehearsal/cordis.patch.yml)。前者关闭 `ui-sidebar-browser`、MCP 管理等入口，后者关闭 `cua-runtime` 和 `ui-cua`。[Windows 装配](../scripts/stage-dsh.mjs) 还排除两份 CUA 补丁并检查桌面助手。上游 [Web CUA 补丁](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/bundle/web-app/cua.patch.yml) 声明能力不代表本构建已含原生执行文件。
- 候选卸载还需检查流路由、定时器、子进程、用户选择保留的目录和截图是否符合预期。只清理当前测试创建的资源。停止接收新动作后等在途动作结束，控制权交接时退役旧指令，断流转 `waiting_human`。正式登录交给本人和站点。遇敏感页面停采集，不从个人浏览器读取或迁移登录态。

## 静态核对与分发

核对了 npm 版本元数据及对应发行压缩包的 SHA-512 完整性。按 npm `gitHead` 回查 [CJ 源码清单](https://raw.githubusercontent.com/CJYLZS/dsh-browser/56f66d912fa0d1e7ab46353f1095f2c35d0b2178/package.json) 和 [Pilot 源码清单](https://raw.githubusercontent.com/LeafRider058/dsh-pilot-browser/5a702531cad06506ce2dd71f1e5a8264ef258c73/package.json)，名称、版本和许可与发行包一致。检查项包括包内 `LICENSE`、`package.json`、两个候选的 `cordis.patch.yml`、`lib/index.js`、`lib/client.js` 和说明文档。仅作静态比对，未安装、执行或打包第三方候选。以下为 npm `dist.integrity`，可逐一比对。

```text
playwright-core@1.66.1 sha512-lP5efAl+gYWinAxY57w9Nmrx84KG5xTxwNkMp+wygEFVXHLLjSIoVqRqW0DgJlLcTdr4qOKjyiyMb3tLHxJBAg==
@playwright/mcp@0.0.80 sha512-FOPXHm2SvFhAQylm10jMZ35B/SR2TaMLVkavAlwoG4N2qCb5RqbvhQYcu3zmXNyxR2DW0Ooxe+9XPVt5UjKRCQ==
@cjylzs/dsh-browser@0.3.3 sha512-gZZqtN+dvNn8qWyDUXyij07Yw4lVxrS0ll9VNcl8t2ZOQYede+v2P531R/LgRmNjve+wivTnDNP4Zej4Uj6KJQ==
dsh-pilot-browser@0.9.1 sha512-6Ygef954tjEtimDUVBOOlUF6wN37BemmwE93RsUlEPZgtOGVdVdsDqIor5kO0IIaYCqRy9J49YaVEazyYCY6sQ==
```

发行 `playwright-core` 时随包保留 `LICENSE`、`NOTICE`、`ThirdPartyNotices.txt` 和 `lib/*.LICENSE`。Core 无独立 npm 运行依赖声明，包内仍有第三方组件。其许可不自动覆盖浏览器二进制、系统字体或其他运行文件。仅分发另经核准的组件。
