# HiLog 文本解析与筛选

[解析模块](../plugins/hilog/engine.mjs) 只处理调用方传入的字符串。它不读取文件、不连接设备，也不发送日志。以下样例和[测试数据](../tests/engine.test.mjs)均为人工构造。

## 可识别的行

```text
07-12 23:59:59.875  4102  4103 W A01234/Queue: retry 1
07-13 00:00:00.125 4102-4103/org.example.demo I 0ABCD/Queue: ready
07-13 00:00:01.375 4102-4103 A01234/Queue org.example.demo E timeout
07-13 00:00:01.600 4102 4103 D A01234/org.example.demo/Render::Queue: redraw
    at render()
```

| 行 | 识别依据 | 结果 |
| --- | --- | --- |
| 1 | [OpenHarmony 命令行格式](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/dfx/hilog.md)给出了 PID、TID、级别和领域标签的排列顺序。 | `tag` 为 `Queue`，`domain` 为 `A01234`。 |
| 2 | [IDE 日志示例](https://developer.huawei.com/consumer/en/doc/harmonyos-guides-V2/ide-debug-hilog-0000001172459337-V2/)展示了 `PID-TID/进程名` 写法。 | `pid` 为 `4102`，`tid` 为 `4103`。 |
| 3 | [IDE 日志窗口说明](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-guides/ide-setup-hilog/)列出时间、进程和线程、标签、包名、级别与正文六列。这里用空格模拟列间隔。 | `level` 为 `E`，`message` 为 `timeout`。 |
| 4 | [日志排查示例](https://developer.huawei.com/consumer/cn/doc/harmonyos-faqs/stability-kit-troubleshooting-0009/)展示了领域与标签之间带包名的写法。 | `tag` 为 `Render::Queue`，包名保留在 `raw` 中。 |
| 5 | 续行缺少可识别的行首。 | `parsed` 为 `false`，原文可全文搜索。 |

支持 `MM-DD`、`YYYY-MM-DD` 或省略日期。时钟采用 24 小时制 `HH:mm:ss`，小数部分可省略或保留 1 至 9 位。日期缺少年份时允许 2 月 29 日。列间可用空格或制表符。命令行正文从标签后的单个冒号开始，去掉紧跟的一个分隔空格或制表符，保留正文中的缩进和冒号。解析时忽略常见 ANSI 颜色码。

## 使用示例

在项目根目录执行模块代码时可以这样导入。

```js
import { parseLog, filterLogs } from './plugins/hilog/engine.mjs';

const records = parseLog([
  '07-12 23:59:59.875  4102  4103 W A01234/Queue: retry 1',
  '07-13 00:00:00.125 4102-4103/org.example.demo I 0ABCD/Queue: ready',
  '07-13 00:00:01.375 4102-4103 A01234/Queue org.example.demo E timeout',
].join('\n'));

const result = filterLogs(records, {
  tag: 'Queue',
  start: '23:59:59',
  end: '00:00:00',
});
console.log(result.map(row => row.line)); // [1, 2]
```

`parseLog(text)` 以 LF、CRLF 或 CR 划分物理行。长度为零的行不生成记录，纯空白行和重复行保留。结果按原顺序排列。

| 字段 | 说明 |
| --- | --- |
| `line` | 从 1 开始的原始行号，空行也占行号。 |
| `raw` | 不含换行符的原始字符串，保留前后空白、颜色码和可能的字节序标记。 |
| `time` | 行内时分秒及原始小数，日期留在 `raw`。 |
| `pid`、`tid` | 进程号和线程号，均以字符串保存，保留前导零。 |
| `level` | `D`、`I`、`W`、`E`、`F`，未解析时为 `?`。 |
| `domain`、`tag` | 领域保留类型前缀及原始大小写。IDE 单独显示标签时领域为空字符串。 |
| `message`、`parsed` | 成功时为正文和 `true`。未识别的行返回原文和 `false`，时间、进程号、线程号、领域、标签均为空字符串。 |

## 组合筛选

`filterLogs(records, query = {})` 返回新数组，保留原记录对象和顺序。每条记录须同时满足所有启用的条件。省略条件或传入空字符串即可停用相应的字符串条件。

| 条件 | 匹配规则 |
| --- | --- |
| `text`、`exclude` | 对整行 `raw` 进行字面子串查找，前者要求包含，后者要求不包含。`.*` 只查找这两个字符。 |
| `caseSensitive` | 默认 `false`，对上述两个条件和原行使用 JavaScript `toLowerCase()`。传入 `true` 时区分大小写。 |
| `levels` | 传入级别数组。选中其中任一级别即通过。缺省、空数组或同时包含五个已知级别时保留全部行。`['?']` 可单独查看未解析行。 |
| `tag`、`domain`、`pid`、`tid` | 按字符串精确匹配，始终区分大小写和前导零。 |
| `start`、`end` | 使用 `HH:mm:ss` 或后接 1 至 3 位小数的时间。可只指定一端。启用时间条件后排除无时间的行。 |

时间按每天的本地钟面比较，不做时区换算，也不按日期截取。起点和终点均包含。未指定小数时，起点取该秒的 `.000`，终点取 `.999`。指定小数时右补零到毫秒，日志中更细的精度截至毫秒。起点晚于终点表示跨午夜。例如 `23:59:59` 到 `00:00:00` 覆盖每天最后一秒和第一秒。非法查询时间会抛出 `RangeError` 并指出 `start` 或 `end`，即使输入数组为空也会校验。

## 适用范围

- 仅支持已解码的纯文本。压缩文件和二进制日志需由调用方先解码。模块在内存中构建完整记录数组。
- 不处理 Unix 秒数、开机相对时间、独立时区列或任意重排的自定义列。格式不匹配时保留原行，不猜测前一条记录的时间或级别。
- IDE 六列文本中的标签和包名各占一个无空格字段。命令行标签内的 `::` 会保留，单个冒号作为正文分隔。形如 `org.example/` 的标签前缀会被当作包名移除，遇到歧义可核对 `raw`。
- 解析结果保留原文，未作脱敏。显示日志时请按纯文本渲染。分享日志前需另行检查内容。
