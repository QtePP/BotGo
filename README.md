# Niika / PaymentGo 桌面工作台

Windows 私有联调版，当前账号版为 0.3.0，保留便携演练版 0.2.1。独立 WinForms 窗口加载 WebView2，使用 [官方 DeepSeek Harness 源码 e018ed8b](https://github.com/deepseek-ai/deepseek-harness/tree/e018ed8b99eca2bef24dcd5299146e4e9ab002c4) 构建的 React 页面与 Node 后端。上游版本是 0.4.0-alpha.1。此仓保留通用实现，许可为 UNLICENSED，仅限私有评审。

## 0.3.0 账号版

首次集成请看[管理员配置与协议](docs/account-uat.md)、[Windows 验收记录](docs/account-validation.md)和[合成身份复测](docs/account-checks.md)。本仓只存源码、运行插件、离线依赖锁与测试。单文件安装器和账号配置分开交付。

- **安装与启动**。使用独立渠道核验 `PaymentGo-UAT-Setup.exe` 后，在已获准的测试用户下安装。没有受信任的登录策略时会停在“企业登录未配置”，不会创建账号工作区或启动 Node。
- **接入身份**。由管理员指定可信 HTTPS 源。主窗收到一次性回调、兑换成功并确认本人后才打开工作台。七个页面共享本窗口的账号，切换账号前回收自有服务。[服务端示例](server/desktop/README.md)提供原子消费和撤销逻辑。真实认证与组织授权由内网适配。
- **从源码构建**。准备[锁定依赖](docs/windows-source.md)，在专用 Windows 环境执行 `py -3 -B scripts/build_uat.py --deps D:/approved --output D:/pg-clean --arch x64`。本次单文件使用[原生安装器](installer/README.md)。[Inno Setup 7 或 6](installer/inno/README.md)是另一种独立的打包路径，两者不能交叉升级。
- **验收范围**。账号版保留离线业务和本地规则模型。合成身份、已安装程序协议分发、企业登录和实际业务分开验收。正式员工账号、企业服务、个人浏览器与正式 DSH 资料不用于仓内测试。

## 0.2.1 便携演练版

### 克隆后验证

[原生门户交接与复现说明](docs/native-portals.md)包含页面保活、人工接管、同文回复、无页查流水线和现有宿主的接入点。在已获准的测试环境中，从本仓根目录使用 Node 24.24.0 执行。

```sh
node scripts/windows-lab.mjs local portal
```

无需安装项目依赖。36 项离线检查通过后，可继续使用桌面包验证原生控件。使用既有离线依赖，可直接在 Windows 从克隆副本[编译并复测 EXE](docs/build.md#从克隆副本直接复测)。

### 先跑桌面

选 Windows 对应架构的已核验便携包，完整解压到短路径，打开 `PaymentGo.exe`。应用依赖现有 .NET Framework 4.8 和 WebView2 Evergreen。保留同目录的 runtime 和 DLL。不要在压缩包中直接运行，不需要系统 Node。包未签名，如被组织策略阻止，应转交软件管理员审核。

1. 交付概览按业务、阶段和版本筛选 51 个合成需求。打开 PG-251，在原型工坊改文案、保存 v2、生成 PRD，再确认是否交接。
2. 在 SuperAgent 选 PG-251，发送“汇报进度”。官方对话会调用本地只读工具。用“写入演练”测试原生审批，操作仅影响本会话的内存计数。
3. 打开我的待办中的私聊协作，给同一位虚构人员模拟发送 PG-251 和 PG-253 的两条问题。即使两条同文提问中已关闭一条，剩余一条也不能自动接收无引用的回复。无引用的回复单独待分拣，精确引用才能归到原问题。只有原会话已绑定的回复能打开续接草稿，需本人确认提交。
4. 运行中心显示真实会话事件、智能体编队和演练 Bot。右上角“向我汇报”展示本机执行和待核对审批。工具事件未到齐时不确认执行成功。
5. 在「快捷入口 → 原生门户」打开 PG-252，滚动后点「请 SuperAgent 核对」，发送草稿，再切回查看滚动位置。用「我来接管」或编辑备注可阻止读取。关闭后在原会话发送“查询最近流水线 PG-252”。独立的门户库保留多标签、暂停、交还和回执取回演练。标签、版本或操作权变化后，旧结果不能直接写入。鸿蒙设备页使用合成控件树和回放数据。
6. 侧栏 HiLog 是独立插件。其只读引擎与工作台源码在 [components/niika](components/niika)。使用自带合成日志即可验收。不要导入任何真实企业数据。

### 联调边界

- 每次启动由宿主创建受控子进程。默认数据根在 `%LOCALAPPDATA%\PaymentGoReview`，与其他 DSH 桌面程序隔离。WebView2 使用隔离的 InPrivate 环境。退出停止自有后端，工作台 SQLite 和会话保留。测试使用独立临时根。
- 真实执行到 DSH 的 Session、消息、流式事件、Cordis 工具、审批、SQLite、监控与回执。本地规则模型负责产生合成回复。没有使用外部模型和真实消息通道。
- 上游无原生 `runReceiptId` 字段。本机以真实请求 ID、会话 ID、回合、消息 ID 和事件序号派生可复算的回执。缺失、中断、错绑、失败均不发成功回执。详见[回执核对](docs/receipts.md)。
- 原生门户由真实 WebView2 控件承载，页面和业务接口使用固定样例。私聊、设备、身份、模型流量和远端 Bot 为演练。双端联调用固定合成码，不能证明对端身份，也不会授予权限。禁用终端、登录、市场、远程连接等入口。宿主仍以当前系统用户权限运行，测试根和 UI 策略不能代替操作系统沙箱。
- 不含内网代码、企业连接设置、用户凭据、历史库、桌面安装程序或签名材料。正式部署、软件授权及企业插件单独验收。

## 核验与构建

[0.2.1 原生门户实测](docs/portal-validation.md) · [历史云端 x64 联调](docs/cloud-validation.md) · [Windows 双向回执](docs/windows-lab.md) · [Parallels 实测](docs/acceptance.md) · [完整包复测](docs/cloud-windows.md) · [官方源码](docs/upstream.md) · [Windows 依赖](docs/windows-source.md) · [桌面构建](docs/build.md) · [插件接口](docs/connectors.md)

已提交浏览器插件的运行文件和构建源。运行本机测试（账号回环用例会临时监听 127.0.0.1）可使用已有的 Node 24.24.0，在项目根目录执行以下命令。

```sh
node --test tests/*.test.mjs tests/*.spec.mjs scripts/*.spec.mjs tests/account/*.test.mjs
node components/niika/scripts/check.mjs
```

`node scripts/build.mjs` 使用 esbuild 0.25.12，可以通过 PG_ESBUILD 指向已有模块。CI 或云端只能在明确获准的隔离测试机执行。请勿把交接码、浏览器数据目录、环境变量、真实对话、设备日志和截图放入提交。
