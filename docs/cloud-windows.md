# 在隔离 Windows 桌面复测 PaymentGo

这份脚本仅在获准的 Windows 环境中复测 0.2.0 便携包。脚本不会申请云资源、安装软件、配置账户、接通企业门户或修改执行策略。实验使用本机回环服务、独立 DSH 测试根和合成数据。请不要提供 团队通信 账号、浏览器配置、真实需求、日志或密钥。

## 准备

1. 使用有交互式桌面的 Windows 11 测试机，预先具备 Windows PowerShell 5.1、.NET Framework 4.8 或更高版本、WebView2 Evergreen Stable。普通用户即可。云主机需要可用的图形桌面会话，纯命令行环境不足以验证 WebView2。
2. 从获准的离线渠道取得已审核的 `scripts\Test-Desktop.ps1` 和未经二次压缩的便携 ZIP。单独从可信发布记录核对 ZIP 的 SHA-256。脚本仅对照传入值核验一致性，不能替代发布者签名或授权。不能把刚下载的 ZIP 算出的摘要当作独立可信值。
3. 使用本机固定磁盘上的短路径，例如已经创建、归测试用户独占的 `C:\PG`。请先把 ZIP 从共享盘复制到测试机。准备足够的磁盘空间保存原包、展开的应用和报告，单包建议 2 GB，双包建议 4 GB。运行目录、源文件和父目录都不能经过符号链接、挂载点或目录联接。
4. 在受控桌面中运行获准脚本。若应用控制、脚本策略或 SmartScreen 阻拦，保留状态并交由管理员审核。不要关闭保护或更改系统的长路径设置。测试机不需要预装 Node、DSH、Python 或 npm。

## 一次复测

在含脚本和 ZIP 的目录打开 Windows PowerShell。将示例包名换成收到的实际文件名，工作根目录必须已存在。下面的命令在一个新进程中执行脚本，避免重复加载同名 .NET 校验器。

```powershell
$trusted = Read-Host 'Trusted SHA-256'
powershell.exe -NoProfile -NonInteractive -File .\Test-Desktop.ps1 -ZipPath .\PaymentGo-x64.zip -Sha256 $trusted -Mode All -WorkRoot C:\PG
$LASTEXITCODE
```

| 模式 | 运行内容 |
| --- | --- |
| `Standard` | 默认。先常规自测，再双实例交接 |
| `Self` | 只测单工作台、同根拦截、正常重启 |
| `Pair` | 只测两个独立工作台的合成交接与回执 |
| `Recovery` | 只在自测目录内中断本次测试进程拥有的 Node Job，再重启复核 |
| `All` | 顺序执行 Self、Pair、Recovery |

默认 A、B 使用同一包的独立进程及各自的数据根。也可在支持 x64 仿真的 ARM64 测试机上让 A 运行 ARM64 包、B 运行 x64 包。每份 ZIP 必须独立核验。第二包只参与 B 端，不会额外做单体自测或中断恢复。

```powershell
$arm = Read-Host 'Trusted ARM64 SHA-256'
$x64 = Read-Host 'Trusted x64 SHA-256'
powershell.exe -NoProfile -NonInteractive -File .\Test-Desktop.ps1 -ZipPath .\PaymentGo-arm64.zip -Sha256 $arm -PeerZipPath .\PaymentGo-x64.zip -PeerSha256 $x64 -Mode Pair -WorkRoot C:\PG
$LASTEXITCODE
```

脚本先锁定 ZIP 读取句柄、核验摘要，再审查所有条目并逐文件比对清单。只接受本工程构建器生成的固定格式，拒绝路径穿越、链接、重复或别名路径、超限和意外压缩格式。不会覆盖旧目录。校验器由系统 .NET 在本次脚本进程中编译，受脚本策略约束。环境预检和解压校验失败时不会启动应用。

## 判读

只有脚本退出码为 0 且 `summary.json` 中 `ok` 为 true、`stage` 为 `COMPLETE` 时，所选模式才通过。任何一项失败都会停止后续模式。窗口及页面操作由应用内的合成场景驱动，不能当作真人授权或企业验收。

| 检查 | 必须看到的结果 |
| --- | --- |
| 运行与退出 | 壳进程实际 PID、Node 与 WebView2 进程、包架构、隔离和 InPrivate 状态通过检查。最后一次正常关闭发出停止请求，Node 退出码为 0，Job 清空，浏览器退出，自测数据根清除 |
| 常规 | 同一数据根的二次启动被拒绝，探测进程退出码为 1 并完成回收。正式测试进程继续完成多个会话、审批、工具回执及 HiLog 样本检查。更换 Node 和浏览器进程后，三个会话摘要分别保持一致，并且执行回执摘要 `runReceiptTag` 与首轮一致 |
| 双端 | A、B 同时运行，六个进程 ID 各不相同，两个会话摘要不同。A 发出演练委托，B 在自己的 DSH 中执行核对并生成对应回执，A 核对原委托，重复码被拒绝 |
| 异常恢复 | 首轮仅测试所属的 Node Job 被异常终止，退出码为 125。脚本检查 Job 清空、浏览器退出、会话摘要恢复、未重复执行和第二次正常回收 |

摘要中的 `nativeArch` 表示 Windows 系统架构，`execution` 表示包在系统中原生运行或仿真运行。ARM64 上的 x64 仿真不能证明物理 x64 兼容。双端测试用同一台机器的两个应用实例，通过有限的本地合成码交换信息，没有连接跨机网络或 团队通信。会话摘要用于比较会话绑定。常规自测另外比较 `runReceiptTag`，它是本机应用以执行证据关联出的完整 `runReceiptId` 再做 SHA-256 后的前 12 位小写十六进制字符。摘要相同只能核对两轮引用的一致性，真实执行仍应复核 DSH 的事件记录。同样，鸿蒙设备演练不能证明 企业真机结果。

## 证据与故障

- 脚本会显示本次的随机目录名，例如 `pg-xxxxxxxxxxxx`。在工作根下打开同名目录可找到脱敏汇总 `summary.json`。未指定工作根时使用系统临时目录。如果 PowerShell 未能加载校验器、无法创建目录或无法写入摘要，可能只有终端阶段码。
- 可复核的本机原始文件留在 `Self`、`Pair\A`、`Pair\B` 和 `Recovery` 子目录。它们包括 `desktop-report.json` 和合成场景截图。核对后只按授权范围分享脱敏汇总，不上传整个测试目录、配对文件、原始截图或用户路径。摘要中包含短会话摘要与进程号，仍应按内部流程复核。
- 每个桌面自测有 180 秒硬上限，外层脚本从进程启动计时，最多等待 195 秒。双端并发计算各自时限。外层不按 PID 或进程名杀进程。超时后需核实实例是否退出再清理本次工作目录。解压和系统审核时间单独计算。
- 收到 `PG_SHA256_MISMATCH` 应停止并确认来源。收到 `PG_USE_SHORT_WORKROOT` 可使用更短的已授权本机目录。收到 `PG_APPLICATION_EXIT` 可在对应原始报告中核对首个失败阶段及回收状态。不要用旧报告补齐本轮缺口。
- 可用错摘要作负控，将命令中的 `-Sha256` 值临时换成 `('0' * 64)`，应在解压前失败并返回非零退出码。负控不计入业务自测通过数。
