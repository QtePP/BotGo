# PaymentGo UAT 单文件安装器

用户只需拿到与电脑架构匹配的 **PaymentGo-UAT-Setup.exe**。双击确认即可安装到当前用户的 %LOCALAPPDATA%\PaymentGo-UAT，开始菜单会出现 PaymentGo UAT。安装完成后可选择打开应用。安装器使用 Windows 自带的 .NET Framework 4.8，应用另需 WebView2 Evergreen 运行时。安装器不联网、不请求管理员权限，也不会安装运行时。

[可选的 Inno 版](inno/README.md) 生成同名安装程序，请分别存放。这里的 --verify-only、--install、--uninstall 等参数只适用于 Framework 原生版。两种安装器不能互相覆盖升级。

## 构建

在 Windows 10 现代版本或 Windows 11 的本地固定磁盘工作目录中操作。使用 scripts/uat_package.py pack 生成并通过 scripts/uat_package.py verify 校验的账号 UAT 包。本次发布为 0.3.0，manifest.json 和 metadata.json 的 flavor 均须为 account-uat，入口须为 PaymentGo.Program。旧版便携包无法使用此安装器。需要仓库中的 installer\NativeSetup.cs、installer\BuildSetup.cs 和 shell\PaymentGo.ico。以下 PowerShell 示例从仓库根目录运行，输出目录须已存在，目标安装包不能已存在。

~~~powershell
$repo = (Resolve-Path .).Path
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path $csc)) { $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe' }
& $csc /nologo /noconfig /langversion:5 /codepage:65001 /target:exe /reference:System.dll,System.Core.dll /out:build-setup.exe installer\BuildSetup.cs
if ($LASTEXITCODE -ne 0) { throw '编译构建工具失败' }
& .\build-setup.exe $repo .\payload.zip .\PaymentGo-UAT-Setup.exe x64 0.3.0
if ($LASTEXITCODE -ne 0) { throw '安装包构建或校验失败' }
Get-FileHash .\PaymentGo-UAT-Setup.exe -Algorithm SHA256
~~~

构建参数依次为仓库根目录、已验证 ZIP、新生成的 EXE 路径、x64 或 arm64、三段数字版本号。构建器接受从 0.3.0 开始的正式版本，版本号须与发布 ZIP 一致。构建器调用 Framework 自带的 csc.exe，以 C# 5 编译独立卸载程序和 AnyCPU 界面，再把 ZIP 与卸载程序作为资源嵌入安装器。发布前会直接执行生成文件的 --verify-only。它校验两个资源的 SHA-256、ZIP 结构、本地文件头、路径、清单覆盖率、文件哈希及关键 PE 的目标架构。校验过程不解压到磁盘、不启动 PaymentGo、不改用户设置。构建器本身会在目标旁创建临时目录。

请单独传递可信的最终 EXE 哈希，交付前按团队要求完成签名。构建器不签名。内嵌校验可发现资源损坏，无法鉴别被整体替换的安装器。发布 ZIP 的依赖锁、源码和 Windows 桌面验收仍由现有构建流程检查。

## 静默验收

以下命令应在已授权、可还原且未安装 PaymentGo UAT 的 Windows 测试用户下执行。第一条调用只校验。第二条会真实安装并禁止自动启动。第三条会卸载。

~~~powershell
$setup = (Resolve-Path .\PaymentGo-UAT-Setup.exe).Path
function Invoke-PaymentGoSetup([string]$Options) {
    $p = Start-Process -FilePath $setup -ArgumentList $Options -PassThru -Wait
    if ($p.ExitCode -ne 0) { throw "安装器退出码 $($p.ExitCode)" }
}
Invoke-PaymentGoSetup '--verify-only'
Invoke-PaymentGoSetup '--install --silent --no-launch'
$root = Join-Path $env:LOCALAPPDATA 'PaymentGo-UAT'
$scheme = 'HKCU:\Software\Classes\paymentgo-uat'
$key = Get-Item "$scheme\shell\open\command"
if ($key.GetValue('') -cne ('"' + $root + '\PaymentGo.exe" --auth-callback "%1"')) { throw '协议命令不匹配' }
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'PaymentGo UAT.lnk'
if (!(Test-Path $link)) { throw '缺少开始菜单快捷方式' }
Invoke-PaymentGoSetup '--uninstall --silent'
foreach ($item in @($root, $link, $scheme, 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PaymentGo-UAT')) {
    if (Test-Path $item) { throw "卸载后仍存在 $item" }
}
~~~

退出码 0 表示成功，1 表示校验或操作失败，2 表示参数错误，3 表示取消，4 表示安装已成功但未能启动应用。--silent 关闭界面，--no-launch 禁止自动启动。注册命令通过固定参数 --auth-callback 把带双引号的单个 URI 传给 PaymentGo.exe，地址使用单斜杠 paymentgo-uat:/auth/callback，安装器不会执行或解析收到的 URI。验收注册表中命令的内容不能取代打开测试深链接、检查客户端接收和账号状态的验收。

## 受控升级

先退出 PaymentGo UAT。双击新安装包或运行同一条 --install --silent --no-launch 命令即可升级。仅接受当前用户原生安装器管理的同架构 account-uat。原安装版本不能高于目标版本。相同版本可以更换构建，版本、ZIP 和卸载程序哈希都相同则只复核文件，不改目录、快捷方式和注册项。相同版本内没有额外的构建先后顺序，请使用已核实哈希的目标修订包。

升级前会确认旧版协议命令、快捷方式目标和哈希、卸载登记、程序和清单的版本、架构、入口及清单内每个文件的 SHA-256。更换构建时还会以只读反射核对旧卸载程序内的版本、架构和 ZIP 摘要。新目录完整解压并验证后，在同一个卷内交换目录和卸载登记。原协议、快捷方式以及安装目录之外的账号工作区和策略配置保持不变。不会调用旧安装程序的命令，也不会启动旧应用。静默安装时请使用 --no-launch 禁止自动启动。

在可还原的测试账户里先安装旧构建，退出应用后，用新版依次运行 --verify-only、--install --silent --no-launch。检查以下结果后再运行一次相同安装命令，确认重复安装不会重写文件。测试结束如需卸载，应使用本次升级成功的安装包或 Windows「设置 → 应用」。

~~~powershell
$root = Join-Path $env:LOCALAPPDATA 'PaymentGo-UAT'
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'PaymentGo UAT.lnk'
$reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PaymentGo-UAT'
if ($reg.PayloadSHA256 -ne (Get-FileHash .\payload.zip -Algorithm SHA256).Hash) { throw 'ZIP 摘要不符' }
if ($reg.ManifestSHA256 -ne (Get-FileHash "$root\manifest.json" -Algorithm SHA256).Hash) { throw '清单摘要不符' }
if ($reg.UninstallSHA256 -ne (Get-FileHash "$root\Uninstall.exe" -Algorithm SHA256).Hash) { throw '卸载程序摘要不符' }
if ($reg.ShortcutSHA256 -ne (Get-FileHash $link -Algorithm SHA256).Hash) { throw '快捷方式摘要不符' }
Get-Item $root, "$root\PaymentGo.exe", $link | Select-Object FullName, CreationTimeUtc, LastWriteTimeUtc
~~~

负向验收时可在隔离环境分别保持应用运行、添加一个额外测试文件或尝试更低版本。每种情况都应返回 1，并保留原程序、原协议和原快捷方式。要演练交换失败，可由测试进程暂时阻止重命名卸载登记，核对旧程序和登记是否恢复。仅在已获授权的测试用户中操作。

## 卸载与保护范围

从 Windows「设置 → 应用」选择 PaymentGo UAT 即可卸载，也可用原始安装包运行 --uninstall --silent。应用账号和本地数据必须持久化在安装目录之外。卸载器仅管理固定的应用目录、当前用户的开始菜单快捷方式、协议注册和卸载项。安装器不清理账号数据、登录缓存、其他版本或用户选择的默认应用。

安装器接受 scripts/uat_package.py 通过 assemble.entry 写入的常规 DEFLATE 文件。它拒绝符号链接、重解析点、路径穿越、设备名、同名别名以及超限压缩包。程序按 .NET 4.8 长路径模式运行，Windows 内置编译器自身仍建议在较短的本地目录中工作。若检测到陌生协议、同名目录或快捷方式、其他安装记录、安装树内出现额外文件或已安装文件被修改，将停止对应操作以保护现有内容。

安装、升级和卸载在同一用户下互斥，并与当前桌面中的应用主窗口互斥。程序文件先放入同盘临时目录，注册项通过私有临时键重命名发布。提交前异常会尝试恢复目录、快捷方式和注册项。提交后的清理失败会保留残余并报告，不会把已部分删除的程序重新注册。进程被强制中断或断电时无法保证自动恢复。通过系统设置卸载时，运行中的 Uninstall.exe 会移到本地临时文件名，退出时由系统 cmd.exe 有限次尝试删除该随机文件。若系统策略阻止清理，可能留下 pg-remove-*.exe。通过原始安装包卸载不需要这一步。
