/** Public, local-only message contract. Authentication belongs to the calling
 * node; an ID in a message never grants a different node's privileges. */
import { checkId, correlation, finished, kinds } from './store.mjs'

export const peerProtocol = 'botgo.peer/1'
export const failure = error => ({ ok: false, protocol: peerProtocol, error })
const identifiers = ['taskId', 'runId', 'sessionId', 'nodeId']
const properties = {
  submit: ['kind'], status: [], events: ['after'], cancel: [], ack: ['receiptId'],
}
const same = (item, key) => item && identifiers.every(field => item[field] === key[field])

export function peerName(name) {
  if (checkId(name).toLowerCase() === 'web') throw Error('RESERVED_NODE')
  return name
}

function matchesShape(msg, nodeId) {
  if (!msg || typeof msg !== 'object' || Object.getPrototypeOf(msg) !== Object.prototype) return false
  if (typeof msg.op !== 'string' || !Object.hasOwn(properties, msg.op)) return false
  const fields = ['protocol', 'op', ...identifiers, ...properties[msg.op]]
  if (Object.keys(msg).some(k => !fields.includes(k))) return false
  if (Object.hasOwn(msg, 'protocol') && msg.protocol !== peerProtocol) return false
  if (Object.hasOwn(msg, 'nodeId') && msg.nodeId !== nodeId) return false
  for (const field of ['taskId', 'runId', 'sessionId']) checkId(msg[field])
  if (msg.op === 'submit') return typeof msg.kind === 'string' && Object.hasOwn(kinds, msg.kind)
  if (msg.op === 'ack') checkId(msg.receiptId)
  if (msg.op === 'events' && Object.hasOwn(msg,'after'))
    return Number.isSafeInteger(msg.after) && msg.after >= 0
  return true
}

function projectResult(t) {
  if (t.status !== 'completed' || !t.result) return null
  const { tool, reply, pageId, verified, changed, submissions } = t.result
  if (t.kind === 'browser') {
    if (pageId !== t.pageId || !pageId || verified !== true || submissions !== 1) return null
    return { pageId: checkId(pageId), verified, changed: changed === true, submissions }
  }
  if (typeof reply !== 'string') return null
  // Only a fixed DSH aggregate or a counter can leave this machine. In
  // particular, never return task titles, comments or the edited draft.
  if (t.kind === 'inspect' && tool === 'paymentgo_inspect') {
    const match = /^本地演练 · 已读取本会话内存计数。当前计数为 \*\*\d+\*\*。没有发起真实支付。$/.exec(reply)
    if (match) return {tool, reply: match[0]}
  }
  if (t.kind === 'report' && tool === 'paymentgo_report') {
    const match = /^本地工作台共 \*\*\d+\*\* 项需求，已完成 \d+ 项，执行中 \d+ 项，待我处理 \d+ 项，等待协作 \d+ 项。|^本地工作台暂无已保存的需求。/.exec(reply)
    if (match) return {tool, reply: match[0]}
  }
  return null
}

function projectTask(t) {
  const { kind, status, seq, acknowledged, receipt } = t
  if (!Number.isSafeInteger(seq) || seq < 1 || !Object.hasOwn(kinds,kind)) throw Error('INCONSISTENT')
  if (Boolean(receipt) !== finished(status) || (receipt && (!same(receipt,t) ||
      receipt.kind !== kind || receipt.status !== status || !Number.isSafeInteger(receipt.seq) ||
      receipt.seq < 1 || receipt.seq > seq))) throw Error('INCONSISTENT')
  return {
    ...correlation(t), source: 'peernode', kind, status, seq, acknowledged: acknowledged === true,
    receipt: receipt ? { ...correlation(t), kind, status, seq: receipt.seq, at: receipt.at,
      receiptId: checkId(receipt.receiptId) } : null,
    result: projectResult(t),
  }
}

// Only fixed lifecycle descriptions and technical event names are public.
const eventLabels = {
  queued: '已接收任务', running: '执行中', waiting_human: '等待人工接管', human: '人工控制中',
  completed: '执行结束', cancelled: '已取消', interrupted: '执行中断', failed: '执行失败',
  acknowledged: '已确认回执',
}
function pageEvents(rows, task, after) {
  if (!Array.isArray(rows) || (task.seq !== after && !rows.length)) return failure('EVENT_GAP')
  const events = []
  for (const row of rows.slice(0, 64)) {
    if (!same(row,task) || row.seq !== after + events.length + 1 || row.seq > task.seq ||
        !Number.isSafeInteger(row.at)) return failure('EVENT_GAP')
    const { type, seq, at, status } = row
    if (typeof type !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,79}$/.test(type)) return failure('EVENT_GAP')
    const detail = Object.hasOwn(eventLabels,type) ? eventLabels[type] : '进度更新'
    events.push({ ...correlation(task), type, seq, at, status, detail })
  }
  const nextAfter = events.at(-1)?.seq ?? after
  return { events, nextAfter, hasMore: nextAfter < task.seq }
}

export function createPeerAdapter(hub, { nodeId }) {
  peerName(nodeId)
  return {
    async request(msg) {
      try {
        if (!matchesShape(msg, nodeId)) return failure('INVALID_MESSAGE')
      } catch { return failure('INVALID_MESSAGE') }
      const key = { ...correlation(msg), nodeId }
      const owns = task => task?.source === 'peernode' && same(task,key)
      const ok = (task, extra = {}) => owns(task)
        ? { ok: true, protocol: peerProtocol, task: projectTask(task), ...extra }
        : failure('NO_MATCH')
      try {
        const t = hub.get(key.taskId)
        if (msg.op === 'submit') {
          // The hub enforces task, run and session uniqueness in one persistent
          // store. This pre-check also prevents scheduling work on redelivery.
          if (t) {
            if (!owns(t)) return failure('NO_MATCH')
            if (msg.kind !== t.kind) return failure('TASK_CONFLICT')
            return ok(t, {duplicate:true})
          }
          const { task, duplicate } = hub.create({ ...key, source:'peernode', kind:msg.kind })
          return ok(task,{duplicate})
        }
        if (!owns(t)) return failure('NO_MATCH')
        if (msg.op === 'status') return ok(t)
        if (msg.op === 'events') {
          const after = msg.after ?? 0
          if (after > t.seq) return failure('CURSOR_AHEAD')
          const page = pageEvents(hub.events(key.taskId,after),t,after)
          return page.ok === false ? page : ok(t,page)
        }
        if (msg.op === 'cancel') {
          if (t.status === 'cancelled') return ok(t,{duplicate:true})
          if (finished(t.status)) return failure('ALREADY_FINISHED')
          await hub.cancel(key.taskId,key.runId)
          return ok(hub.get(key.taskId),{duplicate:false})
        }
        if (!finished(t.status) || !same(t.receipt,key) || t.receipt.status !== t.status ||
            t.receipt.kind !== t.kind || t.receipt.receiptId !== msg.receiptId)
          return failure('RECEIPT_MISMATCH')
        if (t.acknowledged) return ok(t,{duplicate:true})
        await hub.ack(key.taskId,key.runId,msg.receiptId)
        const resolved = hub.get(key.taskId)
        if (!owns(resolved) || !resolved.acknowledged || resolved.receipt?.receiptId !== msg.receiptId)
          return failure('ACK_UNCONFIRMED')
        return ok(resolved,{duplicate:false})
      } catch (e) {
        if (e?.safe && e.status === 429) return failure('CAPACITY')
        if (e?.safe && e.status === 403) return failure('NO_MATCH')
        if (e?.safe && e.status === 409) return failure('TASK_CONFLICT')
        return failure('HOST_ERROR')
      }
    },
  }
}
