import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { Ledger } from '../botgo/store.mjs'
import {
  buildTakeoverUrl,
  createPeerAdapter,
  peerProtocol,
  peerProtocolV2,
} from '../botgo/peer-contract.mjs'
import { runPeer } from '../botgo/peer.mjs'
import { parseStartOptions, runStart } from '../botgo/start.mjs'

const SECRET_TOKEN = 'sk-secret-token-99887766'
const SECRET_BEARER = 'Bearer super_secret_jwt_payload'
const SECRET_PATH = '/Users/private/secrets/vault.env'
const PRIVATE_DRAFT = 'PRIVATE_DRAFT_DO_NOT_LEAK'
const MAILBOX_BODY = 'CONFIDENTIAL_MAILBOX_BODY_CONTENT'

function makeFixture(t, { withNetwork = true, origin = 'http://127.0.0.1:18791' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'botgo-peernode-plaza-'))
  const ledger = new Ledger(root)
  t.after(() => {
    ledger.close()
    rmSync(root, { recursive: true, force: true })
  })

  const teamTasks = [
    {
      taskId: 'team-1',
      title: 'PRIVATE_TEAM_TITLE',
      status: 'running',
      dependsOn: [],
      assigneeId: 'bot-alpha',
      acceptorId: null,
      priority: 2,
      retries: 1,
      maxRetries: 3,
      version: 2,
      result: { draft: PRIVATE_DRAFT, token: SECRET_TOKEN },
      acceptanceNote: 'PRIVATE_NOTE',
      createdAt: 1700000001000,
      updatedAt: 1700000002000,
    },
    {
      taskId: 'team-2',
      title: 'PRIVATE_TEAM_TITLE_2',
      status: 'pending',
      dependsOn: ['team-1'],
      assigneeId: 'bot-beta',
      acceptorId: 'bot-lead',
      priority: 1,
      retries: 0,
      maxRetries: 3,
      version: 1,
      createdAt: 1700000003000,
      updatedAt: 1700000004000,
    },
  ]

  const mailboxItems = [
    { id: 'm-1', from: 'bot-alpha', to: 'bot-beta', state: 'pending', body: MAILBOX_BODY, payload: { secret: SECRET_TOKEN } },
    { id: 'm-2', from: 'bot-beta', to: 'bot-alpha', state: 'delivered', body: MAILBOX_BODY },
    { id: 'm-3', from: 'bot-lead', to: 'bot-alpha', state: 'acked', body: MAILBOX_BODY },
  ]

  const network = withNetwork ? {
    getNode(botId) {
      return {
        botId,
        displayName: 'PaymentGo DSH Bot',
        runtime: 'dsh',
        status: 'online',
        domains: ['paymentgo', 'finance.ops', 'bad domain with spaces'],
        capabilities: {
          skills: ['browser-takeover', 'report-sync'],
          tools: ['paymentgo_report', 'paymentgo_inspect'],
          topics: ['checkout', 'reconciliation'],
        },
        stats: { sessions: 4, turns: 19, successes: 17, failures: 1, reuseCount: 6 },
        memoryCount: 5,
        sharedMemoryCount: 2,
        updatedAt: 1700000010000,
        secretField: SECRET_TOKEN,
        localPath: SECRET_PATH,
      }
    },
    plazaSummary() {
      return {
        bots: [this.getNode('node-a')],
        edges: [
          {
            fromBot: 'node-a',
            toBot: 'bot-beta',
            domain: 'paymentgo',
            weight: 0.92,
            successCount: 12,
            failCount: 1,
            avgLatencyMs: 140,
            updatedAt: 1700000010000,
            internalPrompt: PRIVATE_DRAFT,
          },
        ],
        stats: {
          botCount: 2,
          onlineBots: 2,
          edgeCount: 1,
          memoryCount: 5,
          sharedMemoryCount: 2,
          totalRoutes: 9,
          foundRoutes: 8,
          avgHops: 1.5,
          reuseCount: 6,
        },
      }
    },
    route({ domain, fromBot, maxHops, visited }) {
      return {
        routeId: 'route-42',
        domain,
        fromBot,
        matchedBot: 'bot-beta',
        targetBot: 'bot-beta',
        found: true,
        path: [fromBot, 'bot-relay', 'bot-beta'],
        hops: Math.min(2, maxHops),
        confidence: 0.89,
        referredBy: 'bot-relay',
        usedMemoryId: 'mem-shared-1',
        expertReused: true,
        latencyMs: 35,
        candidates: [
          { botId: 'bot-beta', score: 0.89, hops: 2, referredBy: 'bot-relay', rawPrompt: PRIVATE_DRAFT },
        ],
        visitedSnapshot: visited,
        secretLeak: SECRET_TOKEN,
      }
    },
    exportSharedMemories() {
      return [
        {
          memoryId: 'mem-shared-1',
          botId: 'node-a',
          domain: 'paymentgo',
          pattern: `Retry checkout sync using ${SECRET_TOKEN} from ${SECRET_PATH}`,
          confidence: 0.91,
          usageCount: 4,
          authorizedShare: true,
          stepCount: 2,
          distilledSteps: [
            `Check header ${SECRET_BEARER} before handoff`,
            'Verify pageId matches before submit',
          ],
          rawDraft: PRIVATE_DRAFT,
          updatedAt: 1700000020000,
        },
        {
          memoryId: 'mem-private-2',
          botId: 'node-a',
          domain: 'paymentgo',
          pattern: PRIVATE_DRAFT,
          confidence: 0.99,
          usageCount: 1,
          authorizedShare: false,
          distilledSteps: [PRIVATE_DRAFT],
          updatedAt: 1700000020000,
        },
      ]
    },
  } : undefined

  const hub = {
    origin,
    create: x => ledger.create(x),
    get: id => ledger.get(id),
    list: () => ledger.list(),
    events: (...args) => ledger.events(...args),
    streamEvents: (...args) => ledger.streamEvents(...args),
    subscribeStream: fn => ledger.subscribeStream(fn),
    ack: (...args) => ledger.ack(...args),
    cancel(id, runId) {
      const task = ledger.get(id)
      assert.equal(task.runId, runId)
      return ledger.closeRun(task, 'cancelled', '已取消')
    },
    team: {
      list: () => teamTasks,
      stats: () => ({
        total: 2,
        pending: 1,
        ready: 0,
        running: 1,
        awaiting_acceptance: 0,
        accepted: 0,
        rejected: 0,
        failed: 0,
        interrupted: 0,
        activeCount: 1,
        maxConcurrency: 4,
        maxRetries: 3,
      }),
      snapshot: () => ({ tasks: teamTasks, mailbox: mailboxItems }),
    },
    mailbox: {
      list: () => mailboxItems,
    },
    ...(network ? { network } : {}),
  }

  const adapter = createPeerAdapter(hub, { nodeId: 'node-a', origin })
  return { root, ledger, hub, adapter, call: msg => adapter.request(msg) }
}

test('botgo.peer/1 backward compatibility remains intact alongside v2 extensions', async t => {
  const f = makeFixture(t)
  const submit = await f.call({
    protocol: peerProtocol,
    op: 'submit',
    nodeId: 'node-a',
    taskId: 't-v1',
    runId: 'r-v1',
    sessionId: 's-v1',
    kind: 'report',
  })
  assert.equal(submit.ok, true)
  assert.equal(submit.protocol, peerProtocol)
  assert.equal(submit.task.status, 'queued')

  // v1 still rejects v2 protocol tag on v1 ops
  const badProto = await f.call({
    protocol: peerProtocolV2,
    op: 'status',
    nodeId: 'node-a',
    taskId: 't-v1',
    runId: 'r-v1',
    sessionId: 's-v1',
  })
  assert.equal(badProto.ok, false)
  assert.equal(badProto.error, 'INVALID_MESSAGE')
})

test('node_card returns persistent sanitized Bot identity, capabilities, and takeover URL', async t => {
  const f = makeFixture(t)
  const created = f.ledger.create({
    taskId: 't-wait',
    runId: 'r-wait',
    sessionId: 's-wait',
    nodeId: 'node-a',
    source: 'peernode',
    kind: 'browser',
  })
  f.ledger.write(created.task, 'waiting_human', PRIVATE_DRAFT, { status: 'waiting_human' })

  const res = await f.call({ protocol: peerProtocolV2, op: 'node_card', nodeId: 'node-a' })
  assert.equal(res.ok, true)
  assert.equal(res.protocol, peerProtocolV2)
  assert.equal(res.nodeCard.botId, 'node-a')
  assert.equal(res.nodeCard.runtime, 'dsh')
  assert.equal(res.nodeCard.status, 'online')
  assert.deepEqual(res.nodeCard.domains, ['paymentgo', 'finance.ops'])
  assert.deepEqual(res.nodeCard.capabilities.tools, ['paymentgo_report', 'paymentgo_inspect'])
  assert.equal(res.nodeCard.stats.activeTasks, 1)
  assert.equal(res.nodeCard.stats.waitingHuman, 1)
  assert.equal(res.nodeCard.takeoverUrl, 'http://127.0.0.1:18791/takeover')

  const serialized = JSON.stringify(res)
  assert.equal(serialized.includes(SECRET_TOKEN), false)
  assert.equal(serialized.includes(SECRET_PATH), false)
  assert.equal(serialized.includes(PRIVATE_DRAFT), false)

  // Rejects unknown fields or wrong nodeId
  assert.equal((await f.call({ op: 'node_card', nodeId: 'node-b' })).error, 'INVALID_MESSAGE')
  assert.equal((await f.call({ op: 'node_card', prompt: 'x' })).error, 'INVALID_MESSAGE')
})

test('plaza_snapshot projects tasks, waiting_human takeover links, team DAG, mailbox counts, and network without leaking secrets', async t => {
  const f = makeFixture(t)
  const created = f.ledger.create({
    taskId: 't-takeover',
    runId: 'r-takeover',
    sessionId: 's-takeover',
    nodeId: 'node-a',
    source: 'peernode',
    kind: 'browser',
  })
  f.ledger.write(created.task, 'waiting_human', PRIVATE_DRAFT, { status: 'waiting_human' })

  const res = await f.call({ protocol: peerProtocolV2, op: 'plaza_snapshot' })
  assert.equal(res.ok, true)
  assert.equal(res.protocol, peerProtocolV2)
  const { snapshot } = res
  assert.equal(snapshot.tasks.length, 1)
  assert.equal(snapshot.waitingHuman.length, 1)
  assert.equal(
    snapshot.waitingHuman[0].takeoverUrl,
    buildTakeoverUrl('http://127.0.0.1:18791', 't-takeover', 'r-takeover'),
  )
  assert.equal(snapshot.team.summary.total, 2)
  assert.equal(snapshot.team.summary.running, 1)
  assert.equal(snapshot.team.dag.length, 2)
  assert.deepEqual(snapshot.team.dag[1].dependsOn, ['team-1'])
  assert.deepEqual(snapshot.mailbox, { total: 3, pending: 1, delivered: 1, acked: 1 })
  assert.equal(snapshot.network.bots.length, 1)
  assert.equal(snapshot.network.edges.length, 1)
  assert.ok(snapshot.seq >= 2)

  const serialized = JSON.stringify(res)
  for (const forbidden of [SECRET_TOKEN, SECRET_PATH, PRIVATE_DRAFT, MAILBOX_BODY, 'PRIVATE_TEAM_TITLE', 'PRIVATE_NOTE']) {
    assert.equal(serialized.includes(forbidden), false, `leaked ${forbidden}`)
  }
})

test('plaza_events pages incremental sanitized stream events and attaches takeoverUrl on waiting_human', async t => {
  const f = makeFixture(t)
  const created = f.ledger.create({
    taskId: 't-ev',
    runId: 'r-ev',
    sessionId: 's-ev',
    nodeId: 'node-a',
    source: 'peernode',
    kind: 'browser',
  })
  f.ledger.write(created.task, 'waiting_human', PRIVATE_DRAFT, { status: 'waiting_human' })
  f.ledger.recordStreamEvent('team', 'team-1', 'team.task.started', {
    taskId: 'team-1',
    status: 'running',
    secret: SECRET_TOKEN,
    body: MAILBOX_BODY,
  })

  const page1 = await f.call({ protocol: peerProtocolV2, op: 'plaza_events', after: 0, limit: 2 })
  assert.equal(page1.ok, true)
  assert.equal(page1.events.length, 2)
  assert.equal(page1.hasMore, true)
  assert.equal(page1.events[1].type, 'waiting_human')
  assert.equal(
    page1.events[1].takeoverUrl,
    'http://127.0.0.1:18791/takeover?taskId=t-ev&runId=r-ev&mode=takeover',
  )

  const page2 = await f.call({ protocol: peerProtocolV2, op: 'plaza_events', after: page1.nextAfter, limit: 10 })
  assert.equal(page2.ok, true)
  assert.equal(page2.hasMore, false)
  assert.equal(page2.events.length, 1)
  assert.equal(page2.events[0].type, 'team.task.started')
  assert.equal(page2.events[0].detail, '团队任务执行中')

  const serialized = JSON.stringify({ page1, page2 })
  for (const forbidden of [SECRET_TOKEN, PRIVATE_DRAFT, MAILBOX_BODY]) {
    assert.equal(serialized.includes(forbidden), false)
  }
})

test('route_refer and share_memory enforce validation, authorizedShare gate, and secret redaction', async t => {
  const f = makeFixture(t)
  const routeRes = await f.call({
    protocol: peerProtocolV2,
    op: 'route_refer',
    domain: 'paymentgo',
    fromBot: 'node-a',
    maxHops: 3,
    visited: ['node-a'],
  })
  assert.equal(routeRes.ok, true)
  assert.equal(routeRes.route.found, true)
  assert.equal(routeRes.route.matchedBot, 'bot-beta')
  assert.deepEqual(routeRes.route.path, ['node-a', 'bot-relay', 'bot-beta'])
  assert.equal(routeRes.route.hops, 2)
  assert.equal(JSON.stringify(routeRes).includes(SECRET_TOKEN), false)
  assert.equal(JSON.stringify(routeRes).includes(PRIVATE_DRAFT), false)

  // Rejects invalid maxHops or unknown fields
  assert.equal((await f.call({ op: 'route_refer', domain: 'paymentgo', maxHops: 9 })).error, 'INVALID_MESSAGE')
  assert.equal((await f.call({ op: 'route_refer', domain: 'bad domain!' })).error, 'INVALID_MESSAGE')

  const memRes = await f.call({ protocol: peerProtocolV2, op: 'share_memory', domain: 'paymentgo', limit: 10 })
  assert.equal(memRes.ok, true)
  assert.equal(memRes.count, 1)
  assert.equal(memRes.memories[0].memoryId, 'mem-shared-1')
  assert.equal(memRes.memories[0].authorizedShare, true)
  assert.ok(memRes.memories[0].pattern.includes('[redacted]'))
  const memText = JSON.stringify(memRes)
  for (const forbidden of [SECRET_TOKEN, SECRET_BEARER, SECRET_PATH, PRIVATE_DRAFT, 'mem-private-2']) {
    assert.equal(memText.includes(forbidden), false, `leaked ${forbidden}`)
  }

  // Graceful fallback when hub.network is unavailable
  const noNet = makeFixture(t, { withNetwork: false })
  const fallbackRoute = await noNet.call({ op: 'route_refer', domain: 'paymentgo' })
  assert.equal(fallbackRoute.ok, true)
  assert.equal(fallbackRoute.route.found, false)
  const fallbackMem = await noNet.call({ op: 'share_memory' })
  assert.equal(fallbackMem.ok, true)
  assert.deepEqual(fallbackMem.memories, [])
})

test('peer.mjs --stream and stdin subscribe push live NDJSON plaza snapshots and events', async t => {
  const f = makeFixture(t)
  const lines = []
  const output = new Writable({
    write(chunk, _enc, cb) {
      for (const raw of chunk.toString('utf8').split('\n').filter(Boolean)) {
        lines.push(JSON.parse(raw))
      }
      cb()
    },
  })

  // Schedule a live event shortly after stream starts
  setTimeout(() => {
    const created = f.ledger.create({
      taskId: 't-live',
      runId: 'r-live',
      sessionId: 's-live',
      nodeId: 'node-a',
      source: 'peernode',
      kind: 'browser',
    })
    f.ledger.write(created.task, 'waiting_human', PRIVATE_DRAFT, { status: 'waiting_human' })
  }, 40)

  const code = await runPeer({
    argv: ['--node', 'node-a', '--profile', f.root, '--stream', '--interval', '25'],
    input: Readable.from([]),
    output,
    defaultProfile: () => f.root,
    control: (_profile, { message }) => f.call(message),
    maxEvents: 2,
  })
  assert.equal(code, 0)
  assert.equal(lines.length, 3)
  assert.equal(lines[0].type, 'plaza_snapshot')
  assert.equal(lines[0].stream, true)
  assert.equal(lines[1].type, 'plaza_event')
  assert.equal(lines[1].event.type, 'queued')
  assert.equal(lines[2].type, 'plaza_event')
  assert.equal(lines[2].event.type, 'waiting_human')
  assert.equal(
    lines[2].event.takeoverUrl,
    'http://127.0.0.1:18791/takeover?taskId=t-live&runId=r-live&mode=takeover',
  )
  assert.equal(JSON.stringify(lines).includes(PRIVATE_DRAFT), false)

  // Stdin subscribe command + v2 single-shot node_card in one headless stdio session
  const subLines = []
  const subOut = new Writable({
    write(chunk, _enc, cb) {
      for (const raw of chunk.toString('utf8').split('\n').filter(Boolean)) {
        subLines.push(JSON.parse(raw))
      }
      cb()
    },
  })
  const subCode = await runPeer({
    argv: ['--node', 'node-a', '--profile', f.root],
    input: Readable.from([
      JSON.stringify({ protocol: peerProtocolV2, op: 'node_card', nodeId: 'node-a' }) + '\n',
      JSON.stringify({ protocol: peerProtocolV2, op: 'subscribe', after: 0, includeSnapshot: false, maxEvents: 2, intervalMs: 25 }) + '\n',
    ]),
    output: subOut,
    defaultProfile: () => f.root,
    control: (_profile, { message }) => f.call(message),
  })
  assert.equal(subCode, 0)
  assert.equal(subLines.length, 3)
  assert.equal(subLines[0].nodeCard.botId, 'node-a')
  assert.equal(subLines[1].type, 'plaza_event')
  assert.equal(subLines[2].type, 'plaza_event')
})

test('start.mjs --headless and --runtime-only start cleanly without opening browser and emit JSON status', async () => {
  const headlessOpts = parseStartOptions(['--headless', '--profile', '/tmp/botgo-headless'])
  assert.equal(headlessOpts.headless, true)
  assert.equal(headlessOpts.noOpen, true)
  assert.equal(headlessOpts.json, true)

  const aliasOpts = parseStartOptions(['--runtime-only', '--profile', '/tmp/botgo-headless'])
  assert.equal(aliasOpts.headless, true)
  assert.equal(aliasOpts.noOpen, true)
  assert.equal(aliasOpts.json, true)

  let browserOpened = false
  let spawned = false
  let pollCount = 0
  const logs = []

  const result = await runStart(aliasOpts, {
    skipUmask: true,
    profileRoot: p => p,
    wait: async () => {},
    openUrl: async () => { browserOpened = true },
    spawn: () => {
      spawned = true
      return { unref() {} }
    },
    control: async (_path, { op }) => {
      assert.equal(op, 'status')
      pollCount++
      if (pollCount === 1) return null
      return {
        ok: true,
        service: 'botgo',
        origin: 'http://127.0.0.1:19888',
        dsh: { ready: true },
      }
    },
    log: line => logs.push(line),
  })

  assert.equal(spawned, true)
  assert.equal(browserOpened, false)
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'headless')
  assert.equal(result.origin, 'http://127.0.0.1:19888')
  assert.equal(result.takeoverBaseUrl, 'http://127.0.0.1:19888/takeover')
  assert.equal(result.protocol, peerProtocolV2)
  assert.equal(logs.length, 1)
  assert.deepEqual(JSON.parse(logs[0]), result)

  // --status --headless when stopped returns machine-readable JSON
  const stoppedLogs = []
  const stoppedRes = await runStart(
    parseStartOptions(['--headless', '--status', '--profile', '/tmp/botgo-headless']),
    {
      skipUmask: true,
      control: async () => null,
      log: line => stoppedLogs.push(line),
    },
  )
  assert.equal(stoppedRes.ok, false)
  assert.equal(stoppedRes.running, false)
  assert.equal(stoppedRes.mode, 'headless')
  assert.deepEqual(JSON.parse(stoppedLogs[0]), stoppedRes)
})
