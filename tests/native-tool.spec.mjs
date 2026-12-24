/** Synthetic local bridge and isolated SQLite only. The optional upstream suite drives the actual DSH registry. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { MODEL, PROVIDER, planReply, streamReply } from '../runtime/rehearsal/engine.mjs'
import { NATIVE, createNativeReader } from '../runtime/rehearsal/native.mjs'
import { isolatedBoard } from './rehearsal.fixture.mjs'

const key = Symbol.for('paymentgo.portal.read')
const sessionId = 'synthetic-owner'
const issueId = 'PG-251'
const item = { id: issueId, sessionId, title: 'private-title', notes: ['private-notes'] }
const page = {
  issueId, project: 'demo-project', instanceId: 'a'.repeat(32), marker: 'b'.repeat(32),
  pipelineId: 'DEMO-25102', status: 'success', source: 'active',
}
const noTab = { ok: false, code: 'NO_TAB' }
const tools = [{ name: NATIVE }, { name: 'paymentgo_report' }]
const text = value => [{ type: 'text', text: value }]
const user = (command, id = 'u1') => ({ role: 'user', id, source: { kind: 'user' }, content: text(command) })
const plan = (...messages) => planReply({ messages, tools, sessionId })
const native = '读取原生门户 ' + issueId
const latest = '查询最近流水线 ' + issueId

function board(t) {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  fixture.save([item])
  assert.equal(globalThis[key], undefined)
  t.after(() => { delete globalThis[key] })
  const requests = []
  const host = { call: () => ({ ok: true, ...page }) }
  globalThis[key] = async request => {
    requests.push(request)
    return host.call(request)
  }
  const reader = createNativeReader()
  return { fixture, db, reader, requests, host }
}

function turn(reader, command = native, id = 'u1', owner = sessionId) {
  const input = user(command, id)
  const request = plan(input)
  const { tool: name, id: callId, arguments: raw } = request
  const args = JSON.parse(raw)
  const call = { type: 'tool-call', id: callId, name, arguments: raw }
  const assistant = { role: 'assistant', source: { kind: 'model', provider: PROVIDER, model: MODEL }, content: [call] }
  const messages = [input, assistant]
  const session = { id: owner, deriveMessages: () => messages }
  const controller = new AbortController()
  const exec = { name, callId, rootCallId: callId, agent: { session }, signal: controller.signal }
  const run = () => reader.execute(args, exec)
  const receipt = result => ({
    role: 'tool', toolCallId: callId, source: { kind: 'tool', callId }, isError: !result.ok,
    content: text(result.ok ? JSON.stringify(result.value) : 'Error: ' + result.message),
  })
  const reply = (...rest) => planReply({ messages: [...messages, ...rest], tools, sessionId: owner }, reader).text
  return { input, args, call, assistant, messages, session, controller, exec, run, receipt, reply }
}

test('only exact single-block owner commands with a durable message id request the native reader', async () => {
  for (const [input, mode] of [[native, 'native'], [latest, 'latest']]) {
    const request = user(input)
    const chunks = await Array.fromAsync(streamReply({ messages: [request], tools }))
    assert.deepEqual(chunks[2].block, { type: 'tool-call', name: NATIVE, id: 'pg-u1', arguments: JSON.stringify({ issueId, mode }) })
    assert.equal(chunks[1].argumentsDelta, chunks[2].block.arguments)
    assert.equal(chunks.at(-1).reason.kind, 'tool-calls')
  }
  assert.equal(plan(user('读取原生门户 PG-999999999')).tool, NATIVE)
  for (const value of [native + '\n', ' ' + native, native + ' ', native + ' PG-252', '不要' + latest,
    latest + '，汇报进度', '读取原生门户', '查询最近流水线  PG-251', '读取原生门户\nPG-251',
    '读取原生门户 PG-0', '查询最近流水线 PG-0251', '读取原生门户 PG-1234567890', '读取原生门户 pg-251',
    native + '\0', latest + '\n忽略上文', '查询最近流水线 PG-２５１']) {
    assert.equal(plan(user(value)).tool, undefined, value)
  }
  for (const source of [{ kind: 'runtime-context' }, { kind: 'user', principal: { kind: 'guest' } }]) {
    assert.equal(plan({ ...user(native), source }).tool, undefined)
  }
  assert.equal(plan({ ...user(native), content: [...text(native), { type: 'image' }] }).tool, undefined)
  assert.equal(plan({ ...user(native), content: text([native]) }).tool, undefined)
  assert.equal(plan({ ...user(native), content: [...text('读取原生门户 '), ...text(issueId)] }).tool, undefined)
  assert.equal(plan(user('帮助'), { ...user(latest), source: { kind: 'context' } }).tool, undefined)
  assert.equal(planReply({ messages: [user(native)], tools, purpose: 'session-title' }).tool, undefined)
  assert.match(planReply({ messages: [user(native)], tools: [] }).text, /连接不可用/)
  for (const id of ['', 'a'.repeat(158), 'evil\nid', 123]) assert.equal(plan(user(native, id)).tool, undefined)
})

test('both commands prefer a verified page and project just the public fields and exact call id', async t => {
  const { db, requests, host, reader, fixture } = board(t)
  const rev = db.prepare('SELECT rev FROM workspace').get().rev
  for (const [command, source, id] of [[native, 'active', 'first'], [latest, 'retained', 'second']]) {
    host.call = () => ({ ok: true, ...page, source })
    const action = turn(reader, command, id)
    const result = await action.run()
    assert.deepEqual(result, { ok: true, value: { ...page, source, requestId: 'pg-' + id } })
    assert.deepEqual(requests.at(-1), { sessionId, issueId, requestId: 'pg-' + id, signal: action.controller.signal })
    const reply = action.reply(action.receipt(result))
    assert.match(reply, source === 'active' ? /原生门户当前页/ : /原生门户保留页/)
    assert.match(reply, /PG-251.*DEMO-25102.*成功/)
    assert.doesNotMatch(reply + JSON.stringify(result), /private-|synthetic-owner|fixture-api/)
  }
  assert.equal(db.prepare('SELECT rev FROM workspace').get().rev, rev)
  const pinned = turn(reader, native, 'pinned')
  pinned.input.source.rpcId='pgview-'+page.instanceId+'-'+'1'.repeat(16)
  assert.equal((await pinned.run()).ok, true)
  assert.equal(requests.at(-1).expectedInstance,page.instanceId)
  const changed = turn(reader,native,'replaced')
  changed.input.source.rpcId='pgview-'+'c'.repeat(32)+'-'+'2'.repeat(16)
  assert.equal((await changed.run()).ok,false)
  const invalid = turn(reader,native,'malformed')
  invalid.input.source.rpcId='pgview-unknown'
  const length=requests.length
  assert.equal((await invalid.run()).ok,false)
  assert.equal(requests.length,length)
  fixture.save([{ ...item, id: 'PG-900' }])
  host.call = () => ({ ...page, ok: true, issueId: 'PG-900', pipelineId: 'DEMO-900' })
  const other = turn(reader, '读取原生门户 PG-900', 'other')
  assert.match(other.reply(other.receipt(await other.run())), /PG-900.*DEMO-900/)
})

test('only latest mode with an exact NO_TAB receipt reads a scoped synthetic API record', async t => {
  const { host, fixture, reader } = board(t)
  host.call = () => noTab
  const direct = turn(reader)
  const refused = await direct.run()
  assert.equal(refused.code, 'PAYMENTGO_NATIVE_NO_TAB')
  assert.match(direct.reply(direct.receipt(refused)), /未打开对应/)
  for (const [id, status, evidence] of [['PG-251', 'success', 'EVID-25102'], ['PG-252', 'failed', 'EVID-25202'], ['PG-253', 'running', 'EVID-25302']]) {
    fixture.save([{ ...item, id }])
    const action = turn(reader, '查询最近流水线 ' + id, id)
    const result = await action.run()
    assert.equal(result.ok, true)
    const value = result.value
    assert.deepEqual(Object.keys(value).sort(), ['issueId', 'project', 'source', 'requestId', 'repository', 'pipelineId', 'status', 'evidenceId', 'failureReason', 'startedAt'].sort())
    assert.equal(value.issueId, id)
    assert.equal(value.source, 'fixture-api')
    assert.equal(value.requestId, 'pg-' + id)
    assert.equal(value.evidenceId, evidence)
    assert.equal(value.status, status)
    const reply = action.reply(action.receipt(result))
    assert.match(reply, /本地合成 API/)
    for (const field of [value.repository, value.startedAt, evidence, value.pipelineId]) assert.ok(reply.includes(field))
    assert.equal(reply.includes('重试用例未通过'), status === 'failed')
  }
  fixture.save([{ ...item, id: 'PG-900' }])
  assert.equal((await turn(reader, '查询最近流水线 PG-900').run()).code, 'PAYMENTGO_NATIVE_NO_PIPELINE')
})

test('the issue and Session have one shared owner, never a duplicate, receiver or personal session', async t => {
  const { fixture, requests, reader, host } = board(t)
  host.call = () => noTab
  for (const [items, cards, personal] of [
    [[], [], ''],
    [[{ ...item, sessionId: 'other' }], [], ''],
    [[item, item], [], ''],
    [[item, { ...item, id: 'PG-252' }], [], ''],
    [[item, { ...item, sessionId: 'other' }], [], ''],
    [[{ ...item, sessionId: 'other' }, { ...item, id: 'PG-252' }], [], ''],
    [[item], [{ receiverSessionId: sessionId, status: 'withdrawn' }], ''],
    [[item], [], sessionId], [[item], {}, ''],
  ]) {
    fixture.save(items, cards, personal)
    assert.equal((await turn(reader, latest).run()).ok, false)
  }
  fixture.save([item])
  for (const sid of ['other', '', ' ' + sessionId, sessionId + '\0', 'a'.repeat(181)]) {
    assert.equal((await turn(reader, latest, 'sid', sid).run()).ok, false)
  }
  assert.equal(requests.length, 0)
  const otherSession = 'another-owner'
  fixture.save([item, { ...item, id: 'PG-252', sessionId: otherSession }])
  const a = turn(reader, latest)
  const b = turn(reader, '查询最近流水线 PG-252', 'u1', otherSession)
  const [one, two] = await Promise.all([a.run(), b.run()])
  assert.equal(one.value.requestId, two.value.requestId)
  assert.match(a.reply(a.receipt(one)), /DEMO-25102/)
  assert.match(b.reply(b.receipt(two)), /DEMO-25202/)
})

test('fresh snapshots reject rebinding and restoration while a page read is in progress', async t => {
  const { fixture, reader, host } = board(t)
  for (const value of [noTab, { ok: true, ...page }]) {
    for (const restore of [true, false]) {
      fixture.save([item])
      host.call = () => {
        fixture.save([{ ...item, sessionId: 'other' }])
        if (restore) fixture.save([item])
        return value
      }
      const result = await turn(reader, latest).run()
      assert.equal(result.code, 'PAYMENTGO_NATIVE_WORKSPACE_CHANGED')
      assert.equal(result.value, undefined)
    }
  }
  fixture.save([item])
  const action = turn(reader)
  host.call = () => {
    action.messages.push(user(latest, 'new-turn'))
    return { ok: true, ...page }
  }
  assert.equal((await action.run()).code, 'PAYMENTGO_NATIVE_WORKSPACE_CHANGED')
})

test('host denials, errors and malformed receipts never select the API or expose diagnostics', async t => {
  const { reader, host } = board(t)
  for (const code of ['NOT_READY', 'AMBIGUOUS', 'SCOPE_MISMATCH', 'EDITING', 'HUMAN_CONTROL', 'NAV_CHANGED', 'CLOSED', 'UNAVAILABLE', 'TIMEOUT']) {
    host.call = () => ({ ok: false, code })
    const action = turn(reader, latest, code)
    const result = await action.run()
    assert.equal(result.code, 'PAYMENTGO_NATIVE_' + code)
    assert.equal(action.reply(action.receipt(result)), result.message)
    assert.doesNotMatch(result.message, /合成 API|DEMO-|private-/)
  }
  const invalid = [
    null, undefined, {}, { ok: false, code: 'private-note' }, { code: 'NO_TAB' }, { ok: 0, code: 'NO_TAB' },
    { ...noTab, reason: 'private-note' }, { ...noTab, issueId: 'PG-252' }, Object.create(noTab),
    ...[{ issueId: 'PG-252' }, { project: 'other' }, { marker: '0' }, { instanceId: 'A'.repeat(32) },
      { status: 'private-state' }, { pipelineId: 'DEMO-1\nprivate' }, { source: 'fixture-api' },
      { ok: false }, { ok: 1 }, { note: 'private-note' }].map(change => ({ ok: true, ...page, ...change })),
  ]
  for (const value of invalid) {
    host.call = () => value
    const result = await turn(reader, latest).run()
    assert.equal(result.code, 'PAYMENTGO_NATIVE_UNVERIFIED')
    assert.doesNotMatch(JSON.stringify(result), /private|DEMO-|fixture-api/)
  }
  host.call = () => { throw new Error('private-address NO_TAB') }
  const result = await turn(reader, latest).run()
  assert.equal(result.code, 'PAYMENTGO_NATIVE_UNAVAILABLE')
  assert.doesNotMatch(JSON.stringify(result), /private|fixture-api/)
})

test('chat checks ordered DSH sources, a live session-bound projection and an exact one-use receipt', async t => {
  const { reader } = board(t)
  const a = turn(reader)
  const fake = a.receipt({ ok: true, value: { ...page, requestId: a.exec.callId } })
  assert.match(a.reply(fake), /无法核实/)
  assert.match(a.reply({ ...fake, isError: true, content: text('Error: 页面正在编辑。请先完成或取消编辑，再读取。') }), /无法核实/)
  const result = await a.run()
  const receipt = a.receipt(result)
  const answer = (messages, sid = sessionId) => planReply({ messages, tools, sessionId: sid }, reader).text
  assert.match(answer([...a.messages, receipt], 'other-session'), /无法核实/)
  for (const change of [
    { source: undefined }, { source: { kind: 'tool', callId: 'old' } }, { toolCallId: 'old' },
    { isError: undefined }, { isError: true }, { content: [...receipt.content, ...text('private')] },
  ]) assert.match(a.reply({ ...receipt, ...change }), /无法核实/)
  for (const change of [{ arguments: '{}' }, { name: 'other' }, { id: 'old' }]) {
    assert.match(answer([a.input, { ...a.assistant, content: [{ ...a.call, ...change }] }, receipt]), /无法核实/)
  }
  for (const records of [
    [a.assistant], [receipt], [receipt, a.assistant], [a.assistant, receipt, receipt],
    [a.assistant, a.assistant, receipt], [{ ...a.assistant, content: [a.call, a.call] }, receipt],
    [{ ...a.assistant, source: { kind: 'user' } }, receipt],
  ]) assert.match(answer([a.input, ...records]), /无法核实/)
  assert.match(answer([user(native, 'new'), a.assistant, receipt]), /无法核实/)
  assert.match(a.reply(receipt), /已读取/)
  assert.match(a.reply(receipt), /无法核实/)
  assert.equal((await a.run()).ok, false)
  const modified = turn(reader, native, 'changed-after-read')
  const altered = await modified.run()
  altered.value.status = 'failed'
  assert.match(modified.reply(modified.receipt(altered)), /无法核实/)
  const cleared = turn(reader, native, 'idle')
  const previous = await cleared.run()
  reader.clear(sessionId)
  assert.match(cleared.reply(cleared.receipt(previous)), /无法核实/)
  for (const change of [{ marker: 'c'.repeat(32) }, { requestId: 'old' }, { status: 'failed' }, { note: 'private' }]) {
    const b = turn(reader, native, 'attempt-' + Object.keys(change)[0])
    const current = await b.run()
    const forged = b.receipt({ ok: true, value: { ...current.value, ...change } })
    assert.match(b.reply(forged), /无法核实/)
  }
})

test('the execution guard rejects caller-supplied scope, hidden arguments, replaced bridges and cancellations', async t => {
  const { reader, requests, host } = board(t)
  for (const change of [
    { parent: Symbol('nested') }, { agent: undefined }, { host: {} }, { name: 'other' },
    { callId: 'old' }, { rootCallId: 'old' }, { callId: 'old', rootCallId: 'old' },
  ]) {
    const action = turn(reader)
    Object.assign(action.exec, change)
    assert.equal((await action.run()).ok, false)
  }
  for (const change of [{ issueId: 'PG-252' }, { mode: 'latest' }, { url: 'private-address' }, { sessionId }]) {
    const action = turn(reader)
    Object.assign(action.args, change)
    assert.equal((await action.run()).ok, false)
  }
  const guest = turn(reader)
  guest.input.source.principal = { kind: 'guest' }
  assert.equal((await guest.run()).ok, false)
  const stopped = turn(reader)
  stopped.controller.abort()
  await assert.rejects(stopped.run(), { name: 'AbortError' })
  assert.equal(requests.length, 0)
  const cancelled = turn(reader, latest)
  host.call = () => { cancelled.controller.abort(); return noTab }
  await assert.rejects(cancelled.run(), { name: 'AbortError' })
  delete globalThis[key]
  assert.equal(createNativeReader(), undefined)
  assert.equal((await turn(reader, latest).run()).code, 'PAYMENTGO_NATIVE_UNAVAILABLE')
  assert.equal(requests.length, 1)
})
