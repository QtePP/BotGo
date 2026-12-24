/** Session-bound reads of the local synthetic pipeline. The host owns tab selection and consent. */
import { createReader } from './report.mjs'
import { latestPipeline } from './pipeline.mjs'

export const NATIVE = 'paymentgo_portal_native_read'
const bridgeKey = Symbol.for('paymentgo.portal.read')
const project = 'demo-project'
const command = /^(读取原生门户|查询最近流水线) (PG-[1-9][0-9]{0,8})$/
const token = /^[a-f0-9]{32}$/
const states = { success: '成功', failed: '失败', running: '运行中' }
const reasons = {
  NO_TAB: '未打开对应的原生门户。请先打开本需求的流水线页。',
  NOT_READY: '原生门户尚未就绪。请等页面加载完成后重试。',
  AMBIGUOUS: '存在多个匹配页面。请只保留一个对应的流水线页。',
  SCOPE_MISMATCH: '需求绑定或读取权限无效。请在对应需求的主会话中核对授权。',
  EDITING: '页面正在编辑。请先完成或取消编辑，再读取。',
  HUMAN_CONTROL: '页面已由人工接管。请先结束接管，再读取。',
  NAV_CHANGED: '页面已切换。请重新打开对应的流水线页。',
  CLOSED: '原生门户已关闭。请重新打开对应的流水线页。',
  UNAVAILABLE: '原生门户连接不可用。请检查本机连接后重试。',
  TIMEOUT: '读取原生门户超时。请确认页面已就绪后重试。',
  WORKSPACE_CHANGED: '工作台在读取期间已更新。请核对需求绑定后重试。',
  NO_PIPELINE: '未找到可核实的本地合成流水线。请核对需求与仓库权限。',
  UNVERIFIED: '无法核实原生门户回执。请检查工具记录后重试。',
}
const required = { type: 'string', required: true }
const fields = {
  issueId: required, project: { ...required, const: project }, pipelineId: required,
  status: { ...required, enum: Object.keys(states) }, requestId: required,
}

/** A page result always identifies its instance. A local API result carries only fixture evidence. */
export const nativeSchema = {
  oneOf: [
    { type: 'object', additionalProperties: false, properties: {
      ...fields, source: { ...required, enum: ['active', 'retained'] }, instanceId: required, marker: required,
    } },
    { type: 'object', additionalProperties: false, properties: {
      ...fields, source: { ...required, const: 'fixture-api' }, repository: required,
      startedAt: required, failureReason: required, evidenceId: required,
    } },
  ],
}

// Count every matching issue or session before testing the pair. Personal and receiving sessions
// never confer access, even if an old or withdrawn card still carries the same session id.
const ownership = `
  WITH params(sid, issue) AS (VALUES (?, ?))
  SELECT rev FROM workspace AS board, params
  WHERE board.id = 1 AND typeof(rev) = 'integer' AND rev BETWEEN 0 AND 9007199254740991
    AND length(CAST(board.body AS BLOB)) <= 3145728 AND json_valid(board.body)
    AND json_type(board.body,'$.schema') = 'integer' AND json_extract(board.body,'$.schema') = 1
    AND json_type(board.body,'$.items') = 'array'
    AND json_extract(board.body,'$.personal') IS NOT sid
    AND coalesce(json_type(board.body,'$.studio.cards'),'array') = 'array'
    AND NOT EXISTS (SELECT 1 FROM json_each(board.body,'$.studio.cards') AS card
      WHERE card.type <> 'object' OR json_extract(card.value,'$.receiverSessionId') = sid)
    AND (SELECT count(*) FROM json_each(board.body,'$.items') AS item
      WHERE item.type <> 'object' OR json_extract(item.value,'$.id') = issue
        OR json_extract(item.value,'$.sessionId') = sid) = 1
    AND EXISTS (SELECT 1 FROM json_each(board.body,'$.items') AS item
      WHERE item.type = 'object' AND json_extract(item.value,'$.id') = issue
        AND json_extract(item.value,'$.sessionId') = sid)`

function refuse(code) {
  const known = typeof code === 'string' && Object.hasOwn(reasons, code) ? code : 'UNVERIFIED'
  return { ok: false, code: 'PAYMENTGO_NATIVE_' + known, message: reasons[known] }
}

function exact(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function pageResult(page, issueId, requestId) {
  if (!exact(page, ['ok', 'issueId', 'project', 'source', 'instanceId', 'marker', 'pipelineId', 'status'])
    || page.ok !== true || page.issueId !== issueId || page.project !== project) return
  const { source, instanceId, marker, pipelineId, status } = page
  if (!['active', 'retained'].includes(source) || typeof instanceId !== 'string' || !token.test(instanceId)
    || typeof marker !== 'string' || !token.test(marker) || typeof pipelineId !== 'string'
    || !/^DEMO-[1-9][0-9]{0,8}$/.test(pipelineId) || typeof status !== 'string' || !Object.hasOwn(states, status)) return
  return { issueId, project, source, pipelineId, status, requestId, instanceId, marker }
}

function requestFor(message) {
  if (message?.role !== 'user' || message.source?.kind !== 'user'
    || (message.source.principal !== undefined && message.source.principal?.kind !== 'owner')
    || typeof message.id !== 'string' || !/^[a-zA-Z0-9_-]{1,157}$/.test(message.id)
    || message.content.length !== 1 || message.content[0].type !== 'text' || typeof message.content[0].text !== 'string') return
  const match = command.exec(message.content[0].text)
  if (!match) return
  const args = { issueId: match[2], mode: match[1] === '读取原生门户' ? 'native' : 'latest' }
  return { tool: NATIVE, id: 'pg-' + message.id, arguments: JSON.stringify(args) }
}

function issued(request, assistant) {
  const call = assistant?.content[0]
  return assistant?.role === 'assistant' && assistant.source?.kind === 'model'
    && assistant.content.length === 1 && call?.type === 'tool-call' && call.name === NATIVE
    && call.id === request.id && call.arguments === request.arguments
}

function directCall(session, requestId, args) {
  if (typeof session?.deriveMessages !== 'function') return
  const messages = session.deriveMessages()
  const index = messages.findLastIndex(message => message.role === 'user' && message.source?.kind === 'user')
  const request = requestFor(messages[index])
  if (!request || request.id !== requestId || !exact(args, ['issueId', 'mode'])
    || request.arguments !== JSON.stringify({ issueId: args.issueId, mode: args.mode })) return
  const calls = messages.slice(index + 1).filter(message => message.role === 'assistant' || message.role === 'tool')
  if (calls.length === 1 && issued(request, calls[0])) return calls[0]
}

/** Bind the bridge once. Only a matching result from this plugin lifetime can be quoted in chat. */
export function createNativeReader() {
  const bridge = globalThis[bridgeKey]
  if (typeof bridge !== 'function') return
  const readOwner = createReader((db, sid, issue) => db.prepare(ownership).get(sid, issue)?.rev)
  if (!readOwner) return
  const pending = new Map()
  const started = new WeakSet()

  async function read(args, exec, sessionId) {
    const { signal, callId: requestId } = exec
    const session = exec.agent?.session
    signal.throwIfAborted()
    if (exec.parent !== undefined || exec.name !== NATIVE || exec.host !== undefined
      || (exec.rootCallId !== undefined && exec.rootCallId !== requestId)
      || typeof sessionId !== 'string' || !sessionId || sessionId.trim() !== sessionId
      || sessionId.length > 180 || /[\x00-\x1f\x7f]/.test(sessionId)) {
      return refuse('SCOPE_MISMATCH')
    }
    const call = directCall(session, requestId, args)
    if (!call || started.has(call)) return refuse('SCOPE_MISMATCH')
    started.add(call)
    const { issueId, mode } = args
    const before = readOwner(sessionId, issueId)
    if (before === undefined) return refuse('SCOPE_MISMATCH')
    if (globalThis[bridgeKey] !== bridge) return refuse('UNAVAILABLE')
    // A draft created by a specific tab must never follow a reopened replacement.
    // The identifier narrows the existing session privilege and grants none of its own.
    const rpc = session.deriveMessages().findLast(m => m.role === 'user' && m.source?.kind === 'user')?.source.rpcId
    const pin = typeof rpc === 'string' && /^pgview-([a-f0-9]{32})-[a-f0-9]{16}$/.exec(rpc)
    if (typeof rpc === 'string' && rpc.startsWith('pgview-') && (!pin || mode !== 'native')) return refuse('SCOPE_MISMATCH')
    const page = await bridge({ issueId, sessionId, requestId, signal, ...(pin && { expectedInstance:pin[1] }) })
    signal.throwIfAborted()
    if (globalThis[bridgeKey] !== bridge) return refuse('UNAVAILABLE')
    if (session.id !== sessionId || directCall(session, requestId, args) !== call
      || readOwner(sessionId, issueId) !== before) return refuse('WORKSPACE_CHANGED')
    let value
    if (exact(page, ['ok', 'code']) && page.ok === false) {
      if (mode !== 'latest' || page.code !== 'NO_TAB') return refuse(page.code)
      const result = latestPipeline({ issueId, project })
      if (!result) return refuse('NO_PIPELINE')
      if (readOwner(sessionId, issueId) !== before) return refuse('WORKSPACE_CHANGED')
      value = { ...result, source: 'fixture-api', requestId }
    } else {
      value = pageResult(page, issueId, requestId)
      if (!value || (pin && value.instanceId !== pin[1])) return refuse('UNVERIFIED')
    }
    return { ok: true, value }
  }

  return {
    async execute(args, exec) {
      const sessionId = exec.agent?.session?.id
      let result
      try {
        result = await read(args, exec, sessionId)
      } catch (error) {
        // A bridge exception or SQLite diagnostic may contain local addresses or page text.
        exec.signal.throwIfAborted()
        result = refuse('UNAVAILABLE')
      }
      if (sessionId && exec.callId) {
        pending.set(sessionId, {
          requestId: exec.callId, mode: args?.mode, issueId: args?.issueId, isError: !result.ok,
          text: result.ok ? JSON.stringify(result.value) : 'Error: ' + result.message,
          reply: result.ok ? describe(result.value) : result.message,
        })
      }
      return result
    },
    clear(sessionId) {
      pending.delete(sessionId)
    },
    take(sessionId, request, result) {
      const match = pending.get(sessionId)
      if (!match || match.requestId !== request.id || match.isError !== result.isError) return
      pending.delete(sessionId)
      const { issueId, mode } = match
      if (request.arguments === JSON.stringify({ issueId, mode }) && match.text === result.content[0].text) return match.reply
    },
  }
}

function describe(value) {
  const { issueId, pipelineId, status, source } = value
  const line = issueId + ' 的合成流水线 ' + pipelineId + '，状态为' + states[status] + '。'
  if (source !== 'fixture-api') return '已读取原生门户' + (source === 'active' ? '当前页' : '保留页') + '。' + line
  return '没有对应的原生页，已查询本地合成 API。' + line
    + '\n仓库 ' + value.repository + '，启动时间 ' + value.startedAt + '，证据 ' + value.evidenceId + '。'
    + (value.failureReason ? '失败原因是' + value.failureReason + '。' : '')
}

/** Match one literal instruction or its sole ordered DSH call and result. Ignore injected context. */
export function planNativeReply({ messages, tools, sessionId }, position, reader) {
  const user = messages[position]
  const request = requestFor(user)
  if (user.source.principal !== undefined && user.source.principal?.kind !== 'owner') {
    return { text: '仅本地工作台所有者可查询。' }
  }
  if (!request) return { text: '请单独发送「读取原生门户 PG-251」或「查询最近流水线 PG-251」，并填写对应需求号。' }
  const records = messages.slice(position + 1).filter(message => message.role === 'assistant' || message.role === 'tool')
  if (!records.length) return tools?.some(tool => tool.name === NATIVE) ? request : { text: reasons.UNAVAILABLE }
  const [assistant, result] = records
  if (records.length !== 2 || !issued(request, assistant) || result.role !== 'tool'
    || result.source?.kind !== 'tool' || result.source.callId !== request.id || result.toolCallId !== request.id
    || result.content.length !== 1 || result.content[0].type !== 'text') return { text: reasons.UNVERIFIED }
  return { text: reader?.take(sessionId, request, result) ?? reasons.UNVERIFIED }
}
