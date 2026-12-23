# Windows 源码依赖复现

本次使用 [DeepSeek Harness 官方提交 e018ed8](https://github.com/deepseek-ai/deepseek-harness/tree/e018ed8b99eca2bef24dcd5299146e4e9ab002c4)，版本为 0.4.0-alpha.1。锁固定源码和其对应的外部依赖，未启用 npm 发布物路径。审批、登录与运行结果应在宿主端分别验收。

## 固定输入

- 源码锁 pnpm-lock.yaml 的 SHA-256 为 `202ec7f4364693ea0ca072a6cef8b6a9183c3573094a6724ddd4e5d45212afaf`。
- Windows 依赖锁目录包含 index.json、source-graph.json、external-arm64.json、external-x64.json。index.json 的 SHA-256 为 `353ce05131e72f21abc4f3aae9dbbb9d80e2f03bc2876390d066fb851f2f368c`。
- 工具使用 Node 24.24.0。分别验证了两种 Windows 平台的 Node ZIP 与 node.exe，摘要记录于 runtime-pack.py。源码提交中的默认 Node 版本另为 24.22.3。
- 先在单独的官方源码目录按冻结锁还原项目依赖并执行 `pnpm run build:artifacts` 和 `pnpm run build:check`。导出工作区 JS 时需要该 checkout 的编译产物，仓库的源码压缩包本身不够。

## 打包顺序

下面的 Git Bash 命令在桌面工程根目录执行。把 UP 指向该提交已构建的源码，LOCKS 指向上述锁目录，CACHE 指向已预热的 npm 缓存，WIN 指向全新的工作目录，NODE_SRC 指向同时存放两种架构官方 Node ZIP 的文件夹。所有路径可以使用绝对路径，命令无需操作正式 DSH 账号。

```bash
set -eu
for cpu in x64 arm64
do
  node scripts/win-deps.mjs "$UP" "$WIN" "$cpu" --locks "$LOCKS" --npm-cache "$CACHE"
  node scripts/stage-dsh.mjs "$UP" "$WIN" "$cpu" "$WIN/stage-$cpu"
  python3 -B scripts/runtime-pack.py "$WIN/stage-$cpu" "$NODE_SRC" "$cpu" "$WIN/dsh-$cpu.zip"
done
```

默认依赖还原不联网。仅经授权的构建机可在缺少依赖包时使用 win-deps.mjs 的 `--online`，脚本使用官方 npm 注册表与锁定的 SHA-512 integrity，并设置 `--ignore-scripts`。项目其他 JS 依赖从已构建源码的 pnpm 存储中复制。Windows 依赖组装结束时对选出的每个文件重新校验 SHA-256 和列表摘要。

## 此次文件验收

| 项目 | x64 | ARM64 |
| --- | ---: | ---: |
| 源码工作区对应包 | 384 | 384 |
| 外部依赖路径 | 328 | 327 |
| 外部依赖文件 | 12,149 | 12,142 |
| 运行目录清单文件 | 20,953 | 20,945 |
| 运行目录清单字节 | 466,939,336 | 428,629,892 |
| Node ZIP 合并后条目总数 | 20,957 | 20,949 |
| 含 node.exe 的 Windows PE 文件 | 20 | 15 |
| SQLite SQL 文件 | 48 | 48 |

两种架构均核对了 381 个主入口与 127 个客户端入口。静态解析工作区 730 个 JS 模块和 1,622 条 ES 导入及转导出，未发现这些语句指向缺失模块。未检查动态导入和环境依赖分支。内置 CUA 和 App Cast 桌面助手不随此目录交付，ARM64 未包含缺少原生支持的 sherpa-onnx 本地语音库。

两个基础 ZIP 的 SHA-256 分别是 x64 `8f96d57f4022edee2085f024bc61647fe128073cd06f9fa23ec8421398437cf6` 和 ARM64 `59c9b6501b2335f6b0ac8b984226198b38dcb13248bb05366851a9334e3a10d3`。这些是本次构建的输入基线，最终桌面包应另算摘要。重复执行 runtime-pack.py 时 ZIP 元数据可能不同，应分开对照未压缩文件与封装后的哈希。
