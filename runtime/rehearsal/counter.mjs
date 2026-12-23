/** Per-plugin, per-session state. Only an audited one-time DSH verdict can issue a write grant. */
import { READ, WRITE, approvalFailures } from './engine.mjs'

function deny(outcome) {
  const [code, reason] = Object.hasOwn(approvalFailures, outcome) ? approvalFailures[outcome] : approvalFailures.unavailable
  return { kind: 'deny', reason, info: { name: 'ApprovalError', code } }
}

function sessionOf(exec) {
  return exec.agent?.session?.id
}

/** Mount once per plugin lifetime. DSH executes each request against an immutable call identity. */
export function createCounter(requestApproval) {
  const sessions = new Map()
  const grants = new WeakSet()

  function guard(exec) {
    if (exec.name !== READ && exec.name !== WRITE) return '本地演练不能执行其他工具。'
    if (!sessionOf(exec) || !exec.callId || exec.parent !== undefined) return '演练只允许会话直接调用。'
    if (exec.name === WRITE && !grants.has(exec)) return '本次写入未获授权。'
  }

  async function before(exec, next) {
    const prior = await next()
    if (exec.name !== WRITE || prior.kind !== 'allow') return prior
    if (!sessionOf(exec) || !exec.callId || exec.parent !== undefined || typeof requestApproval !== 'function') {
      return deny('unavailable')
    }
    if (exec.signal.aborted) return { kind: 'cancel' }
    const outcome = await requestApproval({
      agent: exec.agent,
      toolName: WRITE,
      callId: exec.callId,
      signal: exec.signal,
      reason: '允许为当前会话的演练计数加 1 吗？只改进程内存，重启后清零，不会发起支付。',
    })
    if (exec.signal.aborted) return { kind: 'cancel' }
    if (outcome !== 'allowed-once') return deny(outcome)
    grants.add(exec)
    return prior
  }

  function run(exec) {
    exec.signal.throwIfAborted()
    const refusal = guard(exec)
    if (refusal) throw new Error(refusal)
    const session = sessionOf(exec)
    const completed = sessions.get(session) ?? new Set()
    if (exec.name === WRITE) {
      grants.delete(exec)
      if (completed.has(exec.callId)) throw new Error('重复写入演练调用，计数未改变。')
      completed.add(exec.callId)
      sessions.set(session, completed)
    }
    return { synthetic: true, operation: exec.name, count: completed.size }
  }

  return { before, guard, run }
}
