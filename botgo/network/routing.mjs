import { randomUUID } from 'node:crypto'
import { checkId, problem } from '../store.mjs'
import { normalizeDomain, sanitizeMemory } from './plasticity.mjs'

export const MAX_REFERRAL_HOPS = 6
const MIN_WEIGHT = 0.05
const MAX_WEIGHT = 0.99

function clampWeight(value) {
  const num = Number.isFinite(value) ? value : 0.5
  return Number(Math.max(MIN_WEIGHT, Math.min(MAX_WEIGHT, num)).toFixed(4))
}

export function createRouting({ ledger, plasticity, maxHops = MAX_REFERRAL_HOPS }) {
  const db = ledger.db
  const defaultHopCap = Math.max(1, Math.min(MAX_REFERRAL_HOPS, Number(maxHops) || MAX_REFERRAL_HOPS))

  function getEdge(fromBot, toBot, domain) {
    const row = db.prepare('SELECT body FROM peer_edges WHERE from_bot=? AND to_bot=? AND domain=?')
      .get(checkId(fromBot), checkId(toBot), normalizeDomain(domain))
    return row ? JSON.parse(row.body) : null
  }

  function setEdge({ fromBot, toBot, domain, weight = 0.5, successCount = 0, failCount = 0, avgLatencyMs = 0 }) {
    const from = checkId(fromBot)
    const to = checkId(toBot)
    if (from === to) throw problem('节点不能连接自身', 400)
    const dom = normalizeDomain(domain)
    const now = Date.now()
    const edge = {
      fromBot: from,
      toBot: to,
      domain: dom,
      weight: clampWeight(weight),
      successCount: Math.max(0, Math.trunc(Number(successCount) || 0)),
      failCount: Math.max(0, Math.trunc(Number(failCount) || 0)),
      avgLatencyMs: Math.max(0, Number((Number(avgLatencyMs) || 0).toFixed(1))),
      updatedAt: now,
    }
    db.prepare(
      'INSERT INTO peer_edges(from_bot,to_bot,domain,updated,body) VALUES(?,?,?,?,?) ON CONFLICT(from_bot,to_bot,domain) DO UPDATE SET updated=excluded.updated, body=excluded.body'
    ).run(edge.fromBot, edge.toBot, edge.domain, now, JSON.stringify(edge))
    return edge
  }

  function listEdges({ fromBot = null, toBot = null, domain = null, minWeight = 0 } = {}) {
    const clauses = []
    const params = []
    if (fromBot) { clauses.push('from_bot=?'); params.push(checkId(fromBot)) }
    if (toBot) { clauses.push('to_bot=?'); params.push(checkId(toBot)) }
    if (domain) { clauses.push('domain=?'); params.push(normalizeDomain(domain)) }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    return db.prepare(`SELECT body FROM peer_edges ${where}`).all(...params)
      .map(r => JSON.parse(r.body))
      .filter(e => e.weight >= minWeight)
      .sort((a, b) => b.weight - a.weight || a.avgLatencyMs - b.avgLatencyMs)
  }

  function neighborsOf(fromBot, domain = null) {
    return listEdges({ fromBot, domain })
  }

  function updateSingleEdge({ fromBot, toBot, domain, accepted, latencyMs = 500, fastThresholdMs = 1500, initialWeight = 0.45 }) {
    if (fromBot === toBot) return null
    const existing = getEdge(fromBot, toBot, domain)
    const prevWeight = existing ? existing.weight : clampWeight(initialWeight)
    const prevSuccess = existing ? existing.successCount : 0
    const prevFail = existing ? existing.failCount : 0
    const prevAvg = existing ? existing.avgLatencyMs : 0
    const lat = Math.max(1, Number.isFinite(latencyMs) ? latencyMs : 500)
    const totalBefore = prevSuccess + prevFail

    let nextWeight
    let successCount = prevSuccess
    let failCount = prevFail
    if (accepted) {
      const speedFactor = lat <= fastThresholdMs ? 1.0 : Math.max(0.35, fastThresholdMs / lat)
      const delta = 0.22 * (1 - prevWeight) * (0.6 + 0.4 * speedFactor)
      nextWeight = clampWeight(prevWeight + delta)
      successCount += 1
    } else {
      nextWeight = clampWeight(prevWeight * 0.7)
      failCount += 1
    }
    const nextAvg = totalBefore === 0 ? lat : ((prevAvg * totalBefore) + lat) / (totalBefore + 1)
    return setEdge({
      fromBot,
      toBot,
      domain,
      weight: nextWeight,
      successCount,
      failCount,
      avgLatencyMs: nextAvg,
    })
  }

  function recordOutcome({ fromBot = null, toBot = null, domain, path = null, accepted = true, latencyMs = 500, fastThresholdMs = 1500 }) {
    const dom = normalizeDomain(domain)
    const updated = []
    if (Array.isArray(path) && path.length >= 2) {
      for (let i = 0; i < path.length - 1; i++) {
        const edge = updateSingleEdge({
          fromBot: path[i],
          toBot: path[i + 1],
          domain: dom,
          accepted,
          latencyMs,
          fastThresholdMs,
        })
        if (edge) updated.push(edge)
      }
      // Small-world shortcut plasticity: reinforce direct acquaintance edge on multi-hop accepted success.
      if (accepted && path.length >= 3 && path[0] !== path[path.length - 1]) {
        const shortcut = updateSingleEdge({
          fromBot: path[0],
          toBot: path[path.length - 1],
          domain: dom,
          accepted: true,
          latencyMs,
          fastThresholdMs,
          initialWeight: 0.55,
        })
        if (shortcut) updated.push(shortcut)
      }
    } else if (fromBot && toBot && fromBot !== toBot) {
      const edge = updateSingleEdge({ fromBot, toBot, domain: dom, accepted, latencyMs, fastThresholdMs })
      if (edge) updated.push(edge)
    }
    return updated
  }

  function rankLocalNeighbors(currentBot, dom, visitedSet, pattern) {
    const domainEdges = neighborsOf(currentBot, dom)
    const allEdges = neighborsOf(currentBot, null)
    const merged = new Map()
    for (const e of allEdges) {
      if (visitedSet.has(e.toBot)) continue
      const prev = merged.get(e.toBot)
      const isDomainMatch = e.domain === dom
      const effectiveWeight = isDomainMatch ? e.weight : e.weight * 0.45
      if (!prev || effectiveWeight > prev.effectiveWeight) {
        merged.set(e.toBot, { edge: e, isDomainMatch, effectiveWeight })
      }
    }
    for (const e of domainEdges) {
      if (visitedSet.has(e.toBot)) continue
      merged.set(e.toBot, { edge: e, isDomainMatch: true, effectiveWeight: e.weight })
    }

    const ranked = []
    for (const { edge, isDomainMatch, effectiveWeight } of merged.values()) {
      const node = plasticity.getNode(edge.toBot)
      if (!node || node.status === 'offline') continue
      const expertise = plasticity.scoreBotForDomain(node, dom, pattern)
      const total = edge.successCount + edge.failCount
      const reliability = total > 0 ? edge.successCount / total : 0.5
      // Local acquaintance heuristic: strong preference for domain edge weight + known neighbor expertise.
      const score = effectiveWeight * 0.55 + (expertise ? expertise.score * 0.35 : 0) + reliability * 0.1 + (isDomainMatch ? 0.08 : 0)
      ranked.push({
        botId: node.botId,
        edgeWeight: edge.weight,
        isDomainMatch,
        expertise,
        score: Number(score.toFixed(4)),
      })
    }
    ranked.sort((a, b) => b.score - a.score)
    return ranked
  }

  function route({ domain, fromBot = null, maxHops = defaultHopCap, visited = [], pattern = '', taskId = null, recordReuse = false } = {}) {
    const started = Date.now()
    const dom = normalizeDomain(domain)
    const hopCap = Math.max(1, Math.min(MAX_REFERRAL_HOPS, Number(maxHops) || defaultHopCap))
    const preVisited = new Set(Array.isArray(visited) ? visited.map(v => checkId(v)) : [])

    let startBot = fromBot ? checkId(fromBot) : null
    if (!startBot) {
      const nodes = plasticity.listNodes().filter(n => n.status !== 'offline' && !preVisited.has(n.botId))
      startBot = nodes[0]?.botId || null
    }

    const routeId = `route-${randomUUID().replace(/-/g, '').slice(0, 14)}`
    if (!startBot) {
      const empty = {
        routeId,
        matchedBot: null,
        targetBot: null,
        fromBot: null,
        domain: dom,
        path: [],
        hops: 0,
        found: false,
        confidence: 0,
        referredBy: null,
        candidates: [],
        usedMemoryId: null,
        usedMemory: null,
        expertReused: false,
        latencyMs: Math.max(1, Date.now() - started),
        createdAt: Date.now(),
      }
      saveRoutingLog(empty)
      return empty
    }

    const visitedSet = new Set(preVisited)
    visitedSet.add(startBot)
    const path = [startBot]
    const candidates = []
    let matchedBot = null
    let matchedExpertise = null
    let hops = 0

    // Step 0: check if entry bot itself is an expert for this domain.
    const startNode = plasticity.getNode(startBot)
    const selfHit = startNode ? plasticity.scoreBotForDomain(startNode, dom, pattern) : null
    if (selfHit && !preVisited.has(startBot)) {
      matchedBot = startBot
      matchedExpertise = selfHit
    } else {
      // Multi-hop local-neighborhood referral (cycle-safe, maxHops <= 6, never blind global broadcast).
      let current = startBot
      while (hops < hopCap) {
        const ranked = rankLocalNeighbors(current, dom, visitedSet, pattern)
        if (ranked.length === 0) break
        for (const c of ranked.slice(0, 3)) {
          candidates.push({ botId: c.botId, via: current, edgeWeight: c.edgeWeight, score: c.score, isExpert: Boolean(c.expertise) })
        }
        const next = ranked[0]
        visitedSet.add(next.botId)
        path.push(next.botId)
        hops += 1
        if (next.expertise) {
          matchedBot = next.botId
          matchedExpertise = next.expertise
          break
        }
        current = next.botId
      }
    }

    let usedMemory = matchedExpertise?.memory || null
    let expertReused = false
    if (matchedBot && usedMemory && recordReuse) {
      const reused = plasticity.reuseExpert({ domain: dom, pattern, botId: matchedBot, memoryId: usedMemory.memoryId })
      if (reused?.memory) {
        usedMemory = reused.memory
        expertReused = true
      }
    } else if (matchedBot && usedMemory) {
      expertReused = true
    }

    const result = {
      routeId,
      matchedBot,
      targetBot: matchedBot,
      fromBot: startBot,
      domain: dom,
      taskId: taskId ? checkId(taskId) : null,
      path,
      hops,
      found: Boolean(matchedBot),
      confidence: matchedExpertise ? matchedExpertise.score : 0,
      referredBy: matchedBot && path.length >= 2 ? path[path.length - 2] : null,
      candidates: candidates.slice(0, 12),
      usedMemoryId: usedMemory?.memoryId || null,
      usedMemory: usedMemory ? sanitizeMemory(usedMemory, { includeSteps: usedMemory.authorizedShare }) : null,
      expertReused,
      latencyMs: Math.max(1, Date.now() - started),
      createdAt: Date.now(),
    }
    saveRoutingLog(result)
    ledger.recordStreamEvent('network', matchedBot || startBot, 'network.route.resolved', {
      routeId: result.routeId,
      fromBot: result.fromBot,
      matchedBot: result.matchedBot,
      domain: result.domain,
      hops: result.hops,
      found: result.found,
      confidence: result.confidence,
      at: result.createdAt,
    })
    return result
  }

  function saveRoutingLog(entry) {
    db.prepare('INSERT INTO routing_logs(created,domain,body) VALUES(?,?,?)')
      .run(entry.createdAt, entry.domain, JSON.stringify(entry))
  }

  function listRoutingLogs({ domain = null, limit = 50 } = {}) {
    const cap = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 200) : 50
    if (domain) {
      return db.prepare('SELECT body FROM routing_logs WHERE domain=? ORDER BY seq DESC LIMIT ?')
        .all(normalizeDomain(domain), cap)
        .map(r => JSON.parse(r.body))
    }
    return db.prepare('SELECT body FROM routing_logs ORDER BY seq DESC LIMIT ?')
      .all(cap)
      .map(r => JSON.parse(r.body))
  }

  return {
    setEdge,
    getEdge,
    listEdges,
    neighborsOf,
    recordOutcome,
    route,
    listRoutingLogs,
  }
}
