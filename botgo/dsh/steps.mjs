/** Scoped browser intent. The host owns the only page handle. No frame, URL,
 * form value or arbitrary tool arguments are visible in this process. */
export const actions = Object.freeze(['draft', 'read', 'submit'])
const label = Object.freeze({ draft: '填写草稿', read: '重新核对当前页面', submit: '提交本次演练' })
export const stepName = 'botgo_browser_step'
const denied = '浏览器步骤未获本轮授权或控制权已转移。'
export const stepText = action => 'BotGo 合成网页 · ' + label[action]

export function createSteps(invoke) {
  const active = new Map()
  function valid(step, exec) {
    return step && !step.claimed && step.agent === exec.agent && exec.name === stepName &&
      !step.signal.aborted && exec.parent === undefined &&
      exec.callId === 'bg-' + step.message.id && !exec.signal?.aborted
  }
  function find(exec) {
    const id = typeof exec?.callId === 'string' && exec.callId.startsWith('bg-') && exec.callId.slice(3)
    return id && active.get(id)
  }
  function plan(user, tail, tools) {
    const step = active.get(user.id)
    if (!step) return
    const name = stepName, id = 'bg-' + user.id
    const { action, signal, message } = step
    const fail = { text: denied }
    if (user.source?.rpcId !== message.source.rpcId || signal.aborted ||
        user.content?.length !== 1 || user.content[0]?.text !== stepText(action) ||
        !tools?.some(t => t.name === name)) return fail
    const issued = tail.filter(m => ['assistant','tool'].includes(m.role))
    const args = JSON.stringify({ action })
    if (!issued.length && !step.claimed) return { tool: name, id, arguments: args }
    if (issued.length !== 2 || !step.completed) return fail
    const [assistant, receipt] = issued, call = assistant.content?.[0]
    if (assistant.role !== 'assistant' || assistant.source?.kind !== 'model' ||
        assistant.content.length !== 1 || call?.type !== 'tool-call' || call.name !== name ||
        call.id !== id || call.arguments !== args || receipt.role !== 'tool' ||
        receipt.toolCallId !== id || receipt.isError !== false) return fail
    return { text: stepText(action) + '已完成。' }
  }
  async function execute(args, exec) {
    const step = find(exec)
    if (!valid(step, exec) || !args || Object.keys(args).length !== 1 || args.action !== step.action)
      throw new Error(denied)
    // Claim synchronously, before any IPC. Failure, timeout or cancellation
    // must never dispatch another click on behalf of this call.
    step.claimed = true
    const signal = AbortSignal.any([step.signal, exec.signal])
    signal.throwIfAborted()
    const reply = await invoke(step.request, step.action, signal)
    signal.throwIfAborted()
    if (!reply?.ok || active.get(step.message.id) !== step) throw new Error(denied)
    step.completed = true
    return { ok: true, action: step.action }
  }
  return Object.freeze({
    name: stepName,
    plan,
    guard(exec) { if (!valid(find(exec), exec)) return denied },
    reserve({ request, action, agent, message, signal }) {
      if (!actions.includes(action) || !request || !message?.id || !agent ||
          message.source?.kind !== 'user' || !message.source.rpcId || !signal ||
          signal.aborted || active.has(message.id)) throw new Error(denied)
      const step = { request, action, agent, message, signal, claimed: false, completed: false }
      active.set(message.id, step)
      return {
        done: () => step.completed && !signal.aborted,
        release: () => { if (active.get(message.id) === step) active.delete(message.id) },
      }
    },
    definition() {
      return {
        name: stepName, host: 'independent',
        description: '仅执行当前已授权的 BotGo 本地合成页面步骤。无法选择网址或读取输入值。',
        parameters: { action: { type: 'string', enum: [...actions], required: true } },
        output: {
          schema: { type: 'object', additionalProperties: false, properties: {
            ok: { type: 'boolean', const: true, required: true },
            action: { type: 'string', enum: [...actions], required: true },
          } },
          render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
          presentationMeta: (_args, value) => value,
        },
        execute,
      }
    },
  })
}
