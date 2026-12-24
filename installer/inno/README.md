# 可选的 Inno Setup 安装包

本目录是 [原生安装器](../README.md) 的独立构建方案。每个架构交付一份 `PaymentGo-UAT-Setup.exe`。只在构建机使用 Python 3.9+、同一版本完整源码和已安装的 Inno Setup 7 或 6。安装机只需对应架构的 Windows、.NET Framework 4.8+ 和 WebView2 Evergreen。脚本不下载工具、不代签、不安装依赖。

## 构建机

在仓库根目录运行。先用 [账号 UAT 组装器](../../scripts/uat_package.py) 的 `pack` 和 `verify` 生成、核验 0.3.0 账号包。通过独立渠道取得该次审核留存的 `PaymentGo/manifest.json` 原始文件 SHA-256。它与整份 ZIP 的摘要不同。不要用待验证目录新算的值替代获批值。将获批 ZIP 原样解压到本地固定磁盘的短路径，保留 `PaymentGo/` 根目录。每个架构使用不同的输出目录。

以下示例适用于 PowerShell。先替换清单摘要。输出目录须已存在，且没有同名安装包。

```powershell
$stage = 'D:\UAT\approved\PaymentGo'
$pin = '<已审核的 manifest.json 的 64 位十六进制 SHA-256>'
$out = 'D:\UAT\releases\0.3.0\x64'
$payload = @('--stage', $stage, '--arch', 'x64', '--manifest-sha256', $pin)

python -I -B installer/inno/build.py --check-template
if ($LASTEXITCODE) { throw '模板检查失败' }
python -I -B installer/inno/build.py @payload --out $out
if ($LASTEXITCODE) { throw '构建失败' }
```

- 默认先查找系统 Program Files 中的 Inno Setup 7，再查找 6。可以在任一编译命令末尾加 `--compiler 'C:\Program Files\Inno Setup 7\ISCC.exe'` 指定已审核的绝对路径。脚本读取文件版本，只接受主版本 7 或 6。显式路径失败会停止。请自行核对工具来源及许可。
- `--check-template` 在新临时目录里对 x64、ARM64 两个分支各运行一次 ISCC 的 `/O-`。只检查语法，不生成安装包，不接触账号或注册表。要构建 ARM64，请替换架构为 `arm64` 并换用相应输入和输出目录。
- `python -I -B installer/inno/build.py @payload --verify-only` 只做目录验证，可在没有 ISCC 的组装机执行。常规构建已包含这一步。仅支持解压后的干净目录，不接受安装目录、工作树、旧演练版、测试登录入口、用户资料或额外文件。
- 脚本按格式 1 清单逐项核对目录、依赖和摘要，拒绝链接、额外目录及非法文件名。在临时目录封存副本并用 `uat_package.verify` 复核同一源码、运行时锁、架构、`account-uat` 版本及 `PaymentGo.Program` 登录入口。保留上游校验器的警告供审核。原始 Windows 探针和审批记录应单独保存，目录复核无法重新执行当时的测试。
- ISCC 只读取独立副本和按清单生成的文件项。编译成功后仅发布单个安装程序，输出 JSON 带文件大小和 SHA-256。出现分卷、额外文件或同名目标时终止。构建目录需预留临时 ZIP、完整文件副本和安装程序所占空间。若后续由组织签名，请重新记录最终安装包的摘要。

## 当前用户安装

两种安装包同名，请分目录保存。Inno 版拒绝原生安装器的 `--verify-only`、`--uninstall` 等双连字符参数。本页的 `--verify-only` 只传给 Python 构建脚本。

在隔离的 Windows 普通账号中运行安装程序。安装位置固定为 `%LOCALAPPDATA%\PaymentGo-UAT\PaymentGo.exe`。开始菜单项为 PaymentGo UAT。安装器不写账号配置，不删除 `%LOCALAPPDATA%\PaymentGo-UAT-Data`。缺少依赖时停止，由软件管理员按本地流程处理。

此模板仅支持全新安装。同一登录会话中，两种安装器用同名互斥锁避免并发操作。检测到已有程序目录、同名快捷方式、原生或 Inno 卸载记录、用户或机器级协议、用户另选处理程序时会停止。升级或更换安装器前，先正常退出应用并使用原有卸载程序。请保留其他来源的目录、协议和用户选择。

安装器将当前用户的 `paymentgo-uat:` 协议暂存并用注册表重命名发布。Windows 把单个 URI 作为 `--auth-callback` 的参数交给宿主，格式为 `paymentgo-uat:/auth/callback`。卸载只清理归属、命令和键结构仍完全匹配的协议。请勿记录真实回调 URI、令牌或凭据。

## 验收

`python -I -B installer/inno/test_inno.py -v` 使用合成输入和模拟编译器测试构建流程，不启动 Windows 程序。实际发行前，用两版 ISCC 分别检查模板，并在对应架构的获准隔离 Windows 环境完成以下验证。

1. 全新安装后检查开始菜单、应用启动、账号未登录状态及目录内容。核对以下只读检查的结果。
2. 分别验证缺少依赖、指定其它目标目录、已有原生安装、同名快捷方式、已有协议及并发安装时会停止，原有文件与设置保持不变。
3. 在隔离测试服务验证合法单斜杠回调、过期及重放拒绝。核对注册命令不能替代实际登录验收。
4. 从 Windows 已安装的应用中卸载。确认程序、快捷方式和本安装的协议被移除，独立数据目录保留。另做一次协议被其他测试处理程序接管后的卸载，确认该注册完整保留。

```powershell
$app = Join-Path $env:LOCALAPPDATA 'PaymentGo-UAT\PaymentGo.exe'
$key = Get-Item -LiteralPath 'HKCU:\Software\Classes\paymentgo-uat\shell\open\command' -ErrorAction Stop
if (!(Test-Path -LiteralPath $app -PathType Leaf)) { throw '缺少宿主文件' }
if ($key.GetValue('') -cne ('"' + $app + '" --auth-callback "%1"')) { throw '协议命令不匹配' }
```
