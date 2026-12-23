# Niika Windows 便携版

## 离线构建

在 Windows 11 的本地磁盘上准备项目、两个原始 NuGet 包和可写的输出位置。以下命令从项目根目录执行。构建只使用系统自带的 .NET Framework 编译器和本地包，不下载文件、安装组件、启动共享编译服务器或运行 Niika。

- `apps/desktop` 需要 `Niika.cs`、`Niika.manifest` 和 `Niika.ico`。
- `dist/Niika.html` 与 `dist/build.json` 必须来自同一次前端构建。JSON 中的 `version` 是非空版本字符串，`htmlSha256` 是 HTML 文件的 64 位十六进制 SHA-256 摘要。
- 示例把两个 NuGet 包保存在项目旁的 `..\tools` 目录。文件名可改，内容必须与下表一致。

| 示例文件 | NuGet 包及版本 | SHA-256 |
| --- | --- | --- |
| `webview.nupkg` | Microsoft.Web.WebView2 1.0.4402.50 | `ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b` |
| `compiler.nupkg` | Microsoft.Net.Compilers.Toolset 4.14.0 | `941a9cf3ea618d88d01a3dd6b1a45a06bcf07716a9f81ce4031caa3edd24a845` |

### 直接构建

先用 Windows 自带的 `csc.exe` 编译命令行工具。下面的 PowerShell 命令将它保存在新建的临时目录，避免覆盖已有工具。

```powershell
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$temp = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ('Niika-build-' + [guid]::NewGuid().ToString('N')))
$builder = Join-Path $temp.FullName 'PortableBuilder.exe'
& $csc /nologo /langversion:5 /codepage:65001 /target:exe /optimize+ "/out:$builder" '/reference:System.dll,System.Core.dll,System.IO.Compression.dll,System.Web.Extensions.dll' .\scripts\PortableBuilder.cs
if ($LASTEXITCODE -ne 0) { throw 'PortableBuilder compilation failed.' }
```

调用格式为 `PortableBuilder.exe <repoRoot> <webview.nupkg> <compiler.nupkg> <arch> <newOutputFolder>`。在同一窗口按目标架构选择命令。

```powershell
& $builder . ..\tools\webview.nupkg ..\tools\compiler.nupkg arm64 .\out\portable-arm64
& $builder . ..\tools\webview.nupkg ..\tools\compiler.nupkg x64 .\out\portable-x64
```

### 可选 PowerShell 入口

如果组织允许执行本地脚本，可在 Windows PowerShell 5.1 或 PowerShell 7 中使用以下入口。它会编译并调用同一个打包工具，退出时清理临时工具。请遵守组织的执行与签名策略。

```powershell
.\scripts\build-windows.ps1 -Arch arm64 -WebView2Package ..\tools\webview.nupkg -CompilerPackage ..\tools\compiler.nupkg -Output .\out\portable-arm64
```

### 结果检查

输出路径可以是相对路径或本地绝对路径，目标文件夹必须尚不存在。打包工具会创建缺少的父目录，拒绝覆盖已有文件或目录。退出码 `0` 表示构建成功，`1` 表示构建失败，`2` 表示参数数量不对。清理受阻时工具会打印残留临时目录的位置。

工具先核对两个包的摘要，再解压所需条目。它校验待嵌入 HTML 的摘要，用 Roslyn 4.14.0 在独立临时目录中以 `/deterministic+` 和 `/platform:arm64` 或 `/platform:x64` 编译。Windows ARM64 上的 AnyCPU 程序可能以 x64 进程启动，导致 ARM64 加载器无法加载。因此发布前还会检查程序和加载器的 PE 架构。所有检查完成后，工具将便携目录改名到指定位置。

## 交付与运行

请复制整个输出目录，保留以下八个文件。`Niika.exe` 已内嵌页面，无需另附前端文件或编译器。

| 文件 | 用途 |
| --- | --- |
| `Niika.exe` | 未签名的桌面程序 |
| `Microsoft.Web.WebView2.Core.dll`、`Microsoft.Web.WebView2.WinForms.dll` | SDK 中的 `net462` 程序集 |
| `WebView2Loader.dll` | 与目标架构匹配的本机加载器 |
| `LICENSE.txt`、`NOTICE.txt` | SDK 原始许可与声明 |
| `metadata.json` | 程序版本、架构、编译器及 SDK 版本、HTML 和两包摘要、程序签名状态 |
| `SHA256SUMS.txt` | 除清单自身以外七个文件的 SHA-256 摘要 |

请按 Windows 机器架构选用 ARM64 或 x64 目录，不要混用 DLL。目标环境需已有 .NET Framework 和 Microsoft Edge WebView2 Evergreen 运行时。ARM64 版面向配有 .NET Framework 4.8.1 的 Windows 11 ARM64 机器。

双击 `Niika.exe` 启动。普通启动使用 `%LOCALAPPDATA%\Niika\WebView2` 作为 WebView2 数据目录，浏览器控制器采用 InPrivate 模式。便携目录不包含运行时或用户数据。

## 可选自测

从新目录运行自测。若同名报告或截图已经存在，程序返回 2 并保留旧证据。只截取应用页面，结果包含运行时版本、进程架构、应用摘要、HTML 摘要和截图摘要。无法判断架构时不得标作该平台通过。

构建结果只记录文件与编译信息。要验收窗口和页面，在对应架构的 Windows 图形桌面上单独运行自测。下面的示例为每次检查新建工作目录，避免覆盖旧报告。检查 x64 版时把路径改成对应目录。

```powershell
$exe = (Resolve-Path -LiteralPath .\out\portable-arm64\Niika.exe).Path
$check = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ('Niika-check-' + [guid]::NewGuid().ToString('N')))
$process = Start-Process -FilePath $exe -ArgumentList '--self-test' -WorkingDirectory $check.FullName -Wait -PassThru
$check.FullName
$process.ExitCode
Get-Content -LiteralPath (Join-Path $check.FullName 'niika-check.json') -Encoding UTF8 -Raw
node scripts/verify-windows.mjs .\out\portable-arm64 arm64 $check.FullName
```

请同时检查退出码为 `0`、`niika-check.json` 中 `ok` 为 `true`，并打开同目录的 `niika-screen.png` 核对初始画面。自测使用独立的临时 WebView2 数据目录。启动或页面检查失败时可能没有截图。退出码 `124` 表示自测超过 40 秒，`2` 表示错误报告写入失败。请按架构分别记录结果。
