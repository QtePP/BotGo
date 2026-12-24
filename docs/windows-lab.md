# Windows 云机联调

使用自己的 Grok Build Windows 会话，固定任务号、源码版本、文件清单和一次性挑战值。直接在该会话内收发文本，只回传脱敏 JSON。不会创建定时任务、收集凭据或打开额外端口。读取源码使用已获准的私有仓连接。缺少权限时停止，不向聊天粘贴密钥或浏览器登录数据。

## 本机独立复测

`node scripts/windows-lab.mjs local portal` 在独立临时目录运行 36 项专项测试。无需开通云机或提供账号。需要双端比对时可对 `portal` 套件使用与下文相同的 plan、run、verify 流程。传递的是受控摘要，收到的 JSON 本身无法证明执行环境的身份。原有 offline 和 replies 套件分别保留各自测试基线。

## 1. Mac 准备任务

从干净的私有仓副本执行。选择 `replies` 可检查四个回复、交接及协议测试文件，`offline` 包含全部 13 个离线测试文件。`shell` 仅为 11 份桌面编译输入计算摘要，编译按[桌面构建说明](build.md)另行执行。

```sh
git rev-parse HEAD
node scripts/windows-lab.mjs plan offline PG-CHECK-001 > plan.json
```

每个新任务使用新编号并重新生成 plan。保留原文件用于验收，避免把这次的运行记录和 CLI 生成的临时目录加入提交。任务清单按 ASCII 顺序对每个文件写入小写 SHA-256、两个空格、相对路径和 LF，汇总后再计算一次 SHA-256。脚本自身另算 runner。传送清单时同时指出 git commit、suite、job、challenge、source 和 runner。

## 2. Windows 在隔离副本执行

Windows 端需要 Node 24.24.0 x64。只读取指定提交下的 `scripts/windows-lab.mjs` 和 files 列出的路径。保留 LF 和原始文件编码。先用独立命令核对运行器摘要与 Mac 发出的 runner 完全一致，再运行。在 Windows 端把本次计划保存为测试目录中的 plan.json。以下示例按计划核对运行器，只有预先确认计划来源可信才执行。

```powershell
$plan = Get-Content -LiteralPath .\plan.json -Raw -Encoding UTF8 | ConvertFrom-Json
$hash = (Get-FileHash -Algorithm SHA256 .\scripts\windows-lab.mjs).Hash
if ($hash -ne $plan.runner) { throw 'Unexpected runner' }
$result = & node .\scripts\windows-lab.mjs run $plan.suite $plan.job $plan.challenge $plan.source
if ($LASTEXITCODE -ne 0) { throw 'Validation failed' }
$result | Set-Content -LiteralPath .\reply.json -Encoding UTF8
```

命令先核对清单，再在临时目录写入已核对的测试输入副本。子进程只触发明确列出的测试，不执行启动脚本和联网测试。即使返回失败也要原样报告阶段，禁止改写测试、推测结果或自行重试不明确的外部动作。若传输通道把图标读成文本，使用同一提交内的 `scripts/icon.mjs` 在临时目录生成，按 Git 原件逐字节核对后再编译。

## 3. Mac 核验返回

将云端返回的单条 JSON 存为 reply.json，再执行下列命令。无需放入仓库。

```sh
node scripts/windows-lab.mjs verify plan.json reply.json
node --test scripts/windows-lab.spec.mjs
```

核验时比对当前文件、运行器、任务、挑战值、目标平台、Node 版本和计数。其他任务、其他版本、变更后的工作目录和非预期跳过均不能验收。当前 `replies` 为 23 项，`offline` 在 Windows 为 74 项通过、0 失败、1 项按平台跳过。跳过的用例检查 SQLite 辅助文件符号链接，仍需在其他系统覆盖。

一条匹配的 JSON 只能证明字段与本次计划一致，不能证明回复身份、独立运行事实或代码完整安全。务必保留原会话中的实际命令与结果。挑战值用于关联，不是授权或签名。对同一计划重复验证不产生新任务。每次使用独立空目录，避免覆盖旧回执。Node 的通过记录和 WebView2 桌面的自测记录分开保存。
