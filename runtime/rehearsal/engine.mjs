/** Local dialogue protocol. Progress summaries use the current turn’s matching tool receipt. */
import { setTimeout as sleep } from 'node:timers/promises'
import { REPORT, formatReport } from './report.mjs'
import { briefingFocus, extraQueries } from './briefing.mjs'
import { HANDOFF, handoffCommand, formatHandoff, handoffRefusal } from './handoff.mjs'
import { PORTAL, portalCommand, formatPortal, portalRefusal } from './portal.mjs'
import { planNativeReply } from './native.mjs'

export const PROVIDER = 'paymentgo-local'
export const MODEL = 'paymentgo-rehearsal'
export const READ = 'paymentgo_inspect'
export const WRITE = 'paymentgo_increment'

export const approvalFailures = {
  rejected: ['APPROVAL_REJECTED', '写入演练被拒绝，未增加计数。'],
  cancelled: ['APPROVAL_CANCELLED', '写入演练已取消，未增加计数。'],
  unavailable: ['APPROVAL_UNAVAILABLE', '审批不可用，未增加计数。'],
}

const commands = new Map([
  ['读取演练', READ],
  ['写入演练', WRITE],
])

function plainText(message) {
  return message.content.filter(block => block.type === 'text').map(block => block.text).join('').trim()
}

// Display untrusted input as a short inline literal, never as active Markdown.
function quoted(message) {
  const raw = plainText(message).replace(/[\r\n\t]+/g, ' ').replaceAll('`', '｀')
  const excerpt = Array.from(raw.slice(0, 240)).slice(0, 100).join('')
  return '`' + (excerpt || '（无文字）') + (raw.length > excerpt.length ? '…' : '') + '`'
}

function wantsReport(input) {
  if (/不要|不用|无需|取消|不查/.test(input)) return false
  return /汇报进度|我的待办|待我处理|需要我(?:处理|决定)|有哪些阻塞|当前阻塞|有什么阻塞/.test(input)
    || /(?:需求|项目|交付|工作台|当前|目前|今天|现在|帮我|汇报|查看|总结|看看|查询).{0,30}(?:进度|进展|状态|阻塞|阻碍|卡点|卡住|待办|等待协作)/.test(input)
    || /^(?:进度|进展|阻塞|卡点|待办|需求情况)(?:怎么样|如何|有哪些|是什么|汇总|报告)?[？?。]?$/.test(input)
}

const invalidReceipt = '工具回执无法核实，请查看上方的工具记录。'

function renderResult(tool, message, input) {
  if (message.isError !== false) {
    if (tool === HANDOFF) return handoffRefusal
    if (tool === PORTAL) return portalRefusal
    if (message.isError !== true) return invalidReceipt
    if (tool === REPORT) return '未能读取本地工作台进度，请确认工作台已打开并保存了数据。'
    if (tool === WRITE) {
      const failure = plainText(message)
      const detail = Object.values(approvalFailures).find(([, reason]) => failure === 'Error: ' + reason)
      return (detail?.[1] ?? '本地演练未获得写入成功回执。') + '可发送「读取演练」核对当前计数。'
    }
    return '本地演练读取失败，请查看上方的工具记录。'
  }
  let value
  try {
    value = JSON.parse(plainText(message))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
  }
  if (tool === HANDOFF) return formatHandoff(value, input)
  if (tool === PORTAL) return formatPortal(value, input)
  if (tool === REPORT) return formatReport(value, input)
  if (value?.synthetic !== true || value.operation !== tool || !Number.isSafeInteger(value.count)
    || value.count < (tool === WRITE ? 1 : 0)) return invalidReceipt
  const label = tool === WRITE ? '已获单次批准，内存计数已增加 1' : '已读取本会话内存计数'
  return '本地演练 · ' + label + '。当前计数为 **' + value.count + '**。没有发起真实支付。'
}

/** Select one response from durable user input, ignoring all context injected by plugins. */
export function planReply(options, native) {
  const { messages, tools, purpose } = options
  if (purpose !== undefined) return { text: 'BotGo 本地演练' }
  const isHuman = message => message.role === 'user' && message.source?.kind === 'user'
  const position = messages.findLastIndex(isHuman)
  if (position < 0) return { text: '本地演练等待用户输入。' }
  const current = messages[position]
  // Only the isolated BotGo host can reserve a step for this exact user-message id.
  // Plain text, including a copied command in a Web chat, never grants control.
  const step = globalThis[Symbol.for('botgo.web.host')]?.steps?.plan(current, messages.slice(position + 1), tools)
  if (step) return step
  const input = plainText(current)
  if (/读取原生门户|查询最近流水线/.test(input)) return planNativeReply(options, position, native)
  const portal = portalCommand.exec(input)
  if (!portal && input.startsWith('核对门户')) return { text: '请指定一个需求编号，例如「核对门户 PG-251」。' }
  const handoff = handoffCommand.exec(input)
  if (!handoff && input.startsWith('核对交接')) return { text: '请发送「核对交接」或指定一个需求编号，例如「核对交接 PG-251」。' }
  const focus = briefingFocus(input)
  const scopedTool = portal ? PORTAL : handoff ? HANDOFF : undefined
  const tool = scopedTool ?? commands.get(input) ?? (focus || wantsReport(input) ? REPORT : undefined)
  if ((tool === REPORT || scopedTool) && current.source.principal !== undefined && current.source.principal?.kind !== 'owner') {
    return { text: '仅本地工作台所有者可查询。' }
  }
  if (tool) {
    const extra = tool === REPORT && extraQueries.includes(focus)
    const issueId = portal?.[1] ?? handoff?.[1]
    const args = issueId ? JSON.stringify({ issueId }) : extra ? JSON.stringify({ focus }) : '{}'
    const tail = messages.slice(position + 1)
    const issued = tail.findIndex(message => message.role === 'assistant')
    const calls = tail[issued]?.content.filter(block => block.type === 'tool-call') ?? []
    const call = calls[0]
    if (call) {
      const receipts = tail.filter(message => message.role === 'tool' && message.toolCallId === call.id)
      if (typeof current.id !== 'string' || !current.id || calls.length !== 1 || call.name !== tool
        || call.id !== 'pg-' + current.id || call.arguments !== args || receipts.length > 1
        || (receipts.length && tail.indexOf(receipts[0]) <= issued)) {
        return { text: portal ? portalRefusal : handoff ? handoffRefusal : invalidReceipt }
      }
      return { text: receipts.length ? renderResult(tool, receipts[0], input) : '未收到对应的工具回执，演练已停止。' }
    }
    if (tail.some(message => message.role === 'assistant' || message.role === 'tool')) {
      return { text: '本轮已有执行记录，未重复调用工具。' }
    }
    if (!current.id || !tools?.some(schema => schema.name === tool)) {
      if (tool === REPORT) return { text: '当前会话未连接本地工作台，无法查询进度。' }
      if (tool === HANDOFF) return { text: '当前会话未连接本地工作台，无法核对交接。' }
      if (tool === PORTAL) return { text: '当前会话未连接本地工作台，无法核对门户。' }
      return { text: '该演练工具在当前会话不可用。' }
    }
    return { tool, id: 'pg-' + current.id, ...(scopedTool || extra ? { arguments: args } : {}) }
  }
  if (/^上一条是什么[？?]?$/.test(input)) {
    const previous = messages.slice(0, position).findLast(isHuman)
    return { text: previous ? '你上一条发的是 ' + quoted(previous) + '。' : '这是本会话的第一条用户消息。' }
  }
  if (input === '长回复') {
    return { text: '正在演示流式回复。可随时停止。\n\n' + Array.from({ length: 12 }, (_, i) =>
      (i + 1) + '. 第 ' + (i + 1) + ' 段本地合成文字，仅用于验证持续输出和停止操作。').join('\n') }
  }
  const count = messages.reduce((total, message) => total + Number(isHuman(message)), 0)
  const help = tools?.some(schema => schema.name === REPORT) ? '发送「汇报进度」可查看工作台待办。' : ''
  return { text: '本地演练 · 第 ' + count + ' 条用户消息\n\n已收到 ' + quoted(current)
    + '。\n\n' + help + '可发送「上一条是什么」核对上下文，或发送「读取演练」「写入演练」试用合成工具。' }
}

/** Produce DSH content deltas. A stopped stream cannot emit a subsequent successful finish. */
export async function* streamReply(options, native) {
  const { signal } = options
  signal?.throwIfAborted()
  const reply = planReply(options, native)
  if (reply.tool) {
    const { tool: name, id, arguments: args = '{}' } = reply
    yield { type: 'block-start', index: 0, blockType: 'tool-call' }
    signal?.throwIfAborted()
    yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: args }
    signal?.throwIfAborted()
    yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: args } }
    signal?.throwIfAborted()
    yield { type: 'finish', reason: { kind: 'tool-calls' } }
    return
  }
  const chars = Array.from(reply.text)
  yield { type: 'block-start', index: 0, blockType: 'text' }
  for (let i = 0; i < chars.length; i += 4) {
    if (i) await sleep(60, undefined, { signal })
    signal?.throwIfAborted()
    yield { type: 'text-delta', index: 0, text: chars.slice(i, i + 4).join('') }
  }
  signal?.throwIfAborted()
  yield { type: 'block-end', index: 0, block: { type: 'text', text: reply.text } }
  signal?.throwIfAborted()
  yield { type: 'finish', reason: { kind: 'stop' } }
}
