import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Ledger } from '../botgo/store.mjs'
import { createBotNetwork, MAX_REFERRAL_HOPS } from '../botgo/network/index.mjs'

function makeTempRoot(prefix = 'botgo-net-') {
  return mkdtempSync(join(tmpdir(), prefix))
}

test('single SQLite persistence for Bot nodes, sessions, turns, memories, edges, and routing logs', () => {
  const root = makeTempRoot()
  try {
    let ledger = new Ledger(root)
    let net = createBotNetwork({ ledger })

    const node = net.registerNode({
      botId: 'bot-payments',
      displayName: 'Payments Specialist',
      domains: ['payments', 'billing'],
      capabilities: { skills: ['checkout'], tools: ['stripe-check'], topics: ['refunds'] },
    })
    assert.equal(node.botId, 'bot-payments')
    assert.deepEqual(node.domains, ['payments', 'billing'])

    const sess = net.bindSession({ sessionId: 'sess-001', botId: 'bot-payments', nodeId: 'node-main', source: 'peernode' })
    assert.equal(sess.botId, 'bot-payments')
    assert.throws(() => net.bindSession({ sessionId: 'sess-001', botId: 'bot-other' }), /已绑定/)

    const turn = net.recordTurn({
      turnId: 'turn-001',
      taskId: 'task-001',
      runId: 'run-001',
      sessionId: 'sess-001',
      botId: 'bot-payments',
      status: 'completed',
      seq: 3,
      receipt: { receiptId: 'rcpt-1', status: 'completed' },
    })
    assert.equal(turn.turnId, 'turn-001')

    const mem = net.distillTrajectory({
      botId: 'bot-payments',
      sessionId: 'sess-001',
      turnId: 'turn-001',
      domain: 'payments',
      pattern: 'verify idempotent checkout retry',
      steps: ['check ledger state', 'confirm single submit receipt'],
      verifiedAcceptance: true,
      acceptedBy: 'bot-auditor',
      executorId: 'bot-payments',
      authorizedShare: true,
    })
    assert.ok(mem.memoryId.startsWith('mem-'))

    net.registerNode({ botId: 'bot-entry', displayName: 'Gateway', domains: ['routing'] })
    net.setEdge({ fromBot: 'bot-entry', toBot: 'bot-payments', domain: 'payments', weight: 0.72 })
    const route = net.route({ fromBot: 'bot-entry', domain: 'payments', pattern: 'checkout retry', recordReuse: true })
    assert.equal(route.found, true)
    assert.equal(route.matchedBot, 'bot-payments')
    assert.equal(route.expertReused, true)

    ledger.close()

    // Ensure single SQLite DB (no second .sqlite file created)
    const sqliteFiles = readdirSync(root).filter(f => f.endsWith('.sqlite'))
    assert.deepEqual(sqliteFiles, ['botgo.sqlite'])

    // Reopen and verify persistence
    ledger = new Ledger(root)
    net = createBotNetwork({ ledger })
    const reloaded = net.getNode('bot-payments')
    assert.equal(reloaded.displayName, 'Payments Specialist')
    assert.equal(reloaded.stats.sessions, 1)
    assert.equal(reloaded.stats.turns, 1)
    assert.equal(reloaded.stats.reuseCount, 1)
    assert.equal(net.getSessionBot('sess-001')?.botId, 'bot-payments')
    assert.equal(net.getEdge('bot-entry', 'bot-payments', 'payments')?.weight, 0.72)
    assert.equal(net.listRoutingLogs({ domain: 'payments' }).length, 1)
    ledger.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('node plasticity: verified acceptance gate, expert reuse, and authorized sanitized sharing', () => {
  const root = makeTempRoot()
  try {
    const ledger = new Ledger(root)
    const net = createBotNetwork({ ledger })

    net.registerNode({ botId: 'bot-sec', displayName: 'SecBot', domains: ['security'] })
    net.registerNode({ botId: 'bot-peer', displayName: 'PeerBot', domains: ['general'] })

    // Reject unverified distillation
    assert.throws(() => net.distillTrajectory({
      botId: 'bot-sec',
      domain: 'security',
      steps: ['rotate keys'],
      verifiedAcceptance: false,
    }), /未通过独立验收/)

    // Reject self-acceptance distillation
    assert.throws(() => net.distillTrajectory({
      botId: 'bot-sec',
      domain: 'security',
      steps: ['rotate keys'],
      verifiedAcceptance: true,
      acceptedBy: 'bot-sec',
      executorId: 'bot-sec',
    }), /不能自验收/)

    // Private memory (authorizedShare: false)
    const priv = net.distillTrajectory({
      botId: 'bot-sec',
      domain: 'security',
      pattern: 'private draft audit',
      steps: ['internal draft secret=myPrivateToken123 at /Users/alice/secrets.env'],
      verifiedAcceptance: true,
      acceptedBy: 'bot-reviewer',
      executorId: 'bot-sec',
      authorizedShare: false,
    })
    assert.equal(priv.authorizedShare, false)

    // Authorized shared memory with secrets & paths that must be sanitized
    const pub = net.distillTrajectory({
      botId: 'bot-sec',
      domain: 'security',
      pattern: 'verify CSP headers with api_key=sk-1234567890abcdef',
      steps: [
        'Inspect Bearer eyJhbGciOiJIUzI1NiJ9.payload header',
        'Check config in /Users/apple/private/config.json',
      ],
      verifiedAcceptance: true,
      acceptedBy: 'bot-reviewer',
      executorId: 'bot-sec',
      authorizedShare: true,
    })

    const shared = net.exportSharedMemories({ domain: 'security' })
    assert.equal(shared.length, 1)
    assert.equal(shared[0].memoryId, pub.memoryId)
    assert.equal(shared[0].authorizedShare, true)
    assert.ok(!JSON.stringify(shared).includes('sk-1234567890abcdef'))
    assert.ok(!JSON.stringify(shared).includes('eyJhbGciOiJIUzI1NiJ9'))
    assert.ok(!JSON.stringify(shared).includes('/Users/apple/private'))
    assert.ok(!JSON.stringify(shared).includes('myPrivateToken123'))

    // Plaza & state views must not leak private steps
    const state = net.state()
    const privView = state.memories.find(m => m.memoryId === priv.memoryId)
    assert.equal(privView.distilledSteps, undefined)
    const plaza = net.plazaSummary()
    assert.ok(!JSON.stringify(plaza).includes('myPrivateToken123'))

    // Unauthorized import rejected; authorized import succeeds
    assert.throws(() => net.importSharedMemory({ targetBotId: 'bot-peer', memory: priv }), /未授权共享/)
    const imported = net.importSharedMemory({ targetBotId: 'bot-peer', memory: shared[0], sourceBotId: 'bot-sec' })
    assert.equal(imported.botId, 'bot-peer')
    assert.equal(imported.sharedFrom, 'bot-sec')
    assert.equal(imported.authorizedShare, false)

    // Expert reuse increments usageCount
    const reused = net.reuseExpert({ domain: 'security', botId: 'bot-sec', memoryId: pub.memoryId })
    assert.equal(reused.reused, true)
    assert.equal(reused.memory.usageCount, 1)
    assert.equal(net.getNode('bot-sec').stats.reuseCount, 1)

    ledger.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('connection plasticity: outcome reinforcement/decay, cycle safety, maxHops<=6, no blind broadcast', () => {
  const root = makeTempRoot()
  try {
    const ledger = new Ledger(root)
    const net = createBotNetwork({ ledger })

    for (const id of ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'isolated-expert']) {
      net.registerNode({
        botId: id,
        displayName: id,
        domains: id === 'n3' || id === 'isolated-expert' ? ['sql'] : ['relay'],
      })
    }

    // Cycle n0 -> n1 -> n2 -> n0 plus path n2 -> n3 (expert)
    net.setEdge({ fromBot: 'n0', toBot: 'n1', domain: 'sql', weight: 0.6 })
    net.setEdge({ fromBot: 'n1', toBot: 'n2', domain: 'sql', weight: 0.6 })
    net.setEdge({ fromBot: 'n2', toBot: 'n0', domain: 'sql', weight: 0.95 }) // cycle back-edge
    net.setEdge({ fromBot: 'n2', toBot: 'n3', domain: 'sql', weight: 0.55 })

    // Multi-hop referral finds n3 without looping on n2 -> n0
    const res = net.route({ fromBot: 'n0', domain: 'sql' })
    assert.equal(res.found, true)
    assert.equal(res.matchedBot, 'n3')
    assert.deepEqual(res.path, ['n0', 'n1', 'n2', 'n3'])
    assert.equal(res.hops, 3)
    assert.equal(res.referredBy, 'n2')

    // Reinforce accepted multi-hop path -> strengthens edges & creates small-world shortcut n0 -> n3
    const beforeW = net.getEdge('n0', 'n1', 'sql').weight
    net.recordOutcome({ path: res.path, domain: 'sql', accepted: true, latencyMs: 220 })
    const afterW = net.getEdge('n0', 'n1', 'sql').weight
    assert.ok(afterW > beforeW, 'accepted outcome should reinforce weight')
    const shortcut = net.getEdge('n0', 'n3', 'sql')
    assert.ok(shortcut && shortcut.weight > 0.55, 'multi-hop success should reinforce direct small-world shortcut')

    // Subsequent route uses shortcut in 1 hop
    const fast = net.route({ fromBot: 'n0', domain: 'sql' })
    assert.equal(fast.matchedBot, 'n3')
    assert.equal(fast.hops, 1)

    // Decay on failure/rejection
    const preFail = net.getEdge('n0', 'n1', 'sql').weight
    net.recordOutcome({ fromBot: 'n0', toBot: 'n1', domain: 'sql', accepted: false, latencyMs: 1800 })
    const postFail = net.getEdge('n0', 'n1', 'sql').weight
    assert.ok(postFail < preFail, 'rejected/failed outcome should decay edge weight')
    assert.equal(net.getEdge('n0', 'n1', 'sql').failCount, 1)

    // Long chain n4 -> n5 -> n6 -> n7 -> n0 (plus isolated-expert has NO incoming edges)
    net.setEdge({ fromBot: 'n4', toBot: 'n5', domain: 'unknown-dom', weight: 0.5 })
    net.setEdge({ fromBot: 'n5', toBot: 'n6', domain: 'unknown-dom', weight: 0.5 })
    net.setEdge({ fromBot: 'n6', toBot: 'n7', domain: 'unknown-dom', weight: 0.5 })
    net.setEdge({ fromBot: 'n7', toBot: 'n0', domain: 'unknown-dom', weight: 0.5 })

    // Even if maxHops=20 is requested, hops are strictly capped at MAX_REFERRAL_HOPS (6)
    const capped = net.route({ fromBot: 'n4', domain: 'unknown-dom', maxHops: 20 })
    assert.equal(capped.found, false)
    assert.ok(capped.hops <= MAX_REFERRAL_HOPS)

    // No blind global broadcast: isolated-expert is not reachable from n4 for 'sql' without edges
    const noBroadcast = net.route({ fromBot: 'n4', domain: 'sql', visited: ['n0', 'n1', 'n2', 'n3'] })
    assert.equal(noBroadcast.found, false)
    assert.notEqual(noBroadcast.matchedBot, 'isolated-expert')

    ledger.close()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('100-task empirical learning benchmark: trained cohort outperforms cold-start baseline on unseen tasks', () => {
  const domains = [
    'payments', 'browser', 'sql', 'security', 'devops',
    'frontend', 'nlp', 'billing', 'compliance', 'analytics',
  ]
  const specialists = domains.map((dom, idx) => ({ botId: `spec-${idx}`, domain: dom }))
  const gateways = ['gateway-alpha', 'gateway-beta']

  function seedCohort(net) {
    for (const gw of gateways) {
      net.registerNode({ botId: gw, displayName: gw, domains: ['routing'] })
    }
    for (const s of specialists) {
      net.registerNode({ botId: s.botId, displayName: `Specialist ${s.domain}`, domains: [s.domain] })
    }
    // Sparse ring topology among specialists (no global mesh): spec-i -> spec-(i+1)
    for (let i = 0; i < specialists.length; i++) {
      const curr = specialists[i]
      const next = specialists[(i + 1) % specialists.length]
      net.setEdge({ fromBot: curr.botId, toBot: next.botId, domain: 'routing', weight: 0.35 })
    }
    // Gateways only know 1 entry point into the ring initially (distant specialists are >6 hops away)
    net.setEdge({ fromBot: 'gateway-alpha', toBot: 'spec-0', domain: 'routing', weight: 0.4 })
    net.setEdge({ fromBot: 'gateway-beta', toBot: 'spec-5', domain: 'routing', weight: 0.4 })
  }

  function evaluateCohort(net, unseenTasks) {
    let found = 0
    let accurate = 0
    let totalHops = 0
    let reused = 0
    let totalLatencyMs = 0

    for (const task of unseenTasks) {
      const res = net.route({
        fromBot: task.entryBot,
        domain: task.domain,
        pattern: task.pattern,
        maxHops: MAX_REFERRAL_HOPS,
        recordReuse: true,
      })
      if (res.found) found += 1
      if (res.matchedBot === task.expectedBot) accurate += 1
      totalHops += res.hops
      if (res.expertReused) reused += 1

      // Simulated end-to-end resolution latency (cold-start vs reused expert + hop overhead)
      if (res.matchedBot === task.expectedBot) {
        totalLatencyMs += (res.expertReused ? 320 : 1180) + res.hops * 160
      } else {
        totalLatencyMs += 2600
      }
    }
    const n = unseenTasks.length
    return {
      accuracy: Number((accurate / n).toFixed(4)),
      foundRate: Number((found / n).toFixed(4)),
      avgHops: Number((totalHops / n).toFixed(2)),
      reuseRate: Number((reused / n).toFixed(4)),
      avgLatencyMs: Number((totalLatencyMs / n).toFixed(1)),
    }
  }

  // Build 100 diverse multi-domain training tasks + 40 unseen held-out evaluation tasks
  const trainingTasks = []
  for (let i = 0; i < 100; i++) {
    const dIdx = i % domains.length
    const epoch = Math.floor(i / domains.length)
    const domain = domains[dIdx]
    trainingTasks.push({
      taskId: `train-${String(i + 1).padStart(3, '0')}`,
      entryBot: gateways[(i + epoch) % gateways.length],
      domain,
      expectedBot: `spec-${dIdx}`,
      pattern: `${domain} workflow pattern variant ${(i % 5) + 1}`,
      steps: [
        `validate ${domain} preconditions`,
        `execute ${domain} core step ${(i % 5) + 1}`,
        `verify ${domain} receipt`,
      ],
    })
  }

  const unseenTasks = []
  for (let i = 0; i < 40; i++) {
    const dIdx = i % domains.length
    const epoch = Math.floor(i / domains.length)
    const domain = domains[dIdx]
    unseenTasks.push({
      entryBot: gateways[(i + epoch + 1) % gateways.length],
      domain,
      expectedBot: `spec-${dIdx}`,
      pattern: `${domain} unseen production case ${i + 1}`,
    })
  }

  const trainedRoot = makeTempRoot('botgo-bench-trained-')
  const baselineRoot = makeTempRoot('botgo-bench-base-')
  try {
    const trainedLedger = new Ledger(trainedRoot)
    const trainedNet = createBotNetwork({ ledger: trainedLedger })
    seedCohort(trainedNet)

    // Train across 100 diverse multi-domain tasks
    for (const task of trainingTasks) {
      const attempt = trainedNet.route({
        fromBot: task.entryBot,
        domain: task.domain,
        pattern: task.pattern,
        maxHops: MAX_REFERRAL_HOPS,
      })

      if (attempt.found && attempt.matchedBot === task.expectedBot) {
        trainedNet.recordTaskOutcome({
          path: attempt.path,
          targetBot: attempt.matchedBot,
          domain: task.domain,
          accepted: true,
          latencyMs: 380 + attempt.hops * 120,
          taskId: task.taskId,
          pattern: task.pattern,
          steps: task.steps,
          acceptedBy: 'verifier-bot',
          executorId: attempt.matchedBot,
          authorizedShare: true,
        })
      } else {
        // Decay unhelpful path, then escalate to actual domain specialist & form acquaintance
        if (attempt.path.length >= 2) {
          trainedNet.recordOutcome({ path: attempt.path, domain: task.domain, accepted: false, latencyMs: 2200 })
        }
        trainedNet.recordTaskOutcome({
          fromBot: task.entryBot,
          targetBot: task.expectedBot,
          domain: task.domain,
          accepted: true,
          latencyMs: 620,
          taskId: task.taskId,
          pattern: task.pattern,
          steps: task.steps,
          acceptedBy: 'verifier-bot',
          executorId: task.expectedBot,
          authorizedShare: true,
        })
      }
    }

    // Unlearned cold-start baseline cohort
    const baseLedger = new Ledger(baselineRoot)
    const baseNet = createBotNetwork({ ledger: baseLedger })
    seedCohort(baseNet)

    const trainedMetrics = evaluateCohort(trainedNet, unseenTasks)
    const baselineMetrics = evaluateCohort(baseNet, unseenTasks)

    // Empirical assertions: trained network must beat cold-start baseline on every key metric
    assert.ok(
      trainedMetrics.accuracy > baselineMetrics.accuracy && trainedMetrics.accuracy >= 0.95,
      `Expected trained accuracy (${trainedMetrics.accuracy}) > baseline (${baselineMetrics.accuracy})`
    )
    assert.ok(
      trainedMetrics.avgHops < baselineMetrics.avgHops,
      `Expected trained avgHops (${trainedMetrics.avgHops}) < baseline (${baselineMetrics.avgHops})`
    )
    assert.ok(
      trainedMetrics.reuseRate > baselineMetrics.reuseRate && trainedMetrics.reuseRate >= 0.95,
      `Expected trained reuseRate (${trainedMetrics.reuseRate}) > baseline (${baselineMetrics.reuseRate})`
    )
    assert.ok(
      trainedMetrics.avgLatencyMs < baselineMetrics.avgLatencyMs,
      `Expected trained avgLatencyMs (${trainedMetrics.avgLatencyMs}) < baseline (${baselineMetrics.avgLatencyMs})`
    )

    // Verify plaza projection & stats reflect training
    const plaza = trainedNet.plazaSummary()
    assert.equal(plaza.stats.botCount, 12)
    assert.ok(plaza.stats.memoryCount >= 100)
    assert.ok(plaza.stats.reuseCount >= 38)

    console.log(
      `[100-task benchmark] trained=${JSON.stringify(trainedMetrics)} vs baseline=${JSON.stringify(baselineMetrics)}`
    )

    trainedLedger.close()
    baseLedger.close()
  } finally {
    rmSync(trainedRoot, { recursive: true, force: true })
    rmSync(baselineRoot, { recursive: true, force: true })
  }
})
