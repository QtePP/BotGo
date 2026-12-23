# 来源与发布检查

## 范围

这是从空目录建立的通用日志组件和工作台。演练数据由 `examples/synthetic.mjs` 生成。图标由 `scripts/icon.mjs` 生成。实现没有复制第三方应用的页面或设备驱动。日志格式参考[公开说明](log-format.md)，Cordis 的公开接口依据和可选适配测试见 [Cordis](cordis.md)。

## 构建依赖

| 用途 | 输入与来源 | 交付范围 |
|---|---|---|
| 通用 CLI、测试与打包 | [Node.js 24.24.0](https://nodejs.org/en/blog/release/v24.24.0)，脚本只用内置模块 | 用户运行 Windows/HTML 无需 Node |
| 桌面浏览器组件 | [Microsoft.Web.WebView2 1.0.4402.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50) | Windows 包内含两份托管 DLL、对应架构加载器及 SDK 许可和声明 |
| 显式 ARM64 / x64 编译 | [Microsoft.Net.Compilers.Toolset 4.14.0](https://www.nuget.org/packages/Microsoft.Net.Compilers.Toolset/4.14.0) | 仅构建机使用，不随作品分发 |
| 可选 Cordis 自测 | @deepseek-ai/cordis 4.2.1 与 @deepseek-ai/cosmokit 1.10.1 | 独立验证，不嵌入应用 |
| 可选浏览器回归 | playwright-core 1.62.1 和测试浏览器 | 开发机独立提供 |

固定 NuGet 归档的 SHA-256、离线编译方式见 [Windows 说明](windows.md)。程序依赖目标 Windows 已有的 .NET Framework 及 WebView2 Evergreen Runtime。WebView2 的基础运行时、浏览器和操作系统可执行自身的维护操作。页面的内容策略和宿主只限制应用视图，不能用来断言整个操作系统没有网络访问或磁盘痕迹。

## 发布前应复核

1. 由权利人复核每个源文件、图标、样例、依赖与对外许可。当前只用于独立评审。确认授权前不要对外公开、推送或发布。
2. 只纳入清单内源码，逐文件审查路径、密钥、会话、日志、内部接口和个人数据。将测试报告和环境信息留在各自的验收环境中。镜像采用单向引入，接收方补丁留在本地，任何对外贡献都单独审批。
3. 按发布物核对应用、版本和 SDK。归档摘要只能确认字节是否一致。必须经独立可信途径核对来源。签名后重新生成摘要与验收证据，未签名候选不可标作正式发行。
4. 以全新目录执行验证、候选构建和回滚演练。核对弃用策略、旧版本留存和补丁移除条件。在支持范围内逐一实测平台和宿主。未运行的配置只标记未验证。
5. 正式开源前由权利人选定许可证，更新包元数据、第三方清单及发布说明，复核托管平台的权限。自动检查通过不代表获得授权。
