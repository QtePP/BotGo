# 连接器的只读接口

[`@paymentgo/connectors`](../runtime/plugins/connectors/index.js) 是宿主插件，插件名为 `paymentgo-connectors`。它依赖 `webServer`，向同一 Cordis 作用域的插件提供 `paymentgoConnectors`。包中只需 `index.js` 和 `package.json`，没有客户端入口或额外运行依赖。

## 工作台读取能力

工作台用同源请求读取 `GET /api/paymentgo/connectors`，附带 `X-Pg-Local: 1`。路由为 `exact`，认证策略为 `required`。DSH 完成身份验证后，插件只接受所有者身份，要求 Host 与当前绑定的 `127.0.0.1` 和端口一致。请求若有 Origin，必须与本机工作台同源。该标记请求头本身没有认证作用。

成功响应为 `{ version: 1, rows: [...] }`。每行只有 `id`、`label`、`mode`、`available`、`description`、`provider` 六个字段。`available` 为布尔值，其余字段为字符串。界面按 `mode` 区分 `local` 本机能力、`rehearsal` 合成演练和 `unavailable` 未接入。`available` 表示当前模式能否使用，演练可用也不代表企业系统已经连通。

| id | label | mode | available | provider | 实际范围 |
| --- | --- | --- | --- | --- | --- |
| auth | 身份认证 | local | true | dsh-owner | 检查 DSH 已认定的本机所有者身份，无企业单点登录 |
| chat | 私聊 | rehearsal | true | sample-chat | 固定内容预览，不发送 |
| devops | DevOps | rehearsal | true | sample-devops | 合成需求和构建状态 |
| model | 模型 | rehearsal | true | sample-model | 合成回复和本次激活以来观测到的回合结束次数 |
| device | 设备 | unavailable | false | none | 不扫描或操作设备 |
| knowledge | 知识与案例 | local | true | local-case-counts | 汇总候选复核状态，不读取正文 |
| portal | 门户 | rehearsal | true | sample-portal | 合成待办摘要，不访问站点 |

响应禁止缓存。宿主处理未认证请求。已通过宿主认证的非所有者、错误主机、跨源请求或缺少本机标记的请求返回 403。非 GET 方法返回 405。查询参数、请求体和分块传输返回 400。该路由只提供能力列表。

## 宿主插件调用

```js
export const inject = ['paymentgoConnectors']

export function apply(ctx) {
  const api = ctx.paymentgoConnectors
  const counts = api.summarizeCases(['pending', 'accepted', 'pending'])
  const events = api.summary()
  const preview = api.preview('chat')
  // counts.pending 为 2，events.turnsEnded 是事件计数，preview.synthetic 恒为 true。
}
```

- `list()` 返回与工作台接口相同的只读快照。
- `summary()` 返回 `turnsStarted`、`turnsEnded`、`toolsCalled` 和 `toolResults`。只按本次激活期间收到的四种事件类型累加，不读取会话身份、事件正文或历史记录。结束和返回次数无法证明推理或工具调用成功。
- `summarizeCases(states)` 接受最多 10,000 项的普通连续数组，元素只允许 [案例模块](../modules/cases.mjs) 的 `pending`、`accepted`、`returned`。返回 `{ total, pending, accepted, returned }`。由调用方提取状态，插件不保留输入。
- `preview(id)` 仅接受表中四个演练 ID，返回 `{ id, synthetic: true, text }`。不接受收件人、消息正文、凭据、路径、命令或其他附加参数。

调用参数不符合约定时抛出 `TypeError`。卸载会移除 HTTP 路由、服务和事件监听，旧引用失效。重新激活从零计数。服务供同一进程内受信任的插件使用，HTTP 所有者检查只作用于公开路由。接入其他提供方时，可在同一作用域替换此插件，保留服务名和字段约定，避免同时注册两个实现。

## 验证

在项目根目录运行 `node --test tests/connectors.test.mjs` 即可执行四项离线测试。已备好项目运行时的环境可在 Git Bash 中运行 `PG_CONNECTORS_HTTP_TEST=1 node --test tests/connectors.test.mjs`，额外执行一项临时回环端口测试。

[回环测试](../tests/connectors.test.mjs) 使用 Node.js 24.24.0、Cordis 4.2.2-alpha.3 和 DSH WebServer 0.4.0-alpha.1 的实际注册、认证分发、HTTP 处理和卸载流程。认证决策与事件由测试合成。已验证未登录 401、非所有者 403、缺少标记 403、POST 405、所有者 GET 200、重启后计数清零和卸载后 404。未使用真实账号，未连接企业服务、模型或设备。
