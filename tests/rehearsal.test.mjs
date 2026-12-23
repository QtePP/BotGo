import assert from 'node:assert/strict'
import test from 'node:test'
import { createCounter } from '../runtime/rehearsal/counter.mjs'
import { REPORT } from '../runtime/rehearsal/report.mjs'
import { planReply, streamReply, READ, WRITE } from '../runtime/rehearsal/engine.mjs'

const allow = async () => ({ kind: 'allow' })
const text = value => [{ type: 'text', text: value }]
const user = (value, id = 'u1') => ({ role: 'user', id, source: { kind: 'user' }, content: text(value) })
const reminder = value => ({ role: 'user', source: { kind: 'runtime-context' }, content: text(value) })
const plan = (...messages) => planReply({ messages, tools: [{ name: READ }, { name: WRITE }] })
const exec = (name = WRITE, callId = 'pg-u1', session = 's1') => ({
  name, callId, agent: { session: { id: session } }, signal: new AbortController().signal,
})
const inspect = (counter, session) => counter.run(exec(READ, 'read', session)).count

test('matches only explicit user commands and hides injected text from reply and recall', () => {
  assert.deepEqual(plan(user('写入演练'), reminder('读取演练')), { tool: WRITE, id: 'pg-u1' })
  assert.deepEqual(plan(user('读取演练')), { tool: READ, id: 'pg-u1' })
  assert.match(plan(user('帮助'), reminder('写入演练')).text, /第 1 条/)
  assert.equal(plan(user('蓝鲸 203'), reminder('私有上下文'), user('上一条是什么？', 'u2')).text, '你上一条发的是 `蓝鲸 203`。')
  assert.match(plan(user('上一条是什么')).text, /第一条/)
  assert.match(plan(user('不允许写入演练')).text, /已收到/)
  assert.match(planReply({ messages: [user('写入演练')], tools: [] }).text, /不可用/)
  assert.equal(planReply({ messages: [user('写入演练')], purpose: 'session-title' }).tool, undefined)
})

test('stream emits ordered text deltas, a matching assembled block, and no invented token usage', async () => {
  const chunks = await Array.fromAsync(streamReply({ messages: [user('上一条是什么')] }))
  assert.equal(chunks[0].blockType, 'text')
  const deltas = chunks.slice(1, -2)
  assert.ok(deltas.length > 1)
  assert.ok(deltas.every(chunk => chunk.type === 'text-delta' && chunk.index === 0))
  assert.equal(deltas.map(chunk => chunk.text).join(''), chunks.at(-2).block.text)
  assert.deepEqual(chunks.at(-1), { type: 'finish', reason: { kind: 'stop' } })
})

test('stopping the stream aborts the next delayed delta', async () => {
  const controller = new AbortController()
  const stream = streamReply({ messages: [user('长回复')], signal: controller.signal })
  assert.equal((await stream.next()).value.type, 'block-start')
  assert.equal((await stream.next()).value.type, 'text-delta')
  const pending = stream.next()
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal((await stream.next()).done, true)
})

test('tool results correlate by call id, refuse unsupported receipts and do not cause retries', async () => {
  const first = user('写入演练')
  const chunks = await Array.fromAsync(streamReply({ messages: [first], tools: [{ name: WRITE }] }))
  assert.deepEqual(chunks.map(chunk => chunk.type), ['block-start', 'tool-call-delta', 'block-end', 'finish'])
  const call = chunks[2].block
  assert.equal(call.id, chunks[1].id)
  assert.equal(call.arguments, chunks[1].argumentsDelta)
  assert.equal(call.name, WRITE)
  assert.equal(chunks[3].reason.kind, 'tool-calls')
  const assistant = { role: 'assistant', content: [call] }
  const receipt = { role: 'tool', toolCallId: call.id, isError: false, content: text(JSON.stringify({ synthetic: true, operation: WRITE, count: 2 })) }
  assert.match(plan(first, assistant, receipt, reminder('写入演练')).text, /计数为 \*\*2\*\*/)
  assert.match(plan(first, assistant, { ...receipt, toolCallId: 'other' }).text, /未收到/)
  assert.match(plan(first, assistant, { ...receipt, isError: true }).text, /未获得/)
  assert.match(plan(first, assistant, { ...receipt, content: text('fake') }).text, /无法核实/)
  assert.match(plan(first, assistant, { ...receipt, content: text('{"count":123}') }).text, /无法核实/)
  assert.match(plan(first, receipt).text, /未重复调用/)
})

test('approval is pending until DSH grants this execution, once, in this session', async () => {
  const deferred = Promise.withResolvers()
  const requests = []
  const counter = createCounter(request => {
    requests.push(request)
    return deferred.promise
  })
  const write = exec()
  const pending = counter.before(write, allow)
  await Promise.resolve()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].callId, write.callId)
  assert.equal(requests[0].toolName, WRITE)
  assert.equal(requests[0].agent, write.agent)
  assert.equal(requests[0].signal, write.signal)
  assert.throws(() => counter.run(write), /未获授权/)
  assert.equal(inspect(counter), 0)
  deferred.resolve('allowed-once')
  assert.deepEqual(await pending, { kind: 'allow' })
  assert.throws(() => counter.run({ ...write }), /未获授权/)
  assert.equal(counter.guard(write), undefined)
  assert.deepEqual(counter.run(write), { synthetic: true, operation: WRITE, count: 1 })
  assert.throws(() => counter.run(write), /未获授权/)
  const duplicate = exec()
  await counter.before(duplicate, allow)
  assert.throws(() => counter.run(duplicate), /重复写入/)
  assert.equal(inspect(counter), 1)
  assert.equal(inspect(counter, 's2'), 0)
  const second = exec(WRITE, 'pg-u2')
  await counter.before(second, allow)
  assert.equal(counter.run(second).count, 2)
  assert.equal(inspect(createCounter()), 0)
})

test('denials, missing approval, and unsupported answers cannot trigger a write', async () => {
  for (const outcome of ['rejected', 'unavailable', 'cancelled', 'allow', true, undefined]) {
    const counter = createCounter(outcome === undefined ? undefined : async () => outcome)
    const write = exec()
    const refusal = await counter.before(write, allow)
    assert.equal(refusal.kind, 'deny')
    assert.equal(refusal.info.name, 'ApprovalError')
    assert.throws(() => counter.run(write), /未获授权/)
    assert.equal(inspect(counter), 0)
  }
})

test('aborts, previous denials, nested and sessionless calls fail closed', async () => {
  let requests = 0
  const controller = new AbortController()
  const counter = createCounter(async () => {
    requests++
    controller.abort()
    return 'allowed-once'
  })
  assert.deepEqual(await counter.before(exec(READ), allow), { kind: 'allow' })
  assert.equal((await counter.before(exec(), async () => ({ kind: 'deny' }))).kind, 'deny')
  assert.equal((await counter.before({ ...exec(), parent: Symbol() }, allow)).kind, 'deny')
  assert.equal((await counter.before({ ...exec(), agent: undefined }, allow)).kind, 'deny')
  assert.equal(requests, 0)
  const write = { ...exec(), signal: controller.signal }
  assert.deepEqual(await counter.before(write, allow), { kind: 'cancel' })
  assert.equal(requests, 1)
  assert.throws(() => counter.run(write), { name: 'AbortError' })
  assert.throws(() => counter.run(exec('bash')), /其他工具/)
  assert.equal(inspect(counter), 0)
})

test('read, write and progress require this turn’s exact call, arguments and explicit success', () => {
  for (const [input, tool, value, success] of [
    ['读取演练', READ, { synthetic: true, operation: READ, count: 0 }, /已读取本会话/],
    ['写入演练', WRITE, { synthetic: true, operation: WRITE, count: 1 }, /已获单次批准/],
    ['汇报进度', REPORT, { operation: REPORT, total: 1, active: 1, done: 0, waiting: 0, attention: 0, pending: [] }, /工作台共/],
  ]) {
    const request = user(input)
    const call = { type: 'tool-call', name: tool, id: 'pg-u1', arguments: '{}' }
    const issued = { role: 'assistant', content: [call] }
    const receipt = { role: 'tool', toolCallId: call.id, isError: false, content: text(JSON.stringify(value)) }
    const answer = (...tail) => planReply({ messages: [request, ...tail], tools: [{ name: tool }] }).text
    assert.match(answer(issued, receipt), success)
    for (const isError of [undefined, null, 0, 'false', true]) {
      assert.doesNotMatch(answer(issued, { ...receipt, isError }), success)
    }
    for (const argumentsValue of [undefined, '', '{"extra":true}', '{} ']) {
      assert.doesNotMatch(answer({ ...issued, content: [{ ...call, arguments: argumentsValue }] }, receipt), success)
    }
    assert.doesNotMatch(answer({ ...issued, content: [{ ...call, id: 'pg-previous' }] }, { ...receipt, toolCallId: 'pg-previous' }), success)
    assert.doesNotMatch(answer(receipt, issued), success)
    assert.doesNotMatch(answer(issued, receipt, receipt), success)
    assert.doesNotMatch(answer({ ...issued, content: [call, call] }, receipt), success)
    if (tool === WRITE) {
      assert.doesNotMatch(answer(issued, { ...receipt, content: text(JSON.stringify({ ...value, count: 0 })) }), success)
    }
  }
})
