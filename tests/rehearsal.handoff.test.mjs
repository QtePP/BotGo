import assert from 'node:assert/strict'
import test from 'node:test'
import { planReply, streamReply } from '../runtime/rehearsal/engine.mjs'
import { HANDOFF, formatHandoff, handoffRefusal } from '../runtime/rehearsal/handoff.mjs'
import { createHandoffReader } from '../runtime/rehearsal/report.mjs'
import { isolatedBoard, handoffFixture } from './rehearsal.fixture.mjs'

const expected = { ok: true, id: 'PG-251', count: 4 }
const refused = { ok: false, id: '', count: 0 }
const receiver = 'synthetic-receiver'
const prompt = text => ({ role: 'user', id: 'request', source: { kind: 'user' }, content: [{ type: 'text', text }] })
const tools = [{ name: HANDOFF }]

test('only the unique accepted receiver can verify its own complete studio handoff', t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  const read = createHandoffReader()
  const { item, card } = handoffFixture(receiver)
  const other = handoffFixture('other-receiver', '421')
  fixture.save([item, other.item], [card, other.card])
  const rev = db.prepare('SELECT rev FROM workspace WHERE id=1').get().rev
  assert.deepEqual(read(receiver), expected)
  assert.deepEqual(read(receiver, 'PG-251'), expected)
  assert.deepEqual(read('other-receiver', 'PG-421'), { ...expected, id: 'PG-421' })
  assert.deepEqual(read('sender', 'PG-251'), refused)
  assert.deepEqual(read(receiver, 'PG-421'), refused)
  assert.deepEqual(read(receiver, 'invalid'), refused)
  assert.deepEqual(read(undefined), refused)
  assert.equal(db.prepare('SELECT rev FROM workspace WHERE id=1').get().rev, rev)
})

test('ambiguous cards, non-delegation, non-acceptance and missing or duplicated items never resolve', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const read = createHandoffReader()
  const { item, card } = handoffFixture(receiver)
  for (const cards of [
    [], [card, card], [card, { ...card, issueId: 'PG-42' }], [{ ...card, kind: 'review' }],
    [{ ...card, status: 'pending' }], [{ ...card, status: 'returned' }], [{ ...card, status: 'withdrawn' }],
    [{ ...card, receiverSessionId: '' }],
  ]) {
    fixture.save([item], cards)
    assert.deepEqual(read(receiver, 'PG-251'), refused)
  }
  for (const items of [[], [item, item], [{ ...item, id: 'PG-444' }]]) {
    fixture.save(items, [card])
    assert.deepEqual(read(receiver), refused)
  }
})

test('wrong scheme, absent, duplicate, extra and unrecognized stories cannot produce a successful receipt', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const read = createHandoffReader()
  const { item, card } = handoffFixture(receiver)
  const stories = item.stories
  for (const changes of [
    { se: null }, { se: { id: 'SE-99' } }, { stories: [] }, { stories: undefined },
    { stories: stories.slice(1) }, { stories: [...stories, stories[0]] }, { stories: [...stories.slice(1), stories[1]] },
    { stories: [{ ...stories[0], title: 'private-replacement' }, ...stories.slice(1)] },
    { stories: [{ ...stories[0], id: 'ST-252-1' }, ...stories.slice(1)] },
  ]) {
    fixture.save([{ ...item, ...changes }], [card])
    const result = read(receiver)
    assert.equal(result.ok, false)
    assert.doesNotMatch(JSON.stringify(result), /private/)
    assert.equal(formatHandoff(result, '核对交接'), handoffRefusal)
  }
  fixture.save([{ ...item, stories: stories.toReversed() }], [card])
  assert.deepEqual(read(receiver), expected)
})

test('only a matching success receipt on this user turn confirms the requested PG number', async () => {
  for (const [input, args] of [['核对交接', '{}'], ['核对交接 PG-251', '{"issueId":"PG-251"}']]) {
    const user = prompt(input)
    assert.match(planReply({ messages: [user], tools: [] }).text, /未连接/)
    const chunks = await Array.fromAsync(streamReply({ messages: [user], tools }))
    assert.equal(chunks[1].name, HANDOFF)
    assert.equal(chunks[1].argumentsDelta, args)
    const call = chunks[2].block
    assert.equal(call.arguments, args)
    const receipt = { role: 'tool', toolCallId: call.id, isError: false, content: [{ type: 'text', text: JSON.stringify(expected) }] }
    const answer = (result, issued = call) => planReply({ messages: [user, { role: 'assistant', content: [issued] }, result], tools }).text
    assert.match(answer(receipt), /已核对 PG-251 交接。合成方案 SE-251 和 4 条 Story 齐备/)
    assert.doesNotMatch(answer({ ...receipt, isError: true }), /已核对/)
    assert.doesNotMatch(answer({ ...receipt, toolCallId: 'stale' }), /已核对/)
    assert.doesNotMatch(answer(receipt, { ...call, arguments: '{"receiverSessionId":"other"}' }), /已核对/)
  }
  for (const receipt of [null, { ...expected, id: 'PG-3' }, { ...expected, count: 3 }, { ...expected, notes: 'private' }]) {
    assert.equal(formatHandoff(receipt, '核对交接 PG-251'), handoffRefusal)
  }
  assert.equal(planReply({ messages: [prompt('核对交接 PG-251 PG-421')], tools }).tool, undefined)
})

test('a receiver cannot double as the personal session, any issue session or another card receiver', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const read = createHandoffReader()
  const { item, card } = handoffFixture(receiver)
  const other = handoffFixture('other', '421')
  const main = { ...item, sessionId: 'primary' }
  for (const [items, cards, personal] of [
    [[main], [card], receiver],
    [[{ ...item, sessionId: receiver }], [card]],
    [[main, { ...other.item, sessionId: receiver }], [card]],
    [[main], [card, { ...card, status: 'pending' }]],
    [[main], [card, { ...card, kind: 'review', status: 'withdrawn', issueId: 'PG-421' }]],
    [[main], [card, { receiverSessionId: receiver }]],
  ]) {
    fixture.save(items, cards, personal)
    assert.deepEqual(read(receiver), refused)
    assert.deepEqual(read(receiver, 'PG-251'), refused)
  }
  fixture.save([main, other.item], [card, other.card], 'independent-personal')
  assert.deepEqual(read(receiver), expected)
})
