/** Public, local-only message contract. Authentication belongs to the calling
 * node; an ID in a message never grants a different node's privileges. */
import { checkId, correlation, finished, kinds } from './store.mjs'

export const peerProtocol = 'botgo.peer/1'
export const peerProtocolV2 = 'botgo.peer/2'
export const isSupportedProtocol = p => p === peerProtocol || p === peerProtocolV2
export const failure = (error, protocol = peerProtocol) => ({ ok: false, protocol, error })

const identifiers = ['taskId', 'runId', 'sessionId', 'nodeId']
const properties = {
  submit: ['kind'], status: [], events: ['after'], cancel: [], ack: ['receiptId'],
}
const v2Properties = {
  node_card: ['botId'],
  plaza_snapshot: ['limit'],
  plaza_events: ['after', 'limit'],
  route_refer: ['domain', 'fromBot', 'maxHops', 'visited'],
  share_memory: ['domain', 'botId', 'limit'],
}
const same = (item, key) => item && identifiers.every(field => item[field] === key[field])
const isPlainObject = v => Boolean(v) && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
const isDomainToken = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$/.test(v)
const isLocalOrigin = v => typeof v === 'string' && /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(v)

export function peerName(name) {
  if (checkId(name).toLowerCase() === 'web') throw Error('RESERVED_NODE')
  return name
}

function isV2Request(msg) {
  return isPlainObject(msg) && typeof msg.op === 'string' && Object.hasOwn(v2Properties, msg.op)
}

function matchesShape(msg, nodeId) {
  if (!isPlainObject(msg)) return false
  if (typeof msg.op !== 'string' || !Object.hasOwn(properties, msg.op)) return false
  const fields = ['protocol', 'op', ...identifiers, ...properties[msg.op]]
  if (Object.keys(msg).some(k => !fields.includes(k))) return false
  if (Object.hasOwn(msg, 'protocol') && msg.protocol !== peerProtocol) return false
  if (Object.hasOwn(msg, 'nodeId') && msg.nodeId !== nodeId) return false
  for (const field of ['taskId', 'runId', 'sessionId']) checkId(msg[field])
  if (msg.op === 'submit') return typeof msg.kind === 'string' && Object.hasOwn(kinds, msg.kind)
  if (msg.op === 'ack') checkId(msg.receiptId)
  if (msg.op === 'events' && Object.hasOwn(msg, 'after'))
    return Number.isSafeInteger(msg.after) && msg.after >= 0
  return true
}

function matchesV2Shape(msg, nodeId) {
  if (!isV2Request(msg)) return false
  const fields = ['protocol', 'op', 'nodeId', ...v2Properties[msg.op]]
  if (Object.keys(msg).some(k => !fields.includes(k))) return false
  if (Object.hasOwn(msg, 'protocol') && msg.protocol !== peerProtocolV2) return false
  if (Object.hasOwn(msg, 'nodeId') && msg.nodeId !== nodeId) return false
  if (msg.op === 'node_card') {
    if (Object.hasOwn(msg, 'botId')) checkId(msg.botId)
    return true
  }
  if (msg.op === 'plaza_snapshot') {
    if (Object.hasOwn(msg, 'limit') && (!Number.isSafeInteger(msg.limit) || msg.limit < 1 || msg.limit > 200))
      return false
    return true
  }
  if (msg.op === 'plaza_events') {
    if (Object.hasOwn(msg, 'after') && (!Number.isSafeInteger(msg.after) || msg.after < 0)) return false
    if (Object.hasOwn(msg, 'limit') && (!Number.isSafeInteger(msg.limit) || msg.limit < 1 || msg.limit > 250))
      return false
    return true
  }
  if (msg.op === 'route_refer') {
    if (!isDomainToken(msg.domain)) return false
    if (Object.hasOwn(msg, 'fromBot')) checkId(msg.fromBot)
    if (Object.hasOwn(msg, 'maxHops') && (!Number.isSafeInteger(msg.maxHops) || msg.maxHops < 1 || msg.maxHops > 6))
      return false
    if (Object.hasOwn(msg, 'visited')) {
      if (!Array.isArray(msg.visited) || msg.visited.length > 16) return false
      for (const id of msg.visited) checkId(id)
    }
    return true
  }
  if (msg.op === 'share_memory') {
    if (Object.hasOwn(msg, 'domain') && !isDomainToken(msg.domain)) return false
    if (Object.hasOwn(msg, 'botId')) checkId(msg.botId)
    if (Object.hasOwn(msg, 'limit') && (!Number.isSafeInteger(msg.limit) || msg.limit < 1 || msg.limit > 100))
      return false
    return true
  }
  return false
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
    if (match) return { tool, reply: match[0] }
  }
  if (t.kind === 'report' && tool === 'paymentgo_report') {
    const match = /^本地工作台共 \*\*\d+\*\* 项需求，已完成 \d+ 项，执行中 \d+ 项，待我处理 \d+ 项，等待协作 \d+ 项。|^本地工作台暂无已保存的需求。/.exec(reply)
    if (match) return { tool, reply: match[0] }
  }
  return null
}

function projectTask(t) {
  const { kind, status, seq, acknowledged, receipt } = t
  if (!Number.isSafeInteger(seq) || seq < 1 || !Object.hasOwn(kinds, kind)) throw Error('INCONSISTENT')
  if (Boolean(receipt) !== finished(status) || (receipt && (!same(receipt, t) ||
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
  'team.task.created': '团队任务已创建',
  'team.task.ready': '团队任务已就绪',
  'team.task.started': '团队任务执行中',
  'team.task.awaiting_acceptance': '团队任务待验收',
  'team.task.accepted': '团队任务已验收',
  'team.task.rejected': '团队任务已驳回',
  'team.task.failed': '团队任务失败',
  'team.task.retried': '团队任务重试中',
  'team.mailbox.sent': '信箱消息已发送',
  'team.mailbox.delivered': '信箱消息已投递',
  'team.mailbox.acked': '信箱消息已确认',
  'network.node.registered': '节点已注册',
  'network.node.updated': '节点状态已更新',
  'network.route.matched': '路由引荐已命中',
  'network.route.missed': '路由引荐未命中',
  'network.memory.shared': '共享经验已更新',
}

function pageEvents(rows, task, after) {
  if (!Array.isArray(rows) || (task.seq !== after && !rows.length)) return failure('EVENT_GAP')
  const events = []
  for (const row of rows.slice(0, 64)) {
    if (!same(row, task) || row.seq !== after + events.length + 1 || row.seq > task.seq ||
        !Number.isSafeInteger(row.at)) return failure('EVENT_GAP')
    const { type, seq, at, status } = row
    if (typeof type !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,79}$/.test(type)) return failure('EVENT_GAP')
    const detail = Object.hasOwn(eventLabels, type) ? eventLabels[type] : '进度更新'
    events.push({ ...correlation(task), type, seq, at, status, detail })
  }
  const nextAfter = events.at(-1)?.seq ?? after
  return { events, nextAfter, hasMore: nextAfter < task.seq }
}

function safeIdOrNull(value) {
  try { return typeof value === 'string' ? checkId(value) : null } catch { return null }
}

function safeTokenList(list, max = 24) {
  if (!Array.isArray(list)) return []
  const out = []
  for (const item of list) {
    if (out.length >= max) break
    if (isDomainToken(item) && !out.includes(item)) out.push(item)
  }
  return out
}

function safeNumber(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

function safeInt(v, fallback = 0) {
  return Number.isSafeInteger(v) && v >= 0 ? v : fallback
}

const sensitivePattern = /(?:bearer\s+\S+|sk-[a-z0-9_-]{6,}|ghp_[a-z0-9]{6,}|(?:token|secret|password|cookie|apikey|api_key)\s*[:=]\s*\S+|(?:\/Users\/|\/home\/|\/var\/|\/tmp\/|[A-Za-z]:\\)\S+)/gi

function sanitizeHeuristicText(value, maxLen = 160) {
  if (typeof value !== 'string') return ''
  const cleaned = value
    .replace(sensitivePattern, '[redacted]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned
}

export function buildTakeoverUrl(origin, taskId = null, runId = null) {
  const base = isLocalOrigin(origin) ? `${origin}/takeover` : '/takeover'
  if (!taskId || !runId) return base
  const tid = safeIdOrNull(taskId)
  const rid = safeIdOrNull(runId)
  if (!tid || !rid) return base
  return `${base}?taskId=${encodeURIComponent(tid)}&runId=${encodeURIComponent(rid)}&mode=takeover`
}

function sanitizeBotCard(raw, fallbackId, origin, taskStats = null) {
  const botId = safeIdOrNull(raw?.botId) ?? safeIdOrNull(fallbackId) ?? 'botgo-local'
  const rawName = typeof raw?.displayName === 'string' ? sanitizeHeuristicText(raw.displayName, 64) : ''
  const displayName = rawName || `BotGo (${botId})`
  const allowedStatus = new Set(['online', 'idle', 'busy', 'offline'])
  const derivedStatus = taskStats && taskStats.activeTasks > 0 ? 'busy' : 'online'
  const status = allowedStatus.has(raw?.status) ? raw.status : derivedStatus
  const caps = raw?.capabilities && typeof raw.capabilities === 'object' ? raw.capabilities : {}
  const st = raw?.stats && typeof raw.stats === 'object' ? raw.stats : {}
  return {
    nodeId: fallbackId,
    botId,
    displayName,
    runtime: 'dsh',
    protocol: peerProtocolV2,
    status,
    domains: safeTokenList(raw?.domains),
    capabilities: {
      skills: safeTokenList(caps.skills),
      tools: safeTokenList(caps.tools),
      topics: safeTokenList(caps.topics),
    },
    stats: {
      sessions: safeInt(st.sessions),
      turns: safeInt(st.turns),
      successes: safeInt(st.successes),
      failures: safeInt(st.failures),
      reuseCount: safeInt(st.reuseCount),
      ...(taskStats ? { activeTasks: taskStats.activeTasks, waitingHuman: taskStats.waitingHuman } : {}),
    },
    takeoverUrl: buildTakeoverUrl(origin),
    memoryCount: safeInt(raw?.memoryCount),
    sharedMemoryCount: safeInt(raw?.sharedMemoryCount),
    updatedAt: safeInt(raw?.updatedAt, Date.now()),
  }
}

function sanitizeNetworkSummary(raw, origin) {
  const emptyStats = {
    botCount: 0, onlineBots: 0, edgeCount: 0, memoryCount: 0, sharedMemoryCount: 0,
    totalRoutes: 0, foundRoutes: 0, avgHops: 0, reuseCount: 0,
  }
  if (!raw || typeof raw !== 'object') return { bots: [], edges: [], stats: emptyStats }
  const bots = Array.isArray(raw.bots) ? raw.bots.slice(0, 64).map(b => {
    const botId = safeIdOrNull(b?.botId)
    if (!botId) return null
    return sanitizeBotCard(b, botId, origin)
  }).filter(Boolean) : []
  const edges = Array.isArray(raw.edges) ? raw.edges.slice(0, 128).map(e => {
    const fromBot = safeIdOrNull(e?.fromBot)
    const toBot = safeIdOrNull(e?.toBot)
    if (!fromBot || !toBot || !isDomainToken(e?.domain)) return null
    return {
      fromBot,
      toBot,
      domain: e.domain,
      weight: safeNumber(e.weight, 0),
      successCount: safeInt(e.successCount),
      failCount: safeInt(e.failCount),
      avgLatencyMs: safeNumber(e.avgLatencyMs, 0),
      updatedAt: safeInt(e.updatedAt),
    }
  }).filter(Boolean) : []
  const st = raw.stats && typeof raw.stats === 'object' ? raw.stats : {}
  return {
    bots,
    edges,
    stats: {
      botCount: safeInt(st.botCount, bots.length),
      onlineBots: safeInt(st.onlineBots, bots.filter(b => b.status === 'online' || b.status === 'busy').length),
      edgeCount: safeInt(st.edgeCount, edges.length),
      memoryCount: safeInt(st.memoryCount),
      sharedMemoryCount: safeInt(st.sharedMemoryCount),
      totalRoutes: safeInt(st.totalRoutes),
      foundRoutes: safeInt(st.foundRoutes),
      avgHops: safeNumber(st.avgHops, 0),
      reuseCount: safeInt(st.reuseCount),
    },
  }
}

function projectPlazaTask(t, origin) {
  if (!t || typeof t !== 'object') return null
  const taskId = safeIdOrNull(t.taskId)
  const runId = safeIdOrNull(t.runId)
  const sessionId = safeIdOrNull(t.sessionId)
  const nodeId = safeIdOrNull(t.nodeId)
  if (!taskId || !runId || !sessionId || !nodeId || !Object.hasOwn(kinds, t.kind)) return null
  const needsHuman = t.status === 'waiting_human' || t.status === 'human'
  const takeoverUrl = needsHuman ? buildTakeoverUrl(origin, taskId, runId) : null
  const receipt = t.receipt && safeIdOrNull(t.receipt.receiptId) ? {
    receiptId: t.receipt.receiptId,
    status: t.receipt.status,
    seq: safeInt(t.receipt.seq),
    at: safeInt(t.receipt.at),
    kind: t.receipt.kind,
  } : null
  return {
    taskId,
    runId,
    sessionId,
    nodeId,
    source: t.source === 'web' ? 'web' : 'peernode',
    kind: t.kind,
    status: typeof t.status === 'string' ? t.status : 'queued',
    seq: safeInt(t.seq),
    acknowledged: t.acknowledged === true,
    createdAt: safeInt(t.createdAt),
    updatedAt: safeInt(t.updatedAt),
    takeoverUrl,
    receipt,
    result: projectResult(t),
  }
}

function projectTeamSummary(hub, limit) {
  const rawStats = hub.team?.stats?.() ?? null
  const rawTasks = hub.team?.list?.() ?? hub.team?.snapshot?.()?.tasks ?? []
  const dag = Array.isArray(rawTasks) ? rawTasks.slice(0, limit).map(t => {
    const taskId = safeIdOrNull(t?.taskId)
    if (!taskId) return null
    return {
      taskId,
      status: typeof t.status === 'string' ? t.status : 'pending',
      dependsOn: Array.isArray(t.dependsOn) ? t.dependsOn.map(safeIdOrNull).filter(Boolean) : [],
      assigneeId: safeIdOrNull(t.assigneeId),
      acceptorId: safeIdOrNull(t.acceptorId),
      priority: Number.isSafeInteger(t.priority) ? t.priority : 0,
      retries: safeInt(t.retries),
      maxRetries: safeInt(t.maxRetries),
      version: safeInt(t.version, 1),
      createdAt: safeInt(t.createdAt),
      updatedAt: safeInt(t.updatedAt),
    }
  }).filter(Boolean) : []
  const summary = {
    total: safeInt(rawStats?.total, dag.length),
    pending: safeInt(rawStats?.pending),
    ready: safeInt(rawStats?.ready),
    running: safeInt(rawStats?.running),
    awaiting_acceptance: safeInt(rawStats?.awaiting_acceptance),
    accepted: safeInt(rawStats?.accepted),
    rejected: safeInt(rawStats?.rejected),
    failed: safeInt(rawStats?.failed),
    interrupted: safeInt(rawStats?.interrupted),
    activeCount: safeInt(rawStats?.activeCount),
    maxConcurrency: safeInt(rawStats?.maxConcurrency),
    maxRetries: safeInt(rawStats?.maxRetries),
  }
  return { summary, dag }
}

function projectMailboxSummary(hub) {
  const list = hub.mailbox?.list?.() ?? hub.team?.snapshot?.()?.mailbox ?? []
  const summary = { total: 0, pending: 0, delivered: 0, acked: 0 }
  if (!Array.isArray(list)) return summary
  summary.total = list.length
  for (const m of list) {
    if (m?.state === 'pending') summary.pending++
    else if (m?.state === 'delivered') summary.delivered++
    else if (m?.state === 'acked') summary.acked++
  }
  return summary
}

function sanitizeStreamEvent(row, origin) {
  if (!row || typeof row !== 'object' || !Number.isSafeInteger(row.seq) || row.seq < 1) return null
  const type = typeof row.type === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,79}$/.test(row.type)
    ? row.type
    : 'update'
  const scope = typeof row.scope === 'string' && /^[a-zA-Z0-9._-]{1,32}$/.test(row.scope)
    ? row.scope
    : 'system'
  const p = row.payload && typeof row.payload === 'object' ? row.payload : {}
  const taskId = safeIdOrNull(p.taskId ?? (scope === 'task' || scope === 'team' ? row.ref : null))
  const runId = safeIdOrNull(p.runId)
  const sessionId = safeIdOrNull(p.sessionId)
  const nodeId = safeIdOrNull(p.nodeId)
  const botId = safeIdOrNull(p.botId ?? p.matchedBot)
  const domain = isDomainToken(p.domain) ? p.domain : null
  const status = typeof p.status === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(p.status) ? p.status : null
  const at = safeInt(p.at ?? p.updatedAt ?? p.createdAt, Date.now())
  const detail = Object.hasOwn(eventLabels, type) ? eventLabels[type] : '进度更新'
  const needsHuman = type === 'waiting_human' || status === 'waiting_human'
  const takeoverUrl = needsHuman && taskId && runId ? buildTakeoverUrl(origin, taskId, runId) : null
  return {
    seq: row.seq,
    scope,
    ref: safeIdOrNull(row.ref),
    type,
    at,
    status,
    detail,
    ...(taskId ? { taskId } : {}),
    ...(runId ? { runId } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(nodeId ? { nodeId } : {}),
    ...(botId ? { botId } : {}),
    ...(domain ? { domain } : {}),
    ...(takeoverUrl ? { takeoverUrl } : {}),
  }
}

function sanitizeRouteResult(raw, domain, fromBot) {
  if (!raw || typeof raw !== 'object') {
    return {
      routeId: null,
      domain,
      fromBot,
      matchedBot: null,
      targetBot: null,
      found: false,
      path: [],
      hops: 0,
      confidence: 0,
      referredBy: null,
      usedMemoryId: null,
      expertReused: false,
      latencyMs: 0,
      candidates: [],
    }
  }
  const matchedBot = safeIdOrNull(raw.matchedBot)
  const targetBot = safeIdOrNull(raw.targetBot) ?? matchedBot
  const path = Array.isArray(raw.path) ? raw.path.map(safeIdOrNull).filter(Boolean).slice(0, 16) : []
  const candidates = Array.isArray(raw.candidates) ? raw.candidates.slice(0, 16).map(c => {
    const botId = safeIdOrNull(typeof c === 'string' ? c : c?.botId)
    if (!botId) return null
    return {
      botId,
      score: safeNumber(c?.score ?? c?.confidence ?? c?.weight, 0),
      hops: safeInt(c?.hops),
      referredBy: safeIdOrNull(c?.referredBy),
    }
  }).filter(Boolean) : []
  return {
    routeId: safeIdOrNull(raw.routeId),
    domain: isDomainToken(raw.domain) ? raw.domain : domain,
    fromBot: safeIdOrNull(raw.fromBot) ?? fromBot,
    matchedBot,
    targetBot,
    found: raw.found === true && Boolean(matchedBot),
    path,
    hops: safeInt(raw.hops),
    confidence: safeNumber(raw.confidence, 0),
    referredBy: safeIdOrNull(raw.referredBy),
    usedMemoryId: safeIdOrNull(raw.usedMemoryId),
    expertReused: raw.expertReused === true,
    latencyMs: safeNumber(raw.latencyMs, 0),
    candidates,
  }
}

function sanitizeSharedMemories(rows, limit) {
  if (!Array.isArray(rows)) return []
  const out = []
  for (const m of rows) {
    if (out.length >= limit) break
    // Strict authorization gate: never export unauthorized memories.
    if (!m || typeof m !== 'object' || m.authorizedShare !== true) continue
    const memoryId = safeIdOrNull(m.memoryId ?? m.id)
    const botId = safeIdOrNull(m.botId)
    if (!memoryId || !botId || !isDomainToken(m.domain)) continue
    const pattern = sanitizeHeuristicText(m.pattern, 160)
    if (!pattern) continue
    const steps = Array.isArray(m.distilledSteps)
      ? m.distilledSteps.slice(0, 8).map(s => sanitizeHeuristicText(s, 140)).filter(Boolean)
      : []
    out.push({
      memoryId,
      botId,
      domain: m.domain,
      pattern,
      confidence: safeNumber(m.confidence, 0),
      usageCount: safeInt(m.usageCount),
      authorizedShare: true,
      stepCount: safeInt(m.stepCount, steps.length),
      distilledSteps: steps,
      updatedAt: safeInt(m.updatedAt),
    })
  }
  return out
}

export function createPeerAdapter(hub, { nodeId, origin = null }) {
  peerName(nodeId)
  const resolvedOrigin = () => (isLocalOrigin(origin) ? origin : isLocalOrigin(hub?.origin) ? hub.origin : null)

  function buildNodeCard(botId) {
    const tasks = typeof hub.list === 'function' ? hub.list() : []
    let activeTasks = 0
    let waitingHuman = 0
    for (const t of tasks) {
      if (!finished(t.status)) activeTasks++
      if (t.status === 'waiting_human' || t.status === 'human') waitingHuman++
    }
    const targetBot = botId ?? nodeId
    const rawNode = hub.network?.getNode?.(targetBot)
      ?? hub.network?.listNodes?.()?.find?.(b => b?.botId === targetBot)
      ?? hub.network?.plazaSummary?.()?.bots?.find?.(b => b?.botId === targetBot)
      ?? null
    return sanitizeBotCard(rawNode, targetBot, resolvedOrigin(), { activeTasks, waitingHuman })
  }

  function handleV2(msg) {
    try {
      if (!matchesV2Shape(msg, nodeId)) return failure('INVALID_MESSAGE', peerProtocolV2)
    } catch { return failure('INVALID_MESSAGE', peerProtocolV2) }
    try {
      if (msg.op === 'node_card') {
        return { ok: true, protocol: peerProtocolV2, nodeCard: buildNodeCard(msg.botId ?? nodeId) }
      }
      if (msg.op === 'plaza_snapshot') {
        const limit = msg.limit ?? 50
        const currentOrigin = resolvedOrigin()
        const rawTasks = typeof hub.list === 'function' ? hub.list() : []
        const tasks = rawTasks.slice(0, limit).map(t => projectPlazaTask(t, currentOrigin)).filter(Boolean)
        const waitingHuman = tasks
          .filter(t => t.status === 'waiting_human' || t.status === 'human')
          .map(t => ({
            taskId: t.taskId,
            runId: t.runId,
            sessionId: t.sessionId,
            nodeId: t.nodeId,
            kind: t.kind,
            status: t.status,
            seq: t.seq,
            updatedAt: t.updatedAt,
            takeoverUrl: t.takeoverUrl,
          }))
        const team = projectTeamSummary(hub, limit)
        const mailbox = projectMailboxSummary(hub)
        const network = sanitizeNetworkSummary(hub.network?.plazaSummary?.() ?? null, currentOrigin)
        const latestEvents = typeof hub.streamEvents === 'function' ? hub.streamEvents(0, 500) : []
        const seq = latestEvents.at(-1)?.seq ?? 0
        return {
          ok: true,
          protocol: peerProtocolV2,
          snapshot: {
            nodeCard: buildNodeCard(nodeId),
            tasks,
            waitingHuman,
            team,
            mailbox,
            network,
            seq: safeInt(seq),
            at: Date.now(),
          },
        }
      }
      if (msg.op === 'plaza_events') {
        const after = msg.after ?? 0
        const limit = msg.limit ?? 64
        const currentOrigin = resolvedOrigin()
        const rows = typeof hub.streamEvents === 'function' ? hub.streamEvents(after, limit + 1) : []
        const hasMore = rows.length > limit
        const page = rows.slice(0, limit)
        const events = page.map(r => sanitizeStreamEvent(r, currentOrigin)).filter(Boolean)
        const nextAfter = page.at(-1)?.seq ?? after
        return {
          ok: true,
          protocol: peerProtocolV2,
          events,
          nextAfter: safeInt(nextAfter, after),
          hasMore,
        }
      }
      if (msg.op === 'route_refer') {
        const fromBot = msg.fromBot ?? nodeId
        const maxHops = msg.maxHops ?? 4
        const visited = msg.visited ?? []
        const raw = hub.network?.route?.({ domain: msg.domain, fromBot, maxHops, visited }) ?? null
        return {
          ok: true,
          protocol: peerProtocolV2,
          route: sanitizeRouteResult(raw, msg.domain, fromBot),
        }
      }
      if (msg.op === 'share_memory') {
        const limit = msg.limit ?? 20
        const raw = hub.network?.exportSharedMemories?.({
          ...(msg.domain ? { domain: msg.domain } : {}),
          ...(msg.botId ? { botId: msg.botId } : {}),
          limit,
        }) ?? []
        const memories = sanitizeSharedMemories(raw, limit)
        return {
          ok: true,
          protocol: peerProtocolV2,
          memories,
          count: memories.length,
        }
      }
      return failure('INVALID_MESSAGE', peerProtocolV2)
    } catch (e) {
      if (e?.safe && e.status === 429) return failure('CAPACITY', peerProtocolV2)
      if (e?.safe && e.status === 403) return failure('NO_MATCH', peerProtocolV2)
      if (e?.safe && e.status === 409) return failure('TASK_CONFLICT', peerProtocolV2)
      return failure('HOST_ERROR', peerProtocolV2)
    }
  }

  return {
    async request(msg) {
      if (isV2Request(msg)) return handleV2(msg)
      try {
        if (!matchesShape(msg, nodeId)) return failure('INVALID_MESSAGE')
      } catch { return failure('INVALID_MESSAGE') }
      const key = { ...correlation(msg), nodeId }
      const owns = task => task?.source === 'peernode' && same(task, key)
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
            return ok(t, { duplicate: true })
          }
          const { task, duplicate } = hub.create({ ...key, source: 'peernode', kind: msg.kind })
          return ok(task, { duplicate })
        }
        if (!owns(t)) return failure('NO_MATCH')
        if (msg.op === 'status') return ok(t)
        if (msg.op === 'events') {
          const after = msg.after ?? 0
          if (after > t.seq) return failure('CURSOR_AHEAD')
          const page = pageEvents(hub.events(key.taskId, after), t, after)
          return page.ok === false ? page : ok(t, page)
        }
        if (msg.op === 'cancel') {
          if (t.status === 'cancelled') return ok(t, { duplicate: true })
          if (finished(t.status)) return failure('ALREADY_FINISHED')
          await hub.cancel(key.taskId, key.runId)
          return ok(hub.get(key.taskId), { duplicate: false })
        }
        if (!finished(t.status) || !same(t.receipt, key) || t.receipt.status !== t.status ||
            t.receipt.kind !== t.kind || t.receipt.receiptId !== msg.receiptId)
          return failure('RECEIPT_MISMATCH')
        if (t.acknowledged) return ok(t, { duplicate: true })
        await hub.ack(key.taskId, key.runId, msg.receiptId)
        const resolved = hub.get(key.taskId)
        if (!owns(resolved) || !resolved.acknowledged || resolved.receipt?.receiptId !== msg.receiptId)
          return failure('ACK_UNCONFIRMED')
        return ok(resolved, { duplicate: false })
      } catch (e) {
        if (e?.safe && e.status === 429) return failure('CAPACITY')
        if (e?.safe && e.status === 403) return failure('NO_MATCH')
        if (e?.safe && e.status === 409) return failure('TASK_CONFLICT')
        return failure('HOST_ERROR')
      }
    },
  }
}
