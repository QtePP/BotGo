import { createPlasticity, sanitizeMemory, sanitizeText } from './plasticity.mjs'
import { createRouting, MAX_REFERRAL_HOPS } from './routing.mjs'

export { MAX_REFERRAL_HOPS }

export function createBotNetwork({ ledger, team = null, mailbox = null, maxHops = MAX_REFERRAL_HOPS } = {}) {
  const plasticity = createPlasticity({ ledger })
  const routing = createRouting({ ledger, plasticity, maxHops })

  function recordTaskOutcome({
    fromBot = null,
    targetBot = null,
    domain,
    path = null,
    accepted = true,
    latencyMs = 500,
    sessionId = null,
    turnId = null,
    taskId = null,
    pattern = '',
    steps = null,
    acceptedBy = null,
    executorId = null,
    confidence = 0.8,
    authorizedShare = false,
  }) {
    const edges = routing.recordOutcome({
      fromBot,
      toBot: targetBot,
      domain,
      path,
      accepted,
      latencyMs,
    })
    let memory = null
    const ownerBot = targetBot || (Array.isArray(path) && path.length ? path[path.length - 1] : fromBot)
    if (ownerBot && sessionId) {
      plasticity.recordTurn({
        turnId: turnId || taskId || undefined,
        taskId,
        runId: turnId,
        sessionId,
        botId: ownerBot,
        status: accepted ? 'completed' : 'failed',
      })
    } else if (ownerBot) {
      plasticity.updateNodeStats(ownerBot, accepted ? { turns: 1, successes: 1 } : { turns: 1, failures: 1 })
    }
    if (accepted && ownerBot && Array.isArray(steps) && steps.length > 0) {
      memory = plasticity.distillTrajectory({
        botId: ownerBot,
        sessionId,
        turnId,
        taskId,
        domain,
        pattern,
        steps,
        verifiedAcceptance: true,
        acceptedBy,
        executorId: executorId || ownerBot,
        confidence,
        authorizedShare,
      })
    }
    return { edges, memory }
  }

  function buildStats(bots, edges, routingLogs, memCounts) {
    let memoryCount = 0
    let sharedMemoryCount = 0
    for (const c of memCounts.values()) {
      memoryCount += c.total
      sharedMemoryCount += c.shared
    }
    const foundRoutes = routingLogs.filter(r => r.found).length
    const avgHops = routingLogs.length
      ? Number((routingLogs.reduce((acc, r) => acc + (r.hops || 0), 0) / routingLogs.length).toFixed(2))
      : 0
    const reuseCount = bots.reduce((acc, b) => acc + (b.stats?.reuseCount || 0), 0)
    return {
      botCount: bots.length,
      onlineBots: bots.filter(b => b.status !== 'offline').length,
      edgeCount: edges.length,
      memoryCount,
      sharedMemoryCount,
      totalRoutes: routingLogs.length,
      foundRoutes,
      avgHops,
      reuseCount,
    }
  }

  function sanitizeBotForPlaza(bot, memCounts) {
    const counts = memCounts.get(bot.botId) || { total: 0, shared: 0 }
    return {
      botId: bot.botId,
      displayName: sanitizeText(bot.displayName, 80),
      runtime: bot.runtime || 'dsh',
      status: bot.status,
      domains: [...(bot.domains || [])],
      capabilities: {
        skills: [...(bot.capabilities?.skills || [])],
        tools: [...(bot.capabilities?.tools || [])],
        topics: [...(bot.capabilities?.topics || [])],
      },
      stats: { ...(bot.stats || { sessions: 0, turns: 0, successes: 0, failures: 0, reuseCount: 0 }) },
      takeoverUrl: bot.takeoverUrl || null,
      memoryCount: counts.total,
      sharedMemoryCount: counts.shared,
      updatedAt: bot.updatedAt,
    }
  }

  function plazaSummary() {
    const memCounts = plasticity.memoryCountsByBot()
    const rawBots = plasticity.listNodes()
    const bots = rawBots.map(b => sanitizeBotForPlaza(b, memCounts))
    const edges = routing.listEdges().slice(0, 64)
    const routingLogs = routing.listRoutingLogs({ limit: 100 })
    const stats = buildStats(rawBots, edges, routingLogs, memCounts)
    return { bots, edges, stats }
  }

  function state() {
    const memCounts = plasticity.memoryCountsByBot()
    const rawBots = plasticity.listNodes()
    const bots = rawBots.map(b => sanitizeBotForPlaza(b, memCounts))
    const edges = routing.listEdges()
    const routingLogs = routing.listRoutingLogs({ limit: 50 })
    const memories = plasticity.findMemories({ limit: 100 })
      .map(m => sanitizeMemory(m, { includeSteps: m.authorizedShare === true }))
    const stats = buildStats(rawBots, edges, routingLogs, memCounts)
    return { bots, edges, memories, routingLogs, stats }
  }

  return {
    ...plasticity,
    ...routing,
    recordTaskOutcome,
    plazaSummary,
    state,
    // Keep references available for optional team/mailbox integrations.
    _deps: { team, mailbox },
  }
}
