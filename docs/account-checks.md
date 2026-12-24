# Windows 账号版离线验收

在已批准的独立 Windows 测试用户下执行。先用[原生安装器](../installer/README.md)安装 0.3.0 账号版，完全退出 PaymentGo UAT，保持交互桌面可用。机器需已有 .NET Framework 4.8、WebView2 Evergreen Stable、Windows PowerShell 5.1 且未配置企业 `Authority`。若已有策略，请换用干净测试机，保留原策略。

用与发行版对应的可信源码，在仓库根目录运行[验收脚本](../scripts/check_account.mjs)。预先通过可信渠道取得已安装 **PaymentGo.exe** 的 SHA-256，安装器和 ZIP 各有单独的摘要。准备离线 Roslyn 4.14.0 的 `compiler.nupkg`。输入与输出均使用本机固定磁盘上的短路径，支持空格。QA 父目录须已存在，每次使用全新子目录。

```powershell
$node = Join-Path $env:LOCALAPPDATA 'PaymentGo-UAT\runtime\node.exe'
$pkg = 'D:\approved inputs\compiler.nupkg'
$qa = 'D:\QA run 01'
$expected = Read-Host '输入可信的 PaymentGo.exe SHA-256'
if ($env:NODE_OPTIONS -or $env:NODE_PATH) { throw '请使用干净的测试环境' }
$approved = @(
  '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
  'd195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096'
)
if ((Get-FileHash -LiteralPath $node -Algorithm SHA256).Hash -notin $approved) { throw '随包 Node 校验失败' }
& $node .\scripts\check_account.mjs $pkg $qa $expected
if ($LASTEXITCODE -ne 0) { throw '验收未通过，请检查最后一个阶段' }
Get-Content -LiteralPath (Join-Path $qa 'checks.json') -Raw
```

默认三次登录均使用独立的 WebView2 私密窗口。仅在已批准测试独立 Microsoft Edge 的电脑上，在同一 PowerShell 会话中执行下列附加验收。第二次登录使用已安装的 Edge 和临时用户目录，需要 Framework64 的 WPF UI Automation 组件。脚本要求流程报告明确记录这次外部浏览器返回。

```powershell
& $node .\scripts\check_account.mjs $pkg 'D:\QA Edge 02' $expected --edge
if ($LASTEXITCODE -ne 0) { throw 'Edge 登录验收未通过' }
```

## 如何判读

脚本交叉检查原生安装登记、安装清单、元数据、14 个正式 C# 文件及另外 3 个构建输入。核对运行时清单与当前源码的 24 个运行文件后，把已校验的运行时和 3 个 WebView2 DLL 放入 QA 目录。编译器只从摘要锁定的离线包中解出。源码、测试程序和合成身份均留在安装目录外。

退出码为零且 `checks.json` 的 `ok` 为 `true`，表示 `AuthCheck`、`InstanceCheck` 和 [DesktopFlow](../tests/account/DesktopFlow.cs) 均通过。查看 `run\account-report.json` 核对两名合成用户、七个页面、三次换票、四次身份核验及三次注销后的旧令牌拒绝。`run\qa\flow.json` 记录单实例唤醒、回调重放、切换账号和恢复原会话的逐项结果。

主窗口由单独编译的测试程序运行，使用本机回环服务。Windows 通过已安装的 PaymentGo.exe 转发协议回调，十次并发启动也使用该安装文件。此流程没有验证企业身份服务、实际员工账号或生产联网环境。验收失败时保留现场并换新目录重试。QA 目录包含本地工作区、临时浏览器资料和截图，请勿整包外发。
