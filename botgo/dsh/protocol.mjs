import { createHash } from 'node:crypto'
import { actions, stepName, stepText } from './steps.mjs'

export const panels = new Set(['agent','overview','todos','portals','studio','cases','ops','hilog','sessions'])
export const commands = new Map([
  ['读取演练','paymentgo_inspect'], ['汇报进度','paymentgo_report'], ['我的待办','paymentgo_report'],
])
export const knownTools = Object.freeze([
  'paymentgo_inspect', 'paymentgo_increment', 'paymentgo_report', 'paymentgo_handoff',
  'paymentgo_portal', 'paymentgo_portal_native_read', stepName,
])
export const problem = code => Object.assign(new Error(code), {code})
export function check(value, code='DSH_INVALID_TASK') {
  if (!value) throw problem(code)
}
export function localOrigin(value) {
  check(typeof value==='string' && /^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(value) &&
    Number(value.split(':').at(-1)) < 65536, 'DSH_INVALID_ORIGIN')
  return value
}
const digest = fields => createHash('sha256').update(JSON.stringify(fields)).digest('hex')

/** IPC receives opaque selectors and four fixed read-only rehearsal commands.
 * Never relay arbitrary user text, form values or caller-provided URLs. */
export function task(input) {
  const { taskId, runId, sessionId, nodeId, action, prompt } = input
  for (const id of [taskId,runId,sessionId,nodeId])
    check(typeof id==='string' && /^[\p{L}\p{N}_:@./-]{1,180}$/u.test(id))
  let tool, issue, text
  if (action != null) {
    check(actions.includes(action))
    tool = stepName
    text = stepText(action)
  } else {
    check(typeof prompt==='string' && prompt.length<=64)
    text = prompt.trim()
    issue = /^查询最近流水线 (PG-[1-9]\d{0,8})$/.exec(text)?.[1]
    tool = issue ? 'paymentgo_portal_native_read' : commands.get(text)
    check(tool,'DSH_UNSUPPORTED_PROMPT')
  }
  const sid = 'bg-' + digest(['botgo.session/1',nodeId,sessionId]).slice(0,40)
  const rpc = 'bg-' + digest(['botgo.turn/1',nodeId,sessionId,taskId,runId,action??'query']).slice(0,40)
  return { sid, rpc, tool, text, issue, action:action??null }
}

function clientText(message) {
  if (message?.role !== 'assistant' || message.source?.kind !== 'model') return ''
  return message.content.filter(b => b.type === 'text').map(b => b.text).join('').trim()
}

/** Derive the receipt from one real persisted DSH turn. No text-only fallback. */
export function verifyTurn(events, spec) {
  const fail = condition => check(condition,'DSH_RECEIPT_INCOMPLETE')
  const starts=events.filter(e=>e.type==='turn/start')
  const ends=events.filter(e=>e.type==='turn/end')
  const users=events.filter(e=>e.type==='user/message' && e.data.source?.kind==='user')
  const calls=events.filter(e=>e.type==='tool/call')
  const results=events.filter(e=>e.type==='tool/result')
  const responses=events.filter(e=>e.type==='assistant/message' && clientText(e.data.message))
  fail([starts,ends,users,calls,results,responses].every(items=>items.length===1))
  const [start,user,call,result,reply,end]=[starts[0],users[0],calls[0],results[0],responses[0],ends[0]]
  const order=[start,user,call,result,reply,end].map(e=>e.seq)
  fail(order.every((v,i)=>Number.isSafeInteger(v) && (!i||v>order[i-1])))
  fail(end.data.reason?.kind==='completed' && !reply.data.interrupted && !events.some(e=>e.type==='agent/error'))
  fail(user.data.source.rpcId===spec.rpc && user.data.id &&
    user.data.content.length===1 && user.data.content[0].text===spec.text)
  fail(start.data.turn===end.data.turn && [call,result,reply].every(e=>e.data.turn===start.data.turn))
  const callId=(spec.action?'bg-':'pg-')+user.data.id
  fail(call.data.name===spec.tool && call.data.callId===callId &&
    result.data.message?.toolCallId===callId && result.data.message.isError===false)
  const text=clientText(reply.data.message)
  if(spec.action)fail(text===stepText(spec.action)+'已完成。')
  else if(spec.issue)fail(text.includes(spec.issue) && text.includes('DEMO-'))
  else if(spec.tool==='paymentgo_inspect')fail(text.includes('已读取本会话内存计数'))
  else fail(!text.includes('无法核实') && !text.includes('未能读取'))
  return { status:'completed', reply:text, tool:spec.tool, dshSessionId:spec.sid,
    receipt:{turn:start.data.turn,startSeq:start.seq,userSeq:user.seq,callSeq:call.seq,resultSeq:result.seq,
      answerSeq:reply.seq,endSeq:end.seq,id:'BG-R-'+digest([spec.sid,spec.rpc,user.data.id,callId,reply.data.message.id,order])} }
}
