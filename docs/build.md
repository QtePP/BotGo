# 构建与核验

此仓以 Windows 11、.NET Framework 4.8、WebView2 Evergreen 为评审环境。独立构建，在本机的短路径新建工作目录。构建工具、Windows 归档和运行时不进入源码提交。上游有独立许可证，分发前应复核依赖权利、代码签名和组织策略。请不要通过关闭系统策略运行候选。

## 从克隆副本直接复测

Windows 11 机器已有 Node 24.24.0、.NET Framework 4.8、WebView2 Evergreen 和系统内置的 tar 时，可以直接使用已提交的浏览器构建产物。无需全局安装插件、esbuild 或 Python。先准备经审核的离线目录，将 `compiler.nupkg`、`webview.nupkg` 和架构对应的 `dsh-x64.zip` 或 `dsh-arm64.zip` 放在其中。版本要求与下文一致。运行时归档由[固定依赖构建流程](windows-source.md)生成。通过独立渠道取得已批准 ZIP 的 SHA-256。

在项目根目录执行这两行。用本机的离线目录和已批准的 64 位十六进制摘要替换示例值。原生 ARM64 把架构参数换为 `arm64`。

```sh
node scripts/windows-lab.mjs local portal
node scripts/review-desktop.mjs x64 "D:/approved" "<DSH_ZIP_SHA256>"
```

第二条命令在系统临时区创建新的 PG-Review 目录，仅复制清单内的 35 个源码及运行输入。它核对运行时归档与工具链，编译应用，在新目录展开运行时，校验 Node 和 DSH 锁，再使用空白测试根运行 `--self-test`。成功输出 EXE 和报告路径。失败保留本次目录供定位，不进入日常用户配置。完整包的生成与验证继续按后文执行，不能直接把临时构建目录交给同事。

`node scripts/review-desktop.mjs --check-inputs` 可在构建前输出输入数量和内容摘要。该摘要与 ZIP 文件摘要算法的输入不同。提交中不包含上述离线依赖或正式凭据。

## 源码与 UI

1. 使用 [e018ed8b](https://github.com/deepseek-ai/deepseek-harness/tree/e018ed8b99eca2bef24dcd5299146e4e9ab002c4) 的干净 checkout。按[源码构建记录](upstream.md)在专用环境构建。按[Windows 运行依赖](windows-source.md)生成两套 `dsh-<arch>.zip`。`LOCKS` 指向本仓 `scripts/locks`。
2. Node 24.24.0 下，在本仓根目录运行 `node components/niika/scripts/check.mjs`，输出 `components/niika/dist/Niika.html` 应与 `plugins/hilog/Niika.html` 字节相同。使用已有 esbuild 0.25.12 执行 `node scripts/build.mjs`，再运行 `node --test tests/*.test.mjs tests/*.spec.mjs`。请使用支持 Node 通配符的 Git Bash。两份客户端包的重建不应产生差异。
3. 要运行额外的上游集成测试，在上游 checkout 使用测试文件的绝对路径及 `node --import tsx/esm --test <本仓>/tests/rehearsal.upstream.mjs`。该文件依赖已构建的 DSH 工作区包。可将测试副本目录的 node_modules/@deepseek-ai 下各同名包链接至该 checkout 的对应工作区，按脚本锁的 source-graph.json 核对。此类链接不得提交或打包。
4. 使用 `python3 -B scripts/testpack.py candidate.zip` 仅导出 11 个编译输入及列明的运行文件。用独立渠道核对构建输入的 SHA-256。
5. 可单独更新侧栏 HiLog 插件。`runtime/plugins/hilog/overlay.yml` 是独立注册项，宿主只在检测到该组件目录时加载。组件缺件应修复整包。修改后重新组装及校验，不能把已校验包直接替换后当成原文件发布。

## Windows 候选

以下示例将架构设为 x64。预先准备已核对的 [WebView2 SDK 1.0.4402.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50) 和 [Roslyn Toolset 4.14.0](https://www.nuget.org/packages/Microsoft.Net.Compilers.Toolset/4.14.0) 的 NuGet 归档。BuildDesktop.cs 在解包前比对两个摘要。每个架构采用新的空目录，放入 candidate.zip、dsh-x64.zip、webview.nupkg 和 compiler.nupkg。在 Windows PowerShell 5.1 执行。

```powershell
$ErrorActionPreference='Stop'
$arch='x64'
$dir=(Get-Location).Path
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory("$dir\candidate.zip","$dir\src")
[IO.Compression.ZipFile]::ExtractToDirectory("$dir\dsh-$arch.zip","$dir\run\runtime")
$csc="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /langversion:5 /codepage:65001 /target:exe /optimize+ /out:BuildDesktop.exe /reference:System.dll,System.Core.dll,System.IO.Compression.dll,System.Web.Extensions.dll src\scripts\BuildDesktop.cs
if ($LASTEXITCODE) { throw 'compiler' }
& .\BuildDesktop.exe src webview.nupkg compiler.nupkg $arch $arch
if ($LASTEXITCODE) { throw 'build' }
Copy-Item "$arch\*" run
Copy-Item "src\runtime\*" "run\runtime" -Recurse -Force
$qa=New-Item -ItemType Directory -Path "qa-$arch"
$p=Start-Process "$dir\run\PaymentGo.exe" -WorkingDirectory $qa.FullName -ArgumentList '--self-test' -PassThru -Wait
if ($p.ExitCode) { throw 'self test' }
Compress-Archive -LiteralPath @("$dir\$arch",$qa.FullName) -DestinationPath result.zip
```

在组装机上，`result.zip` 只用于交叉核对编译摘要及相同候选的自测状态，不加入仓库。组装器只带入八个桌面文件，不打入自测目录。运行以下命令，替换架构后可组装另一版本。

```sh
python3 -B scripts/assemble.py --runtime dsh-x64.zip --overlay candidate.zip --arch x64 --result result.zip --out PaymentGo-x64.zip
python3 -B scripts/verify.py PaymentGo-x64.zip --arch x64
```

最后在干净目录按[云 Windows 核验](cloud-windows.md)复测完整包。摘要只能验证文件内容，无法代替签名。测试模式自动点击的确认仅验证程序分支。常规运行不能把它当成用户授权。
