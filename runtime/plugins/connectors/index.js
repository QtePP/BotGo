/** Owner-only capability discovery and in-memory summaries for the review profile. */
export const name = 'paymentgo-connectors'
export const inject = ['webServer']

const path = '/api/paymentgo/connectors'
const examples = new Map([
  ['chat', '演练收件人 · 请复核示例需求的验收条件。此预览不会发送。'],
  ['devops', '示例需求 · 构建待核对，验收待确认。'],
  ['model', '这是固定的合成回复，没有调用模型。'],
  ['portal', '示例门户 · 待办 2 项，阻塞 1 项。'],
])

function row(id, label, mode, provider, description) {
  return Object.freeze({ id, label, mode, available: mode !== 'unavailable', description, provider })
}

function catalog(turnsEnded) {
  const rows = [
    row('auth', '身份认证', 'local', 'dsh-owner', '仅限本机工作台所有者访问，未接入企业单点登录。'),
    row('chat', '私聊', 'rehearsal', 'sample-chat', '只预览合成私聊内容，不查找联系人或发送消息。'),
    row('devops', 'DevOps', 'rehearsal', 'sample-devops', '预览示例需求和构建状态，未连接项目平台。'),
    row('model', '模型', 'rehearsal', 'sample-model', `仅提供固定合成回复。本次观测到 ${turnsEnded} 次回合结束，不代表真实推理。`),
    row('device', '设备', 'unavailable', 'none', '未接入设备，不能扫描、采集日志或执行操作。'),
    row('knowledge', '知识与案例', 'local', 'local-case-counts', '只统计调用方提供的候选复核状态，不读取案例正文。'),
    row('portal', '门户', 'rehearsal', 'sample-portal', '只预览合成待办摘要，不访问站点。'),
  ]
  return Object.freeze({ version: 1, rows: Object.freeze(rows) })
}

function invalid() {
  throw new TypeError('连接器参数无效')
}

// Accept only dense arrays of the review states used by modules/cases.mjs.
function caseCounts(states) {
  if (!Array.isArray(states) || states.length > 10000 || Object.getPrototypeOf(states) !== Array.prototype ||
      Reflect.ownKeys(states).length !== states.length + 1) invalid()
  const result = { pending: 0, accepted: 0, returned: 0 }
  for (let i = 0; i < states.length; i++) {
    const state = Object.getOwnPropertyDescriptor(states, i)?.value
    if (typeof state !== 'string' || !Object.hasOwn(result, state)) invalid()
    result[state]++
  }
  return Object.freeze({ total: states.length, ...result })
}

function route(service, origin) {
  return {
    kind: 'exact', path, auth: 'required',
    handler(req, res, peer) {
      function reply(status, data) {
        res.writeHead(status, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          ...(status === 405 ? { Allow: 'GET' } : {}),
        })
        res.end(JSON.stringify(data))
      }
      const headers = req.headers
      if (peer?.principal?.kind !== 'owner' || peer.signal?.aborted ||
          headers.host !== origin.slice('http://'.length) || headers['x-pg-local'] !== '1' ||
          (headers.origin !== undefined && headers.origin !== origin)) {
        return reply(403, { error: 'owner-only' })
      }
      if (req.method !== 'GET') return reply(405, { error: 'method' })
      if (req.url !== path || headers['transfer-encoding'] !== undefined ||
          (headers['content-length'] !== undefined && headers['content-length'] !== '0')) {
        return reply(400, { error: 'invalid-request' })
      }
      reply(200, service.list())
    },
  }
}

/**
 * Provide a query-only service scoped to one activation of the isolated Web profile.
 * @param {object} ctx Cordis plugin context with an active WebServer.
 */
export function apply(ctx) {
  const origin = ctx.webServer.getOrigin()
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin)) throw new Error('连接器仅支持本机工作台')
  ctx.effect(function* () {
    let open = true
    const counts = { turnsStarted: 0, turnsEnded: 0, toolsCalled: 0, toolResults: 0 }
    function check(actual, expected) {
      if (!open) throw new Error('连接器已卸载')
      if (actual !== expected) invalid()
    }
    const service = Object.freeze({
      list() {
        check(arguments.length, 0)
        return catalog(counts.turnsEnded)
      },
      summary() {
        check(arguments.length, 0)
        return Object.freeze({ ...counts })
      },
      summarizeCases(states) {
        check(arguments.length, 1)
        return caseCounts(states)
      },
      preview(id) {
        check(arguments.length, 1)
        if (!examples.has(id)) invalid()
        return Object.freeze({ id, synthetic: true, text: examples.get(id) })
      },
    })

    yield () => { open = false }
    yield ctx.on('session/event', (_session, event) => {
      switch (event.type) {
        case 'turn/start': counts.turnsStarted++; break
        case 'turn/end': counts.turnsEnded++; break
        case 'tool/call': counts.toolsCalled++; break
        case 'tool/result': counts.toolResults++; break
      }
    })
    yield ctx.provide('paymentgoConnectors', service)
    yield ctx.webServer.register(route(service, origin))
  }, 'paymentgo:connectors')
}
