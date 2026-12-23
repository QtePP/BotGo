# DSH 0.4.0-alpha.1 公开源码复现记录

来源为 [DeepSeek Harness e018ed8](https://github.com/deepseek-ai/deepseek-harness/tree/e018ed8b99eca2bef24dcd5299146e4e9ab002c4)，[与原评审版提交对比](https://github.com/deepseek-ai/deepseek-harness/compare/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b...e018ed8b99eca2bef24dcd5299146e4e9ab002c4) 前进 593 个提交。本次只使用官方发布的公开代码与包管理器归档。构建进程使用 Node 24.24.0 和同版本开发头文件。pnpm 使用构建机已有的 11.21.0，项目声明 11.28.5。预先指定独立的 HOME、XDG 与临时缓存目录，复用先前 npm 源归档的独立文件副本，未共用工程目录或启动 DSH 服务。

在固定源码目录中检查 pnpm-lock.yaml 的 SHA-256 等于 202ec7f4364693ea0ca072a6cef8b6a9183c3573094a6724ddd4e5d45212afaf，再执行以下命令。若工具版本与项目版本不一致，仅本次独立复现使用 PNPM_CONFIG_PM_ON_FAIL=ignore。保留锁文件验证和依赖内置的供应链策略。

```sh
pnpm install --prefer-offline --ignore-scripts --frozen-lockfile
pnpm run build:artifacts
pnpm run build:check
```

对比旧版，Windows 源工作区闭包从 381 项变成 384 项，增加 auxiliary-model、client-ui-code-viewer、client-ui-worktree 和 session-environment，移除 agent-tool-presentation。直接外部包增加了 which-command，但旧版已经间接包含它。按 Windows 系统和 CPU 约束解析的依赖总清单为 332 份，pi-ai、pi-schema、pi-telemetry 从 1.10.0 升为 1.11.0；架构专用包未变。源锁索引仅为源码构建模式设计，包括 source-graph.json 以及 external-x64.json 和 external-arm64.json，不包含可供 npm 发布版分支使用的发布锁。

本次新建锁的计算使用官方 pnpm 锁及它指向的本机虚拟仓库。纳入 Windows 原生运行依赖前先比对 npm 归档 SHA-512 与 pnpm 锁中 integrity 字段。输出外部依赖索引 SHA-256 为 353ce05131e72f21abc4f3aae9dbbb9d80e2f03bc2876390d066fb851f2f368c。Windows x64 清单 12,149 项，ARM64 清单 12,142 项。这是外部依赖文件数，不含 Node、工作区构建输出与业务层。构建结果不代表 Windows 实际会话已验证。


本地构建通过 9 项产物检查，生成 467 项客户端产物。随后的客户端与主机聚合检查均通过。构建后 Git 受跟踪文件无差异。按官方 Cordis 条目装配器对目前 PaymentGo 的 83 项策略做静态检查，涉及 5 份配置和 78 项禁用；启用页面未发现已禁用的客户端依赖。装配 Windows 版排除的两个 CUA 入口后，再应用原始禁用列表时会出现这两个入口已不存在的提示，不表示入口重新启用。
