/** Optional source test. Run from the isolated alpha.1 checkout with node --import tsx/esm --test. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { composeEntries, loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import Approval from '@deepseek-ai/dsh-user-approval'
import { MODEL, PROVIDER, READ, WRITE } from '../runtime/rehearsal/engine.mjs'
import { REPORT } from '../runtime/rehearsal/report.mjs'
import { HANDOFF } from '../runtime/rehearsal/handoff.mjs'
import { PORTAL } from '../runtime/rehearsal/portal.mjs'
import { NATIVE } from '../runtime/rehearsal/native.mjs'
import { portalBridge } from '../runtime/portal-bridge.mjs'
import { isolatedBoard, handoffFixture, traceFixture, portalFixture } from './rehearsal.fixture.mjs'

// Test workers must never consult a board inherited from the launching shell.
delete process.env.PG_REVIEW_ROOT

const overlay = new URL('../runtime/rehearsal/cordis.patch.yml', import.meta.url)
const bundleFiles = ['base', 'web-app'].flatMap(name => {
  const directory = resolve('packages/bundle', name)
  const manifest = JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8'))
  assert.equal(manifest.version, '0.4.0-alpha.1')
  return [manifest.dsh.bundle.patch].flat().map(filename => resolve(directory, filename))
})
const layers = [...bundleFiles, resolve('apps/web/tests/pin-browse-picker.overlay.yml'), fileURLToPath(overlay)]
const entries = composeEntries(layers.map(path => loadOverlayPatches('rehearsal', path)), message => assert.fail(message))
const row = id => entries.find(entry => entry.id === id)

test('alpha.1 composes the official Web bundles, picker and isolated rehearsal overlay', () => {
  assert.equal(row('paymentgo-rehearsal').name, new URL('index.mjs', overlay).href)
  assert.deepEqual(row('agent-default-model').config, { provider: PROVIDER, model: MODEL })
  assert.deepEqual(row('tool-registry-native').config.allow, [READ, WRITE, REPORT, HANDOFF, PORTAL, NATIVE])
  assert.deepEqual(row('preset-standard').config.plugins.map(plugin => plugin.id), ['persona'])
  assert.equal(row('approval').config.policy, 'ask')
  assert.equal(row('sandbox-policy').config.mode, 'read-only')
  for (const id of ['llm-deepseek', 'llm-deepseek-account', 'llm-pi-ai', 'session-title-llm', 'preset-chat',
    'preset-minimal', 'preset-ptc', 'preset-cordis', 'cua-runtime', 'ui-cua', 'desktop-product-telemetry',
    'session-telemetry-otel', 'product-analytics']) assert.equal(row(id).disabled, true, id)
})

function conversation(ctx, agent) {
  return async (value, target = agent) => {
    const idle = Promise.withResolvers()
    const off = ctx.on('agent/status', ({ agent: subject, status }) => {
      if (subject === target && status === 'idle') idle.resolve()
    })
    try {
      target.followup(createUserMessage({ content: [{ type: 'text', text: value }], source: { kind: 'user' } }))
      await idle.promise
    } finally {
      off()
    }
    return target.session.deriveMessages().at(-1).content[0].text
  }
}

test('alpha.1 Session audits each synthetic decision and dispatches only the approved write', { timeout: 20000 }, async t => {
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  await mountAgentLoopTestDependencies(ctx)
  const loop = await mountAgentLoopTestHarness(ctx)
  await ctx.plugin(Approval, row('approval').config)
  const plugin = ctx.plugin(await import(row('paymentgo-rehearsal').name))
  await plugin
  assert.deepEqual((await ctx.llm.listModels(PROVIDER)).map(model => model.id), [MODEL])
  const agent = await loop.create('rehearsal', row('agent-default-model').config)
  const writes = []
  let deltas = 0
  ctx.on('agent/assistant-stream', ({ frame }) => {
    if (frame.type === 'chunk' && frame.chunk.type === 'text-delta') deltas++
  })
  ctx.on('tools/execute', (exec, next) => {
    if (exec.name === WRITE) writes.push(exec.callId)
    return next()
  })
  const prompt = conversation(ctx, agent)
  assert.match(await prompt('蓝鲸 203'), /第 1 条/)
  assert.ok(deltas > 1)
  assert.match(await prompt('上一条是什么'), /蓝鲸 203/)
  assert.match(await prompt('汇报进度'), /未连接本地工作台/)
  assert.match(await prompt('核对交接'), /未连接本地工作台/)
  await prompt('读取演练')
  assert.match(await prompt('写入演练'), /审批不可用/)
  const decisions = ['rejected', 'allowed-once', 'cancelled']
  const stop = ctx.on('approval/request', async () => decisions.shift())
  assert.match(await prompt('写入演练'), /被拒绝/)
  await prompt('读取演练')
  assert.equal(writes.length, 0)
  assert.match(await prompt('写入演练'), /已获单次批准/)
  assert.match(await prompt('写入演练'), /已取消/)
  stop()
  await prompt('读取演练')
  const all = agent.session.snapshotEvents()
  const data = type => all.filter(event => event.type === type).map(event => event.data)
  const calls = data('tool/call').filter(call => call.name === WRITE)
  const asked = data('approval/asked')
  const decided = data('approval/decided')
  assert.deepEqual(asked.map(ask => ask.callId), calls.map(call => call.callId))
  assert.deepEqual(asked.map(ask => ask.id), decided.map(decision => decision.id))
  assert.deepEqual(decided.map(decision => decision.outcome), ['unavailable', 'rejected', 'allowed-once', 'cancelled'])
  assert.deepEqual(writes, [calls[2].callId])
  assert.deepEqual(data('tool/result').map(result => result.error?.code ?? result.meta.count),
    [0, 'APPROVAL_UNAVAILABLE', 'APPROVAL_REJECTED', 0, 1, 'APPROVAL_CANCELLED', 1])
  const second = await loop.create('rehearsal-second', row('agent-default-model').config)
  assert.match(await prompt('读取演练', second), /计数为 \*\*0\*\*/)
  await plugin.dispose()
  assert.deepEqual(ctx.tools.getAll(), [])
  assert.equal(ctx.llm.listProviders().length, 0)
})

test('alpha.1 Session logs the scoped SQLite progress report and verifies only its bound handoff', { timeout: 20000 }, async t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  await mountAgentLoopTestDependencies(ctx)
  const loop = await mountAgentLoopTestHarness(ctx)
  await ctx.plugin(Approval, row('approval').config)
  await ctx.plugin(await import(row('paymentgo-rehearsal').name))
  const agent = await loop.create('rehearsal-progress', row('agent-default-model').config)
  const prompt = conversation(ctx, agent)
  assert.match(await prompt('汇报进度'), /暂无已保存/)
  fixture.save([
    { id: 'PG-251', title: 'private-title', next: '选定首发卡片原型', health: 'attention' },
    { id: 'PG-253', health: 'waiting', next: 'private-body', notes: ['private-details'] },
    { id: 'PG-260', health: 'done' },
  ])
  assert.match(await prompt('我的待办'), /PG-251.*选定首发卡片原型/)
  assert.match(await prompt('目前有哪些需求阻塞？'), /PG-253.*等待协作/)
  const events = agent.session.snapshotEvents()
  assert.deepEqual(events.filter(e => e.type === 'tool/call').map(e => e.data.name), [REPORT, REPORT, REPORT])
  assert.deepEqual(events.filter(e => e.type === 'tool/result').map(e => e.data.meta.total), [0, 3, 3])
  assert.equal(events.some(e => e.type === 'approval/asked'), false)
  assert.doesNotMatch(JSON.stringify(events), /private-(title|body|details|extra)/)
  const { item, card } = handoffFixture(agent.session.id)
  fixture.save([item], [{ ...card, receiverSessionId: 'unrelated-receiver' }])
  assert.match(await prompt('核对交接 PG-251'), /未能核对/)
  fixture.save([item], [card])
  assert.match(await prompt('核对交接 PG-421'), /未能核对/)
  assert.match(await prompt('核对交接 PG-251'), /已核对 PG-251 交接/)
  assert.match(await prompt('核对交接'), /已核对 PG-251 交接/)
  fixture.save([{ ...item, stories: item.stories.slice(1) }], [card])
  assert.match(await prompt('核对交接'), /未能核对/)
  fixture.save([item], [card], agent.session.id)
  assert.match(await prompt('核对交接'), /未能核对/)
  fixture.save([{ ...item, sessionId: agent.session.id }], [card])
  assert.match(await prompt('核对交接'), /未能核对/)
  fixture.save([item], [card, { ...card, status: 'withdrawn', kind: 'review' }])
  assert.match(await prompt('核对交接'), /未能核对/)
  const handoffs = agent.session.snapshotEvents().slice(events.length)
  assert.deepEqual(handoffs.filter(e => e.type === 'tool/call').map(e => e.data.name), Array(8).fill(HANDOFF))
  const results = handoffs.filter(e => e.type === 'tool/result')
  assert.deepEqual(results.map(e => e.data.message.isError), [true, true, false, false, true, true, true, true])
  assert.deepEqual(results[2].data.meta, { ok: true, id: 'PG-251', count: 4 })
  assert.equal(handoffs.some(e => e.type === 'approval/asked'), false)
  assert.doesNotMatch(JSON.stringify(handoffs), /private-(invitation|member|owner|design|title|notes|extra)/)
  const beforeBriefing = agent.session.snapshotEvents().length
  fixture.save([
    { id: 'PG-251', health: 'attention', next: '选定首发卡片原型' },
    { id: 'PG-252', health: 'active', title: 'private-title', sessionId: 'private-session' },
    { id: 'PG-253', health: 'waiting', waitingSince: new Date(Date.now() - 3600000).toISOString() },
    { id: 'PG-254', health: 'waiting', modified: '2025-01-01T00:00:00Z' },
  ])
  const append = traceFixture(db)
  append('private-session', 1, 'approval/asked', 'private-request')
  assert.match(await prompt('我现在有多少个需求在跑？'), /1.*在跑/)
  assert.match(await prompt('哪些问题需要我确认？'), /PG-251.*选定首发卡片原型/)
  assert.match(await prompt('哪些任务已经卡了半个小时？'), /PG-253.*60 分钟[\s\S]*PG-254.*时长未知/)
  assert.match(await prompt('有哪些待处理的审批？'), /1.*待核实.*PG-252/)
  append('private-session', 2, 'approval/decided', 'private-request', 'allowed-once')
  assert.match(await prompt('有哪些待处理的审批？'), /都找到了对应决定/)
  const briefings = agent.session.snapshotEvents().slice(beforeBriefing)
  assert.deepEqual(briefings.filter(e => e.type === 'tool/call').map(e => e.data.name), Array(5).fill(REPORT))
  const reports = briefings.filter(e => e.type === 'tool/result')
  assert.equal(reports[2].data.meta.wait30.unknown, 1)
  assert.deepEqual(reports.slice(3).map(e => e.data.meta.approvals.unverified), [1, 0])
  assert.doesNotMatch(JSON.stringify(briefings), /private-|waitingSince|2025-01-01/)
})

test('alpha.1 portal verification commits only four public metadata fields on a successful result', { timeout: 15000 }, async t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  await mountAgentLoopTestDependencies(ctx)
  const loop = await mountAgentLoopTestHarness(ctx)
  await ctx.plugin(Approval, row('approval').config)
  await ctx.plugin(await import(row('paymentgo-rehearsal').name))
  const agent = await loop.create('rehearsal-portal', row('agent-default-model').config)
  const prompt = conversation(ctx, agent)
  const portals = portalFixture()
  const item = { id: 'PG-251', sessionId: agent.session.id, title: 'private-title', notes: ['private-notes'] }
  fixture.save([item], [], '', portals)
  assert.match(await prompt('核对门户 PG-251'), /已核对 PG-251 的本地合成门户。建议/)
  assert.match(await prompt('核对门户 PG-421'), /未能核对门户/)
  portals.tabs[1].manual = true
  fixture.save([item], [], '', portals)
  assert.match(await prompt('核对门户 PG-251'), /未能核对门户/)
  const events = agent.session.snapshotEvents()
  const results = events.filter(e => e.type === 'tool/result').map(e => e.data)
  const calls = events.filter(e => e.type === 'tool/call').map(e => e.data)
  assert.deepEqual(calls.map(call => call.name), [PORTAL, PORTAL, PORTAL])
  assert.deepEqual(results.map(result => result.message.isError), [false, true, true])
  assert.deepEqual(results.map(result => result.message.toolCallId), calls.map(call => call.callId))
  assert.deepEqual(results.map(result => result.message.source.callId), calls.map(call => call.callId))
  assert.deepEqual(results[0].meta, { tabId: '2', issueId: 'PG-251', portalId: 'issues', revision: 0 })
  assert.deepEqual(JSON.parse(results[0].message.content[0].text), results[0].meta)
  assert.ok(results.slice(1).every(result => result.meta === undefined))
  assert.doesNotMatch(JSON.stringify(events), /private-/)
  assert.equal(events.some(e => e.type === 'approval/asked'), false)
})

test('alpha.1 issues Session-scoped native reads and allows only explicit NO_TAB to select fixture data', { timeout: 25000 }, async t => {
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  await mountAgentLoopTestDependencies(ctx)
  const loop = await mountAgentLoopTestHarness(ctx)
  await ctx.plugin(Approval, row('approval').config)
  ctx.provide('webServer', { register() { return () => {} } })
  await ctx.plugin(await import('../runtime/plugins/desk/index.js'))
  const module = await import(row('paymentgo-rehearsal').name)
  const disconnected = ctx.plugin(module)
  await disconnected
  assert.equal(ctx.tools.getAll().some(tool => tool.name === NATIVE), false)
  await disconnected.dispose()

  const key = Symbol.for('paymentgo.portal.read')
  assert.equal(globalThis[key], undefined)
  t.after(() => { delete globalThis[key] })
  const requests = []
  const page = {
    issueId: 'PG-251', project: 'demo-project', source: 'active', pipelineId: 'DEMO-25102',
    status: 'success', instanceId: 'a'.repeat(32), marker: 'b'.repeat(32),
  }
  let response = { ok: true, ...page }
  const frames = []
  const bridge = portalBridge({
    write(line, done) {
      const frame = JSON.parse(line)
      frames.push(frame)
      const { id, session, request, issueId } = frame
      const answer = { type: 'portal-result', id, session, request, issueId, ...response }
      queueMicrotask(() => bridge.receive(JSON.stringify(answer) + '\n'))
      done()
    },
    stop() {},
  })
  t.after(bridge.shutdown)
  globalThis[key] = request => {
    requests.push(request)
    return bridge.read(request)
  }
  const plugin = ctx.plugin(module)
  await plugin
  assert.equal(ctx.tools.getAll().filter(tool => tool.name === NATIVE).length, 1)
  const agent = await loop.create('rehearsal-native', row('agent-default-model').config)
  const prompt = conversation(ctx, agent)
  fixture.save([{ id: page.issueId, sessionId: agent.session.id, title: 'private-title' }])
  assert.match(await prompt('读取原生门户 PG-251'), /原生门户当前页.*PG-251.*DEMO-25102.*成功/)
  response = { ...response, source: 'retained' }
  assert.match(await prompt('查询最近流水线 PG-251'), /保留页.*DEMO-25102/)
  response = { ok: false, code: 'EDITING' }
  assert.match(await prompt('查询最近流水线 PG-251'), /页面正在编辑/)
  response = { ok: false, code: 'NO_TAB' }
  assert.match(await prompt('读取原生门户 PG-251'), /未打开对应的原生门户/)
  assert.match(await prompt('查询最近流水线 PG-251'), /本地合成 API.*DEMO-25102[\s\S]*game-card.*EVID-25102/)
  assert.match(await prompt('查询最近流水线 PG-252'), /读取权限无效/)
  const events = await agent.session.readEvents()
  const calls = events.filter(e => e.type === 'tool/call').map(e => e.data)
  const results = events.filter(e => e.type === 'tool/result').map(e => e.data)
  assert.deepEqual(calls.map(c => c.name), Array(6).fill(NATIVE))
  assert.equal(new Set(calls.map(c => c.callId)).size, 6)
  assert.deepEqual(requests.map(r => r.requestId), calls.slice(0, 5).map(c => c.callId))
  assert.ok(requests.every(r => r.issueId === page.issueId && r.sessionId === agent.session.id && r.signal instanceof AbortSignal))
  assert.equal(new Set(frames.map(frame => frame.id)).size, 5)
  assert.equal(new Set(frames.map(frame => frame.request)).size, 5)
  for (const frame of frames) {
    assert.deepEqual(Object.keys(frame).sort(), ['id', 'issueId', 'request', 'session', 'type'])
    assert.equal(frame.type, 'portal-read')
    assert.equal(frame.issueId, page.issueId)
  }
  assert.doesNotMatch(JSON.stringify(frames), /private-title|rehearsal-native|pg-/)
  assert.deepEqual(results.map(r => r.message.isError), [false, false, true, true, false, true])
  assert.deepEqual(results.map(r => r.message.toolCallId), calls.map(c => c.callId))
  assert.deepEqual(results.map(r => r.message.source.callId), calls.map(c => c.callId))
  for (const [index, result] of results.entries()) {
    if (result.message.isError) assert.equal(result.meta, undefined)
    else {
      assert.deepEqual(JSON.parse(result.message.content[0].text), result.meta)
      assert.equal(result.meta.requestId, calls[index].callId)
    }
  }
  assert.deepEqual(results[0].meta, { ...page, requestId: calls[0].callId })
  assert.equal(results[1].meta.source, 'retained')
  assert.equal(results[2].error.code, 'PAYMENTGO_NATIVE_EDITING')
  assert.equal(results[3].error.code, 'PAYMENTGO_NATIVE_NO_TAB')
  assert.equal(results[4].meta.source, 'fixture-api')
  assert.equal(results[4].meta.marker, undefined)
  assert.equal(results[5].error.code, 'PAYMENTGO_NATIVE_SCOPE_MISMATCH')
  assert.equal(events.some(e => e.type === 'approval/asked'), false)
  assert.doesNotMatch(JSON.stringify(events), /private-title/)
  const proofs = db.prepare('SELECT proof FROM native_proof ORDER BY event').all().map(row => JSON.parse(row.proof))
  assert.deepEqual(proofs.map(proof => proof.source), ['active', 'retained', 'fixture-api'])
  assert.deepEqual(proofs.map(proof => proof.requestId), [calls[0].callId, calls[1].callId, calls[4].callId])
  assert.equal(new Set(proofs.map(proof => proof.localReceiptId)).size, 3)
  assert.ok(proofs.every(proof => /^PG-N-[0-9a-f]{64}$/.test(proof.localReceiptId)))
  assert.doesNotMatch(JSON.stringify(proofs), /private-title|rehearsal-native/)
  await plugin.dispose()
  assert.deepEqual(ctx.tools.getAll(), [])
})
