import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Ledger } from '../botgo/store.mjs'
import { serve } from '../botgo/server.mjs'
import {
  probeCapabilities,
  resolveWorkspacePath,
  createActivationTracker,
  dispatchAgentMessage,
  subscribeAgentEvents,
} from '../botgo/dsh/compat.mjs'
import { createMailbox } from '../botgo/team/mailbox.mjs'
import { createTeamScheduler } from '../botgo/team/scheduler.mjs'

function tempDir(t, prefix = 'botgo-team-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function makeFakeDsh() {
  let seq = 0
  return () => ({
    start: async () => ({ ready: true, status: 'ready', version: '0.4.0-alpha.1', plugins: [], tools: [], connectors: [] }),
    stop: async () => {},
    info: () => ({ ready: true, status: 'ready', version: '0.4.0-alpha.1', plugins: ['paymentgo'], tools: ['paymentgo_report'], connectors: [] }),
    open: async ({ panel }) => ({ opened: true, panel }),
    run: async ({ taskId, prompt }) => {
      seq += 4
      return {
        status: 'completed',
        dshSessionId: 'dsh-' + taskId,
        tool: 'paymentgo_report',
        reply: '模拟回执: ' + (prompt || 'ok'),
        receipt: { id: 'rcpt-' + seq, turn: 1, startSeq: seq - 3, callSeq: seq - 2, resultSeq: seq - 1, endSeq: seq },
      }
    },
  })
}

async function readSseEvents(url, { headers = {}, count = 1, timeoutMs = 4000 } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const events = []
  try {
    const res = await fetch(url, { headers, signal: controller.signal })
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/)
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (events.length < count) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let sep
      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        if (!block.trim() || block.startsWith(':')) continue
        let id = null, event = null, data = ''
        for (const line of block.split('\n')) {
          if (line.startsWith('id:')) id = line.slice(3).trim()
          else if (line.startsWith('event:')) event = line.slice(6).trim()
          else if (line.startsWith('data:')) data += line.slice(5).trim()
        }
        if (event || data) {
          events.push({ id: id != null ? Number(id) : null, event, data: data ? JSON.parse(data) : null })
          if (events.length >= count) break
        }
      }
    }
    controller.abort()
    await reader.cancel().catch(() => {})
    return events
  } finally {
    clearTimeout(timer)
  }
}

test('DSH compat layer probes 0.3 vs 0.4 surfaces, workspace paths, activations, messaging, and events', async () => {
  // DSH 0.3 surface
  const ctx03 = {
    workspace: { path: '/ws/v3' },
    subagents: { spawn: () => ({}) },
    on: (_ev, fn) => {
      ctx03._fn = fn
      return () => { ctx03._unsub = true }
    },
  }
  const agent03 = {
    session: { id: 's3' },
    sendMessage: msg => ({ sent: msg }),
  }
  const probe03 = probeCapabilities(ctx03, agent03)
  assert.equal(probe03.dshGeneration, '0.3')
  assert.equal(probe03.workspace.mode, 'workspace.path')
  assert.equal(probe03.subagents.mode, 'legacy')
  assert.equal(probe03.messaging.mode, 'sendMessage')
  assert.equal(probe03.events.mode, 'session/event')
  assert.equal(resolveWorkspacePath(ctx03, '/fallback'), '/ws/v3')

  const sent03 = dispatchAgentMessage(agent03, 'hello-v3')
  assert.equal(sent03.mode, 'sendMessage')
  assert.deepEqual(sent03.result, { sent: 'hello-v3' })

  const seen03 = []
  const sub03 = subscribeAgentEvents(agent03, ctx03, (s, e) => seen03.push({ s, e }))
  assert.equal(sub03.mode, 'session/event')
  ctx03._fn(agent03.session, { type: 'turn/start' })
  assert.equal(seen03.length, 1)
  sub03.dispose()
  assert.equal(ctx03._unsub, true)

  // DSH 0.4 surface
  let disposedCount = 0
  let ownDisposed = false
  const ctx04 = {
    get(name) {
      if (name === 'registry') return { environments: { active: { path: '/ws/v4-active' } } }
      if (name === 'subagents') {
        return {
          async startActivation(spec) {
            return { spec, async dispose() { disposedCount++ } }
          },
        }
      }
      return undefined
    },
    workspace: { path: '/ws/v3-ignored' },
  }
  const agent04 = {
    followup: msg => ({ followed: msg }),
    ownEvents(handler) {
      handler({ id: 's4' }, { type: 'tool/call' })
      return { dispose() { ownDisposed = true } }
    },
  }
  const probe04 = probeCapabilities(ctx04, agent04)
  assert.equal(probe04.dshGeneration, '0.4')
  assert.equal(probe04.workspace.mode, 'registry.environments')
  assert.equal(probe04.subagents.mode, 'startActivation')
  assert.equal(probe04.messaging.mode, 'followup')
  assert.equal(probe04.events.mode, 'ownEvents')
  assert.equal(resolveWorkspacePath(ctx04, '/fallback'), '/ws/v4-active')

  const sent04 = dispatchAgentMessage(agent04, 'hello-v4')
  assert.equal(sent04.mode, 'followup')
  assert.deepEqual(sent04.result, { followed: 'hello-v4' })

  const seen04 = []
  const sub04 = subscribeAgentEvents(agent04, ctx04, (s, e) => seen04.push({ s, e }))
  assert.equal(sub04.mode, 'ownEvents')
  assert.equal(seen04.length, 1)
  sub04.dispose()
  assert.equal(ownDisposed, true)

  // Activation handle tracking & idempotent disposal
  const tracker = createActivationTracker()
  const act1 = await tracker.start(ctx04, { role: 'worker-a' })
  const act2 = tracker.track({ [Symbol.dispose]() { disposedCount++ } }, 'act-sync')
  assert.equal(tracker.size, 2)
  assert.equal(await act1.dispose(), true)
  assert.equal(await act1.dispose(), false) // idempotent
  assert.equal(await tracker.disposeAll(), 1)
  assert.equal(tracker.size, 0)
  assert.equal(disposedCount, 2)
  assert.equal(act2.id, 'act-sync')

  // Fallback & error handling
  assert.equal(resolveWorkspacePath({}, '/fallback'), '/fallback')
  assert.throws(() => dispatchAgentMessage({}, 'x'), err => err.code === 'DSH_MESSAGE_UNSUPPORTED')
})

test('DAG scheduler dispatches dependencies in order, rejects cycles, and guards stalls without concurrency=1 deadlock', async t => {
  const dir = tempDir(t)
  const ledger = new Ledger(dir)
  t.after(() => ledger.close())

  const started = []
  let activeNow = 0
  let maxActive = 0
  let t1Attempts = 0

  const scheduler = createTeamScheduler({
    ledger,
    maxConcurrency: 1,
    maxRetries: 1,
    stallTimeoutMs: 60,
    executor: async (task, { signal }) => {
      started.push(`${task.taskId}#${task.attempts}`)
      activeNow++
      maxActive = Math.max(maxActive, activeNow)
      try {
        if (task.taskId === 'task-a') {
          t1Attempts++
          if (t1Attempts === 1) {
            // Hang on first attempt to trigger stall guard
            await new Promise(resolve => {
              signal.addEventListener('abort', resolve, { once: true })
            })
            return { stalled: true }
          }
          await new Promise(r => setTimeout(r, 15))
          return { output: 'a-ok' }
        }
        await new Promise(r => setTimeout(r, 10))
        return { output: task.taskId + '-ok' }
      } finally {
        activeNow--
      }
    },
  })
  t.after(() => scheduler.close())

  // Self-dependency & cycle rejection
  assert.throws(() => scheduler.addTask({ taskId: 'self-dep', title: 'Self', deps: ['self-dep'], assignee: 'dev-1' }), /依赖自身/)

  const a = scheduler.addTask({ taskId: 'task-a', title: 'Step A', assignee: 'dev-a', acceptor: 'rev-a' })
  const b = scheduler.addTask({ taskId: 'task-b', title: 'Step B', deps: ['task-a'], assignee: 'dev-b', acceptor: 'rev-b' })
  const c = scheduler.addTask({ taskId: 'task-c', title: 'Independent C', assignee: 'dev-c', acceptor: 'rev-c' })
  assert.equal(b.status, 'pending')
  assert.equal(a.taskId, 'task-a')
  assert.equal(c.taskId, 'task-c')

  // Wait for task-a to stall once, release concurrency=1 slot (letting task-c run), and retry task-a to awaiting_acceptance
  const deadline = Date.now() + 3000
  while (Date.now() < deadline) {
    const ta = scheduler.get('task-a')
    const tc = scheduler.get('task-c')
    if (ta.status === 'awaiting_acceptance' && tc.status === 'awaiting_acceptance') break
    await new Promise(r => setTimeout(r, 20))
  }

  const ta = scheduler.get('task-a')
  const tc = scheduler.get('task-c')
  assert.equal(ta.status, 'awaiting_acceptance')
  assert.equal(ta.attempts, 2)
  assert.ok(ta.stalledAt, 'stall timestamp recorded')
  assert.equal(tc.status, 'awaiting_acceptance')
  assert.equal(maxActive, 1, 'maxConcurrency=1 respected')
  // Downstream task-b must still be pending until task-a is accepted
  assert.equal(scheduler.get('task-b').status, 'pending')

  // Accept task-a -> task-b becomes ready and runs automatically
  scheduler.acceptTask('task-a', { acceptorId: 'rev-a', expectedVersion: ta.version, note: 'looks good' })
  const deadlineB = Date.now() + 2000
  while (Date.now() < deadlineB) {
    if (scheduler.get('task-b').status === 'awaiting_acceptance') break
    await new Promise(r => setTimeout(r, 20))
  }
  assert.equal(scheduler.get('task-b').status, 'awaiting_acceptance')
  assert.ok(started.includes('task-a#1'))
  assert.ok(started.includes('task-a#2'))
  assert.ok(started.includes('task-c#1'))
  assert.ok(started.includes('task-b#1'))
})

test('Separation of duties forbids self-acceptance and rejects stale-context acceptances', t => {
  const dir = tempDir(t)
  const ledger = new Ledger(dir)
  t.after(() => ledger.close())

  const scheduler = createTeamScheduler({ ledger })
  t.after(() => scheduler.close())

  // Cannot configure acceptor === assignee
  assert.throws(
    () => scheduler.addTask({ taskId: 'bad-sod', title: 'Bad SoD', assignee: 'alice', acceptor: 'alice' }),
    err => err.status === 400,
  )

  scheduler.addTask({ taskId: 'sod-1', title: 'Review me', assignee: 'alice', acceptor: 'bob' })
  const done = scheduler.completeExecution('sod-1', { executorId: 'alice', result: { patch: 'v1' } })
  assert.equal(done.status, 'awaiting_acceptance')

  // Self-acceptance by executor/assignee must be rejected with 403
  assert.throws(
    () => scheduler.acceptTask('sod-1', { acceptorId: 'alice', expectedVersion: done.version }),
    err => err.status === 403,
  )
  assert.throws(
    () => scheduler.rejectTask('sod-1', { acceptorId: 'alice', expectedVersion: done.version, reason: 'self' }),
    err => err.status === 403,
  )

  // Wrong expectedVersion must be rejected with 409
  assert.throws(
    () => scheduler.acceptTask('sod-1', { acceptorId: 'bob', expectedVersion: done.version - 1 }),
    err => err.status === 409,
  )

  // Stale context: bumping context changes version != baseVersion -> even passing latest version is rejected with 409
  const bumped = scheduler.bumpContext('sod-1', { context: { rev: 2 }, reason: 'base branch moved' })
  assert.equal(bumped.version, done.version + 1)
  assert.throws(
    () => scheduler.acceptTask('sod-1', { acceptorId: 'bob', expectedVersion: done.version }),
    err => err.status === 409,
  )
  assert.throws(
    () => scheduler.acceptTask('sod-1', { acceptorId: 'bob', expectedVersion: bumped.version }),
    err => err.status === 409,
  )

  // Fresh task accepted by distinct acceptor succeeds
  scheduler.addTask({ taskId: 'sod-2', title: 'Clean review', assignee: 'alice', acceptor: 'bob' })
  const done2 = scheduler.completeExecution('sod-2', { executorId: 'alice', result: { ok: true } })
  const accepted = scheduler.acceptTask('sod-2', { acceptorId: 'bob', expectedVersion: done2.version, note: 'verified' })
  assert.equal(accepted.status, 'accepted')
  assert.equal(accepted.acceptorId, 'bob')
  assert.equal(accepted.acceptanceNote, 'verified')
})

test('3-state mailbox receipts persist in single botgo.sqlite with deliveryKey idempotency', t => {
  const dir = tempDir(t)
  let ledger = new Ledger(dir)
  t.after(() => { try { ledger.close() } catch {} })

  let mailbox = createMailbox({ ledger })

  // Send -> queued
  const first = mailbox.send({
    from: 'agent-a',
    to: 'agent-b',
    topic: 'handoff',
    payload: { artifact: 'spec.md' },
    deliveryKey: 'dk-unique-001',
    taskId: 'tm-1',
  })
  assert.equal(first.duplicate, false)
  assert.equal(first.message.state, 'queued')
  assert.equal(first.message.receipt.state, 'queued')
  assert.ok(first.message.receipt.queuedAt)
  assert.equal(first.message.receipt.deliveredAt, null)
  assert.equal(first.message.receipt.ackedAt, null)

  // Duplicate send with same deliveryKey -> idempotent
  const dupSend = mailbox.send({
    from: 'agent-a',
    to: 'agent-b',
    topic: 'handoff',
    payload: { artifact: 'spec.md' },
    deliveryKey: 'dk-unique-001',
  })
  assert.equal(dupSend.duplicate, true)
  assert.equal(dupSend.message.id, first.message.id)

  // Cannot ack before deliver
  assert.throws(() => mailbox.ack('dk-unique-001', { recipient: 'agent-b' }), err => err.status === 409)

  // Wrong recipient rejected on deliver
  assert.throws(() => mailbox.deliver('dk-unique-001', { recipient: 'agent-c' }), err => err.status === 403)

  // Deliver -> delivered
  const delivered = mailbox.deliver('dk-unique-001', { recipient: 'agent-b' })
  assert.equal(delivered.duplicate, false)
  assert.equal(delivered.message.state, 'delivered')
  assert.equal(delivered.message.receipt.state, 'delivered')
  assert.equal(delivered.message.receipt.deliveredBy, 'agent-b')
  assert.ok(delivered.message.receipt.deliveredAt)

  // Duplicate deliver -> idempotent
  const dupDeliver = mailbox.deliver(first.message.id, { recipient: 'agent-b' })
  assert.equal(dupDeliver.duplicate, true)
  assert.equal(dupDeliver.message.state, 'delivered')

  // Ack -> acked
  const acked = mailbox.ack('dk-unique-001', { recipient: 'agent-b', note: 'received' })
  assert.equal(acked.duplicate, false)
  assert.equal(acked.message.state, 'acked')
  assert.equal(acked.message.receipt.state, 'acked')
  assert.equal(acked.message.receipt.ackedBy, 'agent-b')
  assert.equal(acked.message.receipt.note, 'received')

  // Duplicate ack -> idempotent
  const dupAck = mailbox.ack(first.message.id, { recipient: 'agent-b' })
  assert.equal(dupAck.duplicate, true)
  assert.equal(dupAck.message.state, 'acked')

  // Reopen single botgo.sqlite -> data persisted, no second sqlite file created
  ledger.close()
  assert.equal(existsSync(join(dir, 'botgo.sqlite')), true)
  ledger = new Ledger(dir)
  mailbox = createMailbox({ ledger })
  const reloaded = mailbox.get('dk-unique-001')
  assert.equal(reloaded.id, first.message.id)
  assert.equal(reloaded.state, 'acked')
  assert.equal(reloaded.receipt.note, 'received')
})

test('Server exposes Team/Mailbox APIs and resumable SSE with Last-Event-ID replay', async t => {
  const dir = tempDir(t)
  const app = await serve({ profile: dir, dshFactory: makeFakeDsh() })
  t.after(() => app.close())

  const headers = { 'x-botgo-view': 'workspace', 'content-type': 'application/json', origin: app.origin }
  const getHeaders = { 'x-botgo-view': 'workspace' }

  // Auth guard: missing x-botgo-view rejected with 403
  const unauth = await fetch(app.origin + '/api/team/state')
  assert.equal(unauth.status, 403)

  // Create team task, complete it, test SoD 403, then accept it
  const createRes = await fetch(app.origin + '/api/team/tasks', {
    method: 'POST',
    headers,
    body: JSON.stringify({ taskId: 'api-t1', title: 'API Task 1', assignee: 'worker-1', acceptor: 'reviewer-1' }),
  })
  assert.equal(createRes.status, 201)

  const completeRes = await fetch(app.origin + '/api/team/tasks/complete', {
    method: 'POST',
    headers,
    body: JSON.stringify({ taskId: 'api-t1', executorId: 'worker-1', result: { ok: true } }),
  })
  assert.equal(completeRes.status, 200)
  const { task: completedTask } = await completeRes.json()

  const selfAccept = await fetch(app.origin + '/api/team/tasks/accept', {
    method: 'POST',
    headers,
    body: JSON.stringify({ taskId: 'api-t1', acceptorId: 'worker-1', expectedVersion: completedTask.version }),
  })
  assert.equal(selfAccept.status, 403)

  const acceptRes = await fetch(app.origin + '/api/team/tasks/accept', {
    method: 'POST',
    headers,
    body: JSON.stringify({ taskId: 'api-t1', acceptorId: 'reviewer-1', expectedVersion: completedTask.version, note: 'LGTM' }),
  })
  assert.equal(acceptRes.status, 200)

  // Mailbox via HTTP
  const mbSend = await fetch(app.origin + '/api/team/mailbox/send', {
    method: 'POST',
    headers,
    body: JSON.stringify({ from: 'worker-1', to: 'reviewer-1', topic: 'ping', deliveryKey: 'http-dk-1', taskId: 'api-t1' }),
  })
  assert.equal(mbSend.status, 201)
  const mbSendDup = await fetch(app.origin + '/api/team/mailbox/send', {
    method: 'POST',
    headers,
    body: JSON.stringify({ from: 'worker-1', to: 'reviewer-1', topic: 'ping', deliveryKey: 'http-dk-1', taskId: 'api-t1' }),
  })
  assert.equal(mbSendDup.status, 200)
  assert.equal((await mbSendDup.json()).duplicate, true)

  const stateRes = await fetch(app.origin + '/api/team/state', { headers: getHeaders })
  assert.equal(stateRes.status, 200)
  const state = await stateRes.json()
  assert.equal(state.tasks.length, 1)
  assert.equal(state.tasks[0].status, 'accepted')
  assert.equal(state.mailbox.length, 1)

  // Global SSE replay from seq 0: should get created, awaiting_acceptance, accepted, mailbox.queued (4 events)
  const allEvents = await readSseEvents(app.origin + '/api/events?stream=1', {
    headers: { ...getHeaders, accept: 'text/event-stream' },
    count: 4,
  })
  assert.equal(allEvents.length, 4)
  assert.deepEqual(
    allEvents.map(e => e.event),
    ['team.task.created', 'team.task.awaiting_acceptance', 'team.task.accepted', 'team.mailbox.queued'],
  )

  // Deliver + ack mailbox after disconnecting, then reconnect with Last-Event-ID = allEvents[2].id
  await fetch(app.origin + '/api/team/mailbox/deliver', {
    method: 'POST',
    headers,
    body: JSON.stringify({ deliveryKey: 'http-dk-1', recipient: 'reviewer-1' }),
  })
  await fetch(app.origin + '/api/team/mailbox/ack', {
    method: 'POST',
    headers,
    body: JSON.stringify({ deliveryKey: 'http-dk-1', recipient: 'reviewer-1', note: 'acked' }),
  })

  const replayed = await readSseEvents(app.origin + '/api/events?stream=1', {
    headers: { ...getHeaders, accept: 'text/event-stream', 'last-event-id': String(allEvents[2].id) },
    count: 3,
  })
  assert.deepEqual(
    replayed.map(e => e.event),
    ['team.mailbox.queued', 'team.mailbox.delivered', 'team.mailbox.acked'],
  )
  assert.ok(replayed.every(e => e.id > allEvents[2].id))

  // Per-task SSE with Last-Event-ID replay
  const newTaskRes = await fetch(app.origin + '/api/new', {
    method: 'POST',
    headers,
    body: JSON.stringify({ requestId: 'sse-task-1', kind: 'report' }),
  })
  assert.equal(newTaskRes.status, 201)
  const { task } = await newTaskRes.json()
  // Wait for task completion
  const endDeadline = Date.now() + 2000
  while (Date.now() < endDeadline) {
    if (app.hub.get(task.taskId).status === 'completed') break
    await new Promise(r => setTimeout(r, 15))
  }
  const taskUrl = `${app.origin}/api/events?taskId=${encodeURIComponent(task.taskId)}&runId=${encodeURIComponent(task.runId)}&stream=1`
  const firstTwo = await readSseEvents(taskUrl, {
    headers: { ...getHeaders, accept: 'text/event-stream' },
    count: 2,
  })
  assert.deepEqual(firstTwo.map(e => e.id), [1, 2])

  const rest = await readSseEvents(taskUrl, {
    headers: { ...getHeaders, accept: 'text/event-stream', 'last-event-id': '2' },
    count: 2,
  })
  assert.deepEqual(rest.map(e => e.id), [3, 4])
  assert.equal(rest.at(-1).event, 'completed')
})
