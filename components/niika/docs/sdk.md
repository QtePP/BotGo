# 只读日志提供方接口 1.0.0

一个工作台实例只选择一个提供方。宿主按显式 ID 选择，提供方缺失、重复、版本不兼容或无法创建时直接报错。前端、CLI 和可选 Cordis 服务共用 `createWorkbench`。

```js
import { createWorkbench } from './packages/core/index.mjs'
const reader = createWorkbench()
try {
  const doc = reader.load('07-12 23:59:59.875 4102 4103 W A01234/Queue: retry 1')
  const result = doc.filter({ tag: 'Queue', levels: ['W'] })
  console.log(result.matched, result.records[0].line)
} finally {
  reader.dispose()
}
```

## 数据约定

- `load(text)` 返回当前文档的 `records`、`total`、`unparsed` 和 `filter(query)`。过滤不改变源顺序和对象。`query(text, query)` 适于仅查询一次的调用方。
- 返回值为 `{total, matched, records}`。每个记录含 `line`、`raw`、`parsed`、`time`、`pid`、`tid`、`level`、`domain`、`tag` 和 `message`。物理行号从 1 开始，完全空白的零长度行跳过，保留有空格的行。未知行的 `level` 为 `?`。
- 关闭工作台后，通过原文档接口发起的新查询也会失败。已交付给调用方的文本和数组不具有撤销能力。不要将原文、剪贴板、机密或文件名写入遥测。
- 显示顺序取自输入文件。时间图按一天内的时刻聚合。同一时刻可能来自不同日期。缺少时间戳的续行留在列表中，不会凭空获得时间。日志出现不能说明服务端收到了业务事件，也不代表验收通过。

## 自定义提供方

```js
import { createWorkbench } from './packages/core/index.mjs'
import { hilog } from './plugins/hilog/index.mjs'
const delegated = {
  id: 'demo-reader', version: '0.1.0', sdk: '1.0.0', service: 'logs.read',
  open() {
    const handle = hilog.open()
    return { parse: handle.parse, select: handle.select }
  },
}
const local = createWorkbench({ provider: delegated.id, providers: [delegated] })
local.dispose()
```

`open()` 同步返回 `parse(text)`、`select(rows, query)`，可提供一次性 `dispose()`。提供方必须是已审阅的可信代码。进程内的接口约束不提供恶意代码隔离。当前桌面装配器只接受已审阅的 `hilog` 组件、`index.mjs` 入口和具名导出 `hilog`。其他服务、权限、设备采集及业务动作需要单独设计与验证。

SDK 版本采用精确匹配。服务接口发生变化时先发布独立候选和对应测试，再由使用方决定是否兼容。宿主对同一标识拒绝静默回退或优先级覆盖。
