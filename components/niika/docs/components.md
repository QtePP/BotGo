# 离线引入通用组件

使用 Node.js 22 或更高版本，在 Niika 根目录执行。命令适用于 macOS 终端和 Windows Git Bash。示例使用独立的包目录和演练镜像，请为每次新演练选空目录。镜像只记录可用版本和活动指针，切换指针不会改写源码、加载插件或重启任何应用。

## 发送端组包

```sh
node scripts/component.mjs pack plugins/hilog ../hilog-0.1.0
node scripts/component.mjs verify ../hilog-0.1.0
```

包目录必须尚不存在，父目录须已存在。仅移交生成的目录，按二进制原样复制，避免换行转换。把输出中 64 位小写十六进制的 `digest` 通过独立可信渠道交给接收端。只使用已审阅的通用组件。白名单文件中的注释、内嵌数据和其他内容也会随包交付，组包工具不会识别或脱敏。

`component.json` 只接受以下字段，示例与目录布局对应。

```json
{
  "id": "hilog",
  "version": "0.1.0",
  "sdk": "1.0.0",
  "entry": "index.mjs",
  "files": ["index.mjs", "engine.mjs"]
}
```

- `id` 以小写英文字母开头，其余只允许小写字母、数字、短横线，最长 48 个字符。版本为三个以点分隔的非负十进制整数，每段至多 9 位，不带多余前导零。SDK 必须精确匹配 `1.0.0`。兼容性检查仅校验声明，功能需要单独验收。
- `entry` 须为清单内的 `.mjs` 文件。最多 128 个根目录普通文件，文件名以 ASCII 字母或数字开头，只含字母、数字、点、下划线、短横线，最长 120 个字符，不能以点结尾。拒绝路径、软链接、硬链接、大小写重名、Windows 设备名以及 `component.json`、`checksums.json`、`upstream.lock.json`、`package.json` 等保留名称。
- 清单使用 UTF-8，最大 256 KiB，连同所列文件合计最多 32 MiB。源目录的其他文件、子目录及 Git 历史都不会复制。包内只允许清单、列出的文件和自动生成的 `checksums.json`。
- `checksums.json` 记录清单及逐文件 SHA-256，`digest` 是该校验文件原始字节的 SHA-256。摘要只能核对内容，无法证明发布者身份。若包和摘要同时被替换，单独校验包内清单无法发现来源变化。

## 接收端核验和验收

将下方占位值替换为独立取得的摘要。接收端路径按实际离线移交位置调整。省略 `--expect` 时只检查包内容和 SDK 声明。

```sh
DIGEST='替换为已核对的完整摘要'
node scripts/component.mjs verify ../hilog-0.1.0 --expect "$DIGEST"
node scripts/component.mjs import ../hilog-0.1.0 ../niika-mirror --expect "$DIGEST"
node scripts/component.mjs audit ../niika-mirror
```

首次引入使用不存在或空的镜像目录，父目录须已存在。后续只接受结构完整的镜像。候选位于 `../niika-mirror/components/hilog/0.1.0/`。检查根目录的 `upstream.lock.json`，确认版本、入口、各文件摘要和 `accepted: false`。首次引入时 `active` 和 `previous` 都是 `null`。重复引入相同版本和摘要不会改变状态，同版本不同内容会报错。

审阅并在隔离环境中独立验收该候选与目标 SDK 的行为，保留验收记录。验收通过后，使用同一份摘要显式切换。

### 预览候选

代码和来源均通过审查后，在独立目录生成候选页面。候选模式只读取包内已核对的模块字节。生成的页面会在打开时执行这些模块，只有经过授权和审核的代码才可打开。预览不能自动改变活动版本。

```sh
node scripts/build.mjs --candidate ../hilog-0.1.0 --expect "$DIGEST" --out ../niika-uat
```

打开 `../niika-uat/Niika.html`，先核对筛选、重复行、跨日和空结果，再核对接收方自己的适配层。输入应使用授权的演练材料。生成记录包含页面摘要与插件摘要，不能用构建成功代替验收。

### 显式激活与重建

```sh
node scripts/component.mjs activate ../niika-mirror hilog 0.1.0 --accepted "$DIGEST"
node scripts/component.mjs audit ../niika-mirror
node scripts/build.mjs --mirror ../niika-mirror --expect "$DIGEST" --out ../niika-active
```

`--mirror` 只消费通过验收并处于活动状态的版本。对照 `../niika-uat/build.json` 和 `../niika-active/build.json` 的 `htmlSha256` 与 `componentDigest`。不一致时停止交付。此操作生成新的网页，已生成的 EXE 不会被替换。构建 Windows 包时请在单独的构建副本内使用核对完成的 `Niika.html` 和 `build.json` 作为 `dist` 的两个输入，再执行 [Windows 构建](windows.md)。

`--accepted` 表示操作者已完成验收，工具只核对摘要并在锁文件记录 `accepted: true`。所有子命令均在本地读写，不访问网络，不执行包内脚本，不安装依赖，也不会把镜像中的文件传回发送端。

## 升级、回退和失败处理

升级时用新版本、对应新包和新摘要重复上述流程。导入候选不会切换活动版本。切换成功后，旧版本保留为 `previous`。若新版通过验收后发现行为回归，可以回退。

```sh
node scripts/component.mjs rollback ../niika-mirror hilog
node scripts/component.mjs audit ../niika-mirror
```

回退后用前一版本的独立可信摘要再执行 `build.mjs --mirror`，验证新目录里的页面摘要与曾经验收通过的旧版相同。回滚程序仍需单独恢复保留的已验收应用包。镜像的指针变更不会操作用户数据、桌面或设备。

### 一次性演练

执行 `node scripts/rehearse.mjs <已存在的临时父目录>`。它创建独立目录和一个仅供测试的 0.0.0 基线，依次检查导入未激活、错误摘要拒绝、预览、激活构建、回退重建与再次切换，输出 `rehearsal.json`。脚本用本地源码作为已知输入，不承担外部来源审查。0.0.0 从不作为发布版本。

回退仅交换当前版本和上一个已验收版本，再次回退会切回刚离开的版本。只有一个已激活版本时回退会报错。手工维护锁文件会破坏验收记录的可信度，请将镜像和可信摘要分开保管。

所有命令成功时向标准输出写一行 JSON，失败时向标准错误输出原因并返回非零退出码。写入前会复核镜像中所有版本，以同一文件系统内的重命名替换锁文件。校验失败保留原活动指针。遇到额外文件、摘要不符或遗留的 `.component-import` 时停止切换，勿强行覆盖。确认没有其他写入进程后，保留原目录供排查，在新空目录用可信离线包重新演练并核对活动版本。请使用独占的本地工作目录，避免并发改写文件。工具不提供断电恢复、对抗本机恶意写入者或签名验证能力。

运行 `node --test tests/component.test.mjs` 可在临时目录测试两版切换、冲突、篡改和路径拒绝。测试只使用合成样例。
