# Niika · HiLog 工作台

0.1.0 独立评审版。用离线页面或 Windows 便携程序查看已经导出的日志，按时间和字段筛选，回到原行核对前后文。内置样例完全合成。工程不绑定任何账号、设备、业务仓库或云服务。

## 先用一分钟体验

1. 使用交付包的 `Niika.html`。Windows 也可以完整解压对应架构的便携包，再打开 `Niika.exe`。程序需要已有的 .NET Framework 和 WebView2 Runtime。不要单独移动 EXE。
2. 观察“相册冷启动”第 7 行。点击“错误”，再搜索 `IMG_0482`。命中 1 行，详情依然显示原文件中没有命中筛选的相邻行。
3. 重置后点“标记”旁的行首书签，或用上下键选中记录再按 B。右上“标记”切换仅看已标记。换源时清空标记。
4. 从文件名菜单切换到“跨日同步”。在筛选器里填入 `23:59:59` 和 `00:00:01`。应命中 4 行，其中 2 行完全相同。默认保留重复记录。重置后选择“未识别”可查看未带时间的续行。

页面仅处理用户主动选择或粘贴的文本。读取 UTF-8 的 `.txt`、`.log`，上限 16 MiB、12 万物理行、单行 65,536 个 UTF-16 代码单元。不会启动采集器、连接设备或把原文发送给模型。页面保留原文，不负责脱敏。只在获准的环境处理相应资料，复制原文前注意剪贴板范围。

## 从源码复现

使用 Node.js 22 或更高版本。核心和前端构建不依赖下载包，无需安装 npm 依赖。已在 Node 24.24.0 验证。首次启动从仓库根目录执行。

```sh
node scripts/check.mjs
node scripts/hilog.mjs --sample --summary
node scripts/hilog.mjs --night --levels E,W --start 23:59:59 --end 00:00:01
```

`check.mjs` 运行测试、复核图标来源并重建前端两次。生成的 `dist/Niika.html` 可双击打开，`dist/build.json` 列出 HTML、组件和模块摘要。命令行默认只输出计数。仅在明确指定 `--json` 时输出匹配记录，缺省最多 100 行。`--limit` 的范围为 1 到 5000。

```sh
node scripts/hilog.mjs --file ./sample.log --tag Queue --text retry --exclude ignored --json --limit 10
```

## 代码边界

| 目录 | 用途 |
|---|---|
| `plugins/hilog` | 纯文本解析器和字面量筛选器，可单独组包 |
| `packages/plugin-sdk` | 提供方的版本、唯一性、只读能力和释放规则 |
| `packages/core` | 输入限额、查询检查、只读文档及实例生命周期 |
| `packages/ui` | 时间分桶和图标 |
| `packages/agent-runtime` | 可选 Cordis 服务，独立于桌面程序 |
| `apps/workbench` | 页面、虚拟滚动、标记、原文查看和自测 |
| `apps/desktop` | WinForms 与 WebView2 外壳，只加载内嵌工作台 |
| `scripts` | CLI、确定性构建、镜像、验收和 Windows 文件核对 |

- [日志格式和限制](docs/log-format.md)
- [插件接口与适配边界](docs/sdk.md)
- [Cordis 集成示例](docs/cordis.md)
- [Windows 构建](docs/windows.md)
- [离线引入、验收和回退](docs/components.md)
- [发布检查与来源](docs/review.md)

## 可选验证

`node scripts/rehearse.mjs .` 会在当前目录中新建独立的 `niika-demo-*` 目录，保留合成的镜像和七步记录。建议给它指定单独的临时父目录。它不接触已经存在的镜像。

浏览器测试需要开发机预先提供可被 Node 解析的 `playwright-core` 以及 Chromium，可在 `NI_BROWSER` 中指定浏览器可执行文件。运行 `node tests/browser.cjs` 会使用断网的新浏览器上下文。`NI_REPORT` 可指定 JSON 输出路径，`NI_SHOTS` 可指定截图目录。

手动 CI 模板只在明确发起时执行，使用公开的固定依赖，检查两个 Windows 架构的包并对 x64 做窗口自测。它不发布版本、不推代码。任何实际运行须服从仓库管理员和组织的分发要求。

## 发布状态

当前是独立候选工程，未发布，`package.json` 标记 `private: true` 和 `UNLICENSED`。仓库暂未授予开源许可，正式发布前需要权利人确认来源、授权和许可证。Windows 包使用的第三方组件保留原许可。
