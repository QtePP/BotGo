import assert from 'node:assert/strict'
import test from 'node:test'
import { planReply, streamReply } from '../runtime/rehearsal/engine.mjs'
import { PORTAL, formatPortal, portalRefusal } from '../runtime/rehearsal/portal.mjs'
import { createPortalReader } from '../runtime/rehearsal/report.mjs'
import { isolatedBoard, portalFixture } from './rehearsal.fixture.mjs'

const sessionId = 'synthetic-owner'
const issueId = 'PG-251'
const item = { id: issueId, sessionId, title: 'private-title', notes: ['private-notes'] }
const command = '核对门户 ' + issueId
const expected = { tabId: '2', issueId, portalId: 'issues', revision: 0 }

test('only the nine built-in synthetic portals return the four fields, without mutating the board', t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  const read = createPortalReader()
  for (const id of ['issues', 'repo', 'cases', 'logs', 'devices', 'cloud', 'events', 'db', 'bot']) {
    fixture.save([item], [], '', portalFixture(id))
    const version = db.prepare('SELECT rev FROM workspace').get().rev
    const data = read(sessionId, issueId)
    assert.deepEqual(data, { ...expected, portalId: id })
    assert.match(formatPortal(data, command), /已核对 PG-251 的本地合成门户。建议/)
    assert.doesNotMatch(JSON.stringify(data) + formatPortal(data, command), /private/)
    assert.equal(db.prepare('SELECT rev FROM workspace').get().rev, version)
  }
})

test('the requested issue, active tab, primary Session and PG number must all be unambiguous', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const read = createPortalReader()
  const portals = portalFixture()
  fixture.save([item], [], '', portals)
  for (const args of [['other', issueId], [sessionId, 'PG-252'], [sessionId], [undefined, issueId], [sessionId, 'private']]) {
    assert.equal(read(...args), undefined)
  }
  for (const [items, cards, personal] of [
    [[item, { ...item, id: 'PG-252' }], [], ''],
    [[item, { ...item, sessionId: 'other' }], [], ''],
    [[{ ...item, sessionId: 'other' }, { ...item, id: 'PG-252' }], [], ''],
    [[item], [], sessionId],
    [[item], [{ receiverSessionId: sessionId, status: 'withdrawn' }], ''],
  ]) {
    fixture.save(items, cards, personal, portals)
    assert.equal(read(sessionId, issueId), undefined)
  }
  for (const change of [
    { active: '1' }, { active: '999' }, { active: 2 },
    { tabs: [...portals.tabs, { id: '2', offline: true }] },
    { custom: [{ id: 'issues', custom: true, address: 'private-address' }] },
  ]) {
    fixture.save([item], [], '', { ...portals, ...change })
    assert.equal(read(sessionId, issueId), undefined)
  }
})

test('custom, external, paused, offline, human-controlled and malformed pages never issue a receipt', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const read = createPortalReader()
  for (const id of ['local-1', 'google', 'bilibili', 'private-url', '', '__proto__', 'constructor']) {
    fixture.save([item], [], '', portalFixture(id))
    assert.equal(read(sessionId, issueId), undefined)
  }
  for (const update of [
    { selected: 'PG-252' }, { manual: true }, { paused: true }, { offline: true }, { custom: true },
    { manual: 0 }, { offline: 'false' }, { paused: undefined }, { conflict: true }, { revision: -1 },
    { revision: 0.5 }, { revision: '0' }, { revision: Number.MAX_SAFE_INTEGER + 1 }, { revision: null },
    { id: 'private-id' }, { id: '0' }, { id: '02' }, { id: '9007199254740992' },
  ]) {
    const data = portalFixture()
    Object.assign(data.tabs[1], update)
    data.active = data.tabs[1].id
    fixture.save([item], [], '', data)
    assert.equal(read(sessionId, issueId), undefined)
  }
})

test('only a current draft with a matching local version can identify a revision', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  const read = createPortalReader()
  const board = portalFixture()
  const tab = board.tabs[1]
  tab.revision = 11
  const key = 'issues/PG-251'
  const save = () => fixture.save([item], [], '', board)
  const draft = tab.drafts[key]
  board.records[key] = { version: 1, title: 'private-new-title', note: 'private-note' }
  save()
  assert.equal(read(sessionId, issueId), undefined)
  draft.version = 1
  save()
  assert.equal(read(sessionId, issueId), undefined)
  draft.base.version = 1
  save()
  assert.deepEqual(read(sessionId, issueId), { ...expected, revision: 11 })
  board.records[key].version = '1'
  save()
  assert.equal(read(sessionId, issueId), undefined)
  delete board.records[key]
  save()
  assert.equal(read(sessionId, issueId), undefined)
  delete tab.drafts[key]
  save()
  assert.equal(read(sessionId, issueId), undefined)
})

test('portal routing requires the literal command, current call and exact receipt', async () => {
  const tools = [{ name: PORTAL }]
  const input = text => ({ role: 'user', id: 'u1', source: { kind: 'user' }, content: [{ type: 'text', text }] })
  const user = input(command)
  for (const text of ['核对门户', '核对门户 PG-251 PG-252', '核对门户 private', '不要核对门户 PG-251']) {
    assert.equal(planReply({ messages: [input(text)], tools }).tool, undefined)
  }
  assert.match(planReply({ messages: [user], tools: [] }).text, /未连接/)
  assert.match(planReply({ messages: [{ ...user, source: { kind: 'user', principal: { kind: 'guest' } } }], tools }).text, /所有者/)
  const chunks = await Array.fromAsync(streamReply({ messages: [user], tools }))
  assert.equal(chunks[1].name, PORTAL)
  assert.equal(chunks[1].argumentsDelta, '{"issueId":"PG-251"}')
  const call = chunks[2].block
  const receipt = { role: 'tool', toolCallId: call.id, isError: false, content: [{ type: 'text', text: JSON.stringify(expected) }] }
  const answer = (result, issued = call) => planReply({ messages: [user, { role: 'assistant', content: [issued] }, result], tools }).text
  assert.match(answer(receipt), /已核对 PG-251/)
  for (const change of [{ isError: true }, { isError: undefined }, { toolCallId: 'different' }]) {
    assert.doesNotMatch(answer({ ...receipt, ...change }), /已核对/)
  }
  assert.doesNotMatch(answer(receipt, { ...call, arguments: '{"issueId":"PG-252"}' }), /已核对/)
  assert.doesNotMatch(answer({ ...receipt, toolCallId: 'old' }, { ...call, id: 'old' }), /已核对/)
  for (const change of [{ issueId: 'PG-252' }, { revision: -1 }, { tabId: 'private' }, { portalId: 'google' }, { note: 'private' }]) {
    assert.equal(formatPortal({ ...expected, ...change }, command), portalRefusal)
  }
})
