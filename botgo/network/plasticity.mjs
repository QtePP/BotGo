import { randomUUID } from 'node:crypto'
import { checkId, problem } from '../store.mjs'

const VALID_STATUS = new Set(['online', 'idle', 'busy', 'offline'])
const MAX_TURNS_PER_SESSION = 50
const MAX_STEPS_PER_MEMORY = 20

const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{8,}\b/g,
  /\bghp_[A-Za-z0-9]{10,}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{8,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}\b/gi,
  /\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|token|secret|password|passwd|cookie|authorization)\s*[:=]\s*[^\s,;]+/gi,
]

const PATH_PATTERNS = [
  /(?:^|[\s"'`(])(\/(?:Users|home|var|tmp|etc|opt|private)\/[^\s"'`),;]+)/g,
  /(?:^|[\s"'`(])([A-Za-z]:\\[^\s"'`),;]+)/g,
]

export function normalizeDomain(domain) {
  if (typeof domain !== 'string' || !domain.trim()) throw problem('无效的领域名称', 400)
  return domain.trim().toLowerCase().slice(0, 64)
}

export function sanitizeText(value, maxLen = 280) {
  if (value === null || value === undefined) return ''
  let text = String(value).replace(/\s+/g, ' ').trim()
  for (const re of SECRET_PATTERNS) text = text.replace(re, '[REDACTED]')
  for (const re of PATH_PATTERNS) text = text.replace(re, (m, p1) => m.replace(p1, '[PATH]'))
  if (text.length > maxLen) text = text.slice(0, maxLen)
  return text
}

export function sanitizeSteps(steps) {
  if (!Array.isArray(steps)) return []
  const out = []
  for (const raw of steps) {
    if (out.length >= MAX_STEPS_PER_MEMORY) break
    const text = typeof raw === 'string'
      ? sanitizeText(raw, 240)
      : raw && typeof raw === 'object'
        ? sanitizeText(raw.summary || raw.action || raw.step || raw.title || '', 240)
        : ''
    if (text) out.push(text)
  }
  return out
}

export function sanitizeMemory(mem, { includeSteps = true } = {}) {
  const base = {
    memoryId: mem.memoryId,
    botId: mem.botId,
    domain: mem.domain,
    pattern: sanitizeText(mem.pattern, 160),
    confidence: Number(mem.confidence.toFixed(4)),
    usageCount: mem.usageCount,
    authorizedShare: Boolean(mem.authorizedShare),
    stepCount: Array.isArray(mem.distilledSteps) ? mem.distilledSteps.length : 0,
    sharedFrom: mem.sharedFrom || null,
    createdAt: mem.createdAt,
    updatedAt: mem.updatedAt,
  }
  if (includeSteps) {
    base.distilledSteps = sanitizeSteps(mem.distilledSteps)
  }
  return base
}

function normalizeStringList(values, limit = 32, lower = false) {
  if (!Array.isArray(values)) return []
  const seen = new Set()
  const out = []
  for (const v of values) {
    if (typeof v !== 'string') continue
    const clean = sanitizeText(v, 64)
    if (!clean) continue
    const norm = lower ? clean.toLowerCase() : clean
    if (seen.has(norm)) continue
    seen.add(norm)
    out.push(norm)
    if (out.length >= limit) break
  }
  return out
}

function normalizeCapabilities(cap = {}) {
  const src = cap && typeof cap === 'object' ? cap : {}
  return {
    skills: normalizeStringList(src.skills, 24, false),
    tools: normalizeStringList(src.tools, 24, false),
    topics: normalizeStringList(src.topics, 24, true),
  }
}

function defaultStats() {
  return { sessions: 0, turns: 0, successes: 0, failures: 0, reuseCount: 0 }
}

function tokenize(text) {
  return sanitizeText(text, 240)
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/)
    .filter(t => t.length >= 2)
}

function patternSimilarity(a, b) {
  if (!a || !b) return 0
  const ta = new Set(tokenize(a))
  const tb = new Set(tokenize(b))
  if (ta.size === 0 || tb.size === 0) return 0
  let overlap = 0
  for (const token of ta) if (tb.has(token)) overlap++
  return overlap / Math.max(ta.size, tb.size)
}

export function createPlasticity({ ledger }) {
  const db = ledger.db

  function getNode(botId) {
    const row = db.prepare('SELECT body FROM bot_nodes WHERE id=?').get(checkId(botId))
    return row ? JSON.parse(row.body) : null
  }

  function saveNode(node) {
    db.prepare(
      'INSERT INTO bot_nodes(id,created,updated,body) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated, body=excluded.body'
    ).run(node.botId, node.createdAt, node.updatedAt, JSON.stringify(node))
    return node
  }

  function registerNode(input = {}) {
    const botId = checkId(input.botId)
    const now = Date.now()
    const existing = getNode(botId)
    const status = VALID_STATUS.has(input.status) ? input.status : (existing?.status || 'online')
    const domains = input.domains !== undefined
      ? normalizeStringList(input.domains, 32, true)
      : (existing?.domains || [])
    const capabilities = input.capabilities !== undefined
      ? normalizeCapabilities(input.capabilities)
      : (existing?.capabilities || normalizeCapabilities())
    const displayName = sanitizeText(input.displayName || existing?.displayName || botId, 80) || botId
    const takeoverUrl = typeof input.takeoverUrl === 'string' && input.takeoverUrl.trim()
      ? sanitizeText(input.takeoverUrl, 200)
      : (existing?.takeoverUrl ?? null)

    const node = {
      botId,
      displayName,
      runtime: typeof input.runtime === 'string' && input.runtime.trim() ? sanitizeText(input.runtime, 32) : (existing?.runtime || 'dsh'),
      status,
      domains,
      capabilities,
      stats: existing?.stats ? { ...defaultStats(), ...existing.stats } : defaultStats(),
      takeoverUrl,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    }
    saveNode(node)
    ledger.recordStreamEvent('network', botId, 'network.node.registered', {
      botId, displayName: node.displayName, status: node.status, domains: node.domains, at: now,
    })
    return node
  }

  function updateNode(botId, patch = {}) {
    const existing = getNode(botId)
    if (!existing) throw problem('未找到 Bot 节点', 404)
    const now = Date.now()
    const next = {
      ...existing,
      displayName: patch.displayName !== undefined ? (sanitizeText(patch.displayName, 80) || existing.displayName) : existing.displayName,
      status: patch.status !== undefined && VALID_STATUS.has(patch.status) ? patch.status : existing.status,
      domains: patch.domains !== undefined ? normalizeStringList(patch.domains, 32, true) : existing.domains,
      capabilities: patch.capabilities !== undefined ? normalizeCapabilities(patch.capabilities) : existing.capabilities,
      takeoverUrl: patch.takeoverUrl !== undefined
        ? (typeof patch.takeoverUrl === 'string' && patch.takeoverUrl.trim() ? sanitizeText(patch.takeoverUrl, 200) : null)
        : existing.takeoverUrl,
      updatedAt: now,
    }
    return saveNode(next)
  }

  function updateNodeStats(botId, delta = {}) {
    const existing = getNode(botId)
    if (!existing) throw problem('未找到 Bot 节点', 404)
    const stats = { ...defaultStats(), ...existing.stats }
    for (const key of ['sessions', 'turns', 'successes', 'failures', 'reuseCount']) {
      if (Number.isFinite(delta[key])) stats[key] = Math.max(0, stats[key] + delta[key])
    }
    const next = { ...existing, stats, updatedAt: Date.now() }
    return saveNode(next)
  }

  function listNodes({ domain, status } = {}) {
    const rows = db.prepare('SELECT body FROM bot_nodes ORDER BY created ASC, rowid ASC').all()
    const targetDomain = domain ? normalizeDomain(domain) : null
    return rows
      .map(r => JSON.parse(r.body))
      .filter(n => (!targetDomain || n.domains.includes(targetDomain)) && (!status || n.status === status))
  }

  function getSession(sessionId) {
    const row = db.prepare('SELECT body FROM bot_node_sessions WHERE session_id=?').get(checkId(sessionId))
    return row ? JSON.parse(row.body) : null
  }

  function getSessionBot(sessionId) {
    const sess = getSession(sessionId)
    return sess ? getNode(sess.botId) : null
  }

  function listSessionsForBot(botId) {
    return db.prepare('SELECT body FROM bot_node_sessions WHERE bot_id=? ORDER BY updated DESC')
      .all(checkId(botId))
      .map(r => JSON.parse(r.body))
  }

  function bindSession({ sessionId, botId, nodeId, source = 'dsh' }) {
    const sid = checkId(sessionId)
    const bid = checkId(botId)
    const nid = checkId(nodeId || bid)
    if (!getNode(bid)) registerNode({ botId: bid, displayName: bid })
    const now = Date.now()
    const existing = getSession(sid)
    if (existing && existing.botId !== bid) {
      throw problem('会话已绑定到其他 Bot 节点', 409)
    }
    const record = existing
      ? { ...existing, nodeId: nid, source: sanitizeText(source || existing.source, 32) || 'dsh', updatedAt: now }
      : { sessionId: sid, botId: bid, nodeId: nid, source: sanitizeText(source, 32) || 'dsh', turns: [], createdAt: now, updatedAt: now }
    db.prepare(
      'INSERT INTO bot_node_sessions(session_id,bot_id,node_id,source,created,updated,body) VALUES(?,?,?,?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET updated=excluded.updated, body=excluded.body'
    ).run(record.sessionId, record.botId, record.nodeId, record.source, record.createdAt, record.updatedAt, JSON.stringify(record))
    if (!existing) updateNodeStats(bid, { sessions: 1 })
    return record
  }

  function recordTurn({ turnId, taskId = null, runId = null, sessionId, botId, status = 'completed', seq = 1, at = Date.now(), receipt = null }) {
    const tid = checkId(turnId || runId || `turn-${randomUUID().slice(0, 12)}`)
    const sid = checkId(sessionId)
    let session = getSession(sid)
    if (!session) {
      if (!botId) throw problem('记录回合需要 botId 或已绑定会话', 400)
      session = bindSession({ sessionId: sid, botId })
    }
    const bid = botId ? checkId(botId) : session.botId
    if (session.botId !== bid) throw problem('回合与会话所属 Bot 不一致', 409)

    const turn = {
      turnId: tid,
      taskId: taskId ? checkId(taskId) : null,
      runId: runId ? checkId(runId) : tid,
      sessionId: sid,
      botId: bid,
      status: sanitizeText(status, 32) || 'completed',
      seq: Number.isSafeInteger(seq) && seq >= 0 ? seq : 1,
      at: Number.isFinite(at) ? at : Date.now(),
      receipt: receipt && typeof receipt === 'object'
        ? { receiptId: sanitizeText(receipt.receiptId || receipt.id || '', 80), status: sanitizeText(receipt.status || status, 32) }
        : null,
    }
    const turns = [...(session.turns || []).filter(t => t.turnId !== tid), turn].slice(-MAX_TURNS_PER_SESSION)
    const now = Date.now()
    const nextSession = { ...session, turns, updatedAt: now }
    db.prepare('UPDATE bot_node_sessions SET updated=?, body=? WHERE session_id=?')
      .run(now, JSON.stringify(nextSession), sid)

    const delta = { turns: 1 }
    if (turn.status === 'completed' || turn.status === 'accepted') delta.successes = 1
    else if (turn.status === 'failed' || turn.status === 'rejected') delta.failures = 1
    updateNodeStats(bid, delta)
    return turn
  }

  function distillTrajectory({
    botId,
    sessionId = null,
    turnId = null,
    taskId = null,
    domain,
    pattern = '',
    steps = [],
    verifiedAcceptance = false,
    acceptedBy = null,
    executorId = null,
    confidence = 0.78,
    authorizedShare = false,
  }) {
    if (verifiedAcceptance !== true) {
      throw problem('未通过独立验收，无法蒸馏专家记忆', 409)
    }
    if (acceptedBy && executorId && acceptedBy === executorId) {
      throw problem('执行者不能自验收，无法蒸馏专家记忆', 403)
    }
    const bid = checkId(botId)
    const dom = normalizeDomain(domain)
    const distilledSteps = sanitizeSteps(steps)
    if (distilledSteps.length === 0) {
      throw problem('缺少可蒸馏的有效轨迹步骤', 400)
    }
    let node = getNode(bid)
    if (!node) node = registerNode({ botId: bid, domains: [dom] })
    if (!node.domains.includes(dom)) {
      node = updateNode(bid, { domains: [...node.domains, dom] })
    }
    const now = Date.now()
    const memId = `mem-${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const clampedConf = Math.max(0.1, Math.min(0.99, Number.isFinite(confidence) ? confidence : 0.78))
    const memory = {
      memoryId: memId,
      botId: bid,
      sessionId: sessionId ? checkId(sessionId) : null,
      turnId: turnId ? checkId(turnId) : null,
      taskId: taskId ? checkId(taskId) : null,
      domain: dom,
      pattern: sanitizeText(pattern || distilledSteps[0], 160),
      distilledSteps,
      confidence: clampedConf,
      usageCount: 0,
      authorizedShare: Boolean(authorizedShare),
      sharedFrom: null,
      createdAt: now,
      updatedAt: now,
    }
    db.prepare(
      'INSERT INTO bot_memories(id,bot_id,domain,authorized,created,updated,body) VALUES(?,?,?,?,?,?,?)'
    ).run(memory.memoryId, memory.botId, memory.domain, memory.authorizedShare ? 1 : 0, now, now, JSON.stringify(memory))

    ledger.recordStreamEvent('network', bid, 'network.memory.distilled', {
      memoryId: memory.memoryId,
      botId: bid,
      domain: dom,
      confidence: memory.confidence,
      authorizedShare: memory.authorizedShare,
      stepCount: distilledSteps.length,
      at: now,
    })
    return memory
  }

  function getMemory(memoryId) {
    const row = db.prepare('SELECT body FROM bot_memories WHERE id=?').get(checkId(memoryId))
    return row ? JSON.parse(row.body) : null
  }

  function findMemories({ botId = null, domain = null, pattern = '', authorizedOnly = false, limit = 50 } = {}) {
    const clauses = []
    const params = []
    if (botId) { clauses.push('bot_id=?'); params.push(checkId(botId)) }
    if (domain) { clauses.push('domain=?'); params.push(normalizeDomain(domain)) }
    if (authorizedOnly) { clauses.push('authorized=1') }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    const cap = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 200) : 50
    const rows = db.prepare(`SELECT body FROM bot_memories ${where} ORDER BY updated DESC LIMIT ?`).all(...params, cap)
    const items = rows.map(r => JSON.parse(r.body))
    if (!pattern) return items
    return items
      .map(m => ({ m, score: patternSimilarity(pattern, `${m.pattern} ${m.distilledSteps.join(' ')}`) + m.confidence * 0.5 }))
      .sort((a, b) => b.score - a.score)
      .map(x => x.m)
  }

  function scoreBotForDomain(node, dom, pattern = '') {
    if (!node || node.status === 'offline') return null
    const mems = findMemories({ botId: node.botId, domain: dom, pattern, limit: 10 })
    const hasDomain = node.domains.includes(dom)
    if (!hasDomain && mems.length === 0) return null
    const bestMem = mems[0] || null
    const total = (node.stats?.successes || 0) + (node.stats?.failures || 0)
    const successRate = total > 0 ? (node.stats.successes / total) : 0.6
    let score = hasDomain ? 0.45 : 0.25
    score += successRate * 0.2
    if (bestMem) {
      const sim = pattern ? patternSimilarity(pattern, `${bestMem.pattern} ${bestMem.distilledSteps.join(' ')}`) : 0.5
      score += bestMem.confidence * 0.35 + Math.min(0.15, bestMem.usageCount * 0.02) + sim * 0.15
    }
    return { bot: node, memory: bestMem, score: Number(Math.min(1, score).toFixed(4)), reused: Boolean(bestMem) }
  }

  function matchExpert({ domain, pattern = '', excludeBots = [], preferredBotId = null } = {}) {
    const dom = normalizeDomain(domain)
    const excluded = new Set(excludeBots)
    if (preferredBotId && !excluded.has(preferredBotId)) {
      const node = getNode(preferredBotId)
      const hit = scoreBotForDomain(node, dom, pattern)
      if (hit) return hit
    }
    let best = null
    for (const node of listNodes()) {
      if (excluded.has(node.botId)) continue
      const hit = scoreBotForDomain(node, dom, pattern)
      if (!hit) continue
      if (!best || hit.score > best.score) best = hit
    }
    return best
  }

  function reuseExpert({ domain, pattern = '', botId = null, memoryId = null } = {}) {
    let mem = null
    let bot = null
    if (memoryId) {
      mem = getMemory(memoryId)
      if (!mem) throw problem('未找到指定专家记忆', 404)
      bot = getNode(mem.botId)
    } else {
      const matched = matchExpert({ domain, pattern, preferredBotId: botId })
      if (!matched) return null
      bot = matched.bot
      mem = matched.memory
    }
    if (!bot) return null
    const now = Date.now()
    if (mem) {
      const updatedMem = {
        ...mem,
        usageCount: (mem.usageCount || 0) + 1,
        confidence: Number(Math.min(0.99, mem.confidence + 0.015).toFixed(4)),
        updatedAt: now,
      }
      db.prepare('UPDATE bot_memories SET updated=?, body=? WHERE id=?')
        .run(now, JSON.stringify(updatedMem), updatedMem.memoryId)
      mem = updatedMem
      bot = updateNodeStats(bot.botId, { reuseCount: 1 })
    }
    return { bot, memory: mem, reused: Boolean(mem) }
  }

  function exportSharedMemories({ domain = null, botId = null, limit = 50 } = {}) {
    const items = findMemories({ botId, domain, authorizedOnly: true, limit })
    return items
      .filter(m => m.authorizedShare === true)
      .map(m => sanitizeMemory(m, { includeSteps: true }))
  }

  function importSharedMemory({ targetBotId, memory, sourceBotId = null }) {
    if (!memory || memory.authorizedShare !== true) {
      throw problem('该记忆未授权共享', 403)
    }
    const tid = checkId(targetBotId)
    const dom = normalizeDomain(memory.domain)
    const steps = sanitizeSteps(memory.distilledSteps)
    if (steps.length === 0) throw problem('共享记忆缺少有效步骤', 400)
    let node = getNode(tid)
    if (!node) node = registerNode({ botId: tid, domains: [dom] })
    if (!node.domains.includes(dom)) node = updateNode(tid, { domains: [...node.domains, dom] })
    const now = Date.now()
    const memId = `mem-${randomUUID().replace(/-/g, '').slice(0, 16)}`
    const imported = {
      memoryId: memId,
      botId: tid,
      sessionId: null,
      turnId: null,
      taskId: null,
      domain: dom,
      pattern: sanitizeText(memory.pattern || steps[0], 160),
      distilledSteps: steps,
      confidence: Number(Math.max(0.2, Math.min(0.85, (memory.confidence || 0.7) * 0.9)).toFixed(4)),
      usageCount: 0,
      authorizedShare: false,
      sharedFrom: sourceBotId ? checkId(sourceBotId) : (memory.botId ? checkId(memory.botId) : null),
      createdAt: now,
      updatedAt: now,
    }
    db.prepare(
      'INSERT INTO bot_memories(id,bot_id,domain,authorized,created,updated,body) VALUES(?,?,?,?,?,?,?)'
    ).run(imported.memoryId, imported.botId, imported.domain, 0, now, now, JSON.stringify(imported))
    return imported
  }

  function memoryCountsByBot() {
    const rows = db.prepare('SELECT bot_id, COUNT(*) AS total, SUM(authorized) AS shared FROM bot_memories GROUP BY bot_id').all()
    const map = new Map()
    for (const r of rows) map.set(r.bot_id, { total: Number(r.total || 0), shared: Number(r.shared || 0) })
    return map
  }

  return {
    registerNode,
    getNode,
    updateNode,
    updateNodeStats,
    listNodes,
    bindSession,
    getSession,
    getSessionBot,
    listSessionsForBot,
    recordTurn,
    distillTrajectory,
    getMemory,
    findMemories,
    scoreBotForDomain,
    matchExpert,
    reuseExpert,
    exportSharedMemories,
    importSharedMemory,
    memoryCountsByBot,
  }
}
