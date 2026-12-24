import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { seed, addNote } from '../ui/data.mjs'
import { checkHandoff } from '../runtime/rehearsal/handoff.mjs'
import {
  makeTransfer, pairingCode, issueTransfer, inspectTransfer, acceptTransfer,
  transferEvidence, draftReceipt, renderTransfer,
} from '../modules/transfer.mjs'

// The timestamp deliberately contains "-7xxx-" before the actual UUID version field.
const now = 0x01a2a6f27bd8
const desk = () => ({ ...structuredClone(seed()), transfer: makeTransfer() })
const key = state => pairingCode(state.transfer)
const pg = state => state.items.find(row => row.id === 'PG-251')
const card = state => state.studio.cards.at(-1)
const commit = (state, result) => {
  assert.ok(result.patch, result.error)
  Object.assign(state, result.patch)
}
function outgoing(a, b) {
  commit(a, issueTransfer(a, key(b), now))
  return 'PGX1.H.PG-251.' + key(a) + '.' + key(b) + '.' + a.transfer.offers[0].id
}
const receiver = 'synthetic-private-b-receiver'
const call = {
  id: 21, seq: 11, session: receiver, type: 'tool/call', tool: 'paymentgo_handoff', correlation: 'local-private-1',
}
const result = { ...call, id: 22, seq: 12, type: 'tool/result', status: 'returned', tool: '' }
const trace = (...rows) => ({ connected: true, trace: rows })
const live = trace(result, call)
function received() {
  const a = desk(), b = desk()
  const raw = outgoing(a, b)
  commit(b, acceptTransfer(b, raw, raw, trace({ id: 20 }), now))
  card(b).receiverSessionId = receiver
  return { a, b, raw }
}

test('only exact, unexpired PGX1 messages addressed to this installation can be previewed', () => {
  const a = desk(), b = desk(), c = desk()
  const raw = outgoing(a, b)
  const before = structuredClone(b)
  assert.match(raw, /^PGX1\.H\.PG-251\.[0-9a-f.-]{64}$/)
  assert.equal(issueTransfer(a, key(b), now).existing, a.transfer.offers[0].id)
  assert.equal(issueTransfer(a, key(a), now).error, 'self')
  assert.equal(issueTransfer(a, key(b) + 'x', now).error, 'pair')
  assert.equal(inspectTransfer(a, raw, now).error, 'self')
  assert.equal(inspectTransfer(c, raw, now).error, 'target')
  assert.equal(inspectTransfer(b, raw, now - 1).error, 'time')
  assert.equal(inspectTransfer(b, raw, now + 86400000).error, 'time')
  assert.equal(inspectTransfer(b, raw, now).kind, 'H')
  const versionAt = raw.lastIndexOf('.') + 1 + 14
  assert.equal(raw[versionAt], '7')
  const wrongVersion = raw.slice(0, versionAt) + '4' + raw.slice(versionAt + 1)
  for (const value of [null, {}, 'PGX1', raw + '\n', ' ' + raw, raw + '.credentials', raw.toLowerCase(),
    raw.replace('PG-251', 'PG-252'), raw.replace('.H.', '.X.'), raw.replace('PGX1', 'PGX2'),
    wrongVersion, '<img onerror=alert(1)>', 'x'.repeat(5000)]) {
    assert.equal(inspectTransfer(b, value, now).error, 'format')
  }
  assert.equal(acceptTransfer(b, raw, '', live, now).error, 'review')
  assert.equal(acceptTransfer(b, raw, raw + 'changed', live, now).error, 'review')
  assert.equal(acceptTransfer(b, raw, raw, live, now + 86400000).error, 'time')
  assert.deepEqual(b, before)
})

test('a confirmed request preserves a default local main session and creates a new receiver assignment', t => {
  const a = desk(), b = desk()
  pg(b).sessionId = 'synthetic-private-main'
  addNote(b, pg(b), '已绑定独立的本机会话')
  const raw = outgoing(a, b)
  commit(b, acceptTransfer(b, raw, raw, trace(), now))
  assert.equal(pg(b).sessionId, 'synthetic-private-main')
  assert.equal(card(b).receiverSessionId, '')
  assert.match(card(b).id, /^H-/)
  assert.equal(card(b).kind, 'delegate')
  assert.equal(card(b).status, 'accepted')
  assert.equal(pg(b).se.id, 'SE-251')
  assert.deepEqual(pg(b).stories.map(s => s.id), ['ST-251-1', 'ST-251-2', 'ST-251-3', 'ST-251-4'])
  assert.equal(acceptTransfer(b, raw, raw, live, now).error, 'duplicate')
  assert.equal(inspectTransfer(b, outgoing(desk(), b), now).error, 'conflict')
  assert.equal(b.studio.cards.length, 1)
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('CREATE TABLE workspace (id INTEGER PRIMARY KEY, body TEXT)')
  const write = db.prepare('INSERT OR REPLACE INTO workspace VALUES (1,?)')
  write.run(JSON.stringify(b))
  assert.equal(checkHandoff(db, receiver, 'PG-251').ok, false)
  card(b).receiverSessionId = receiver
  write.run(JSON.stringify(b))
  assert.deepEqual(checkHandoff(db, receiver, 'PG-251'), { ok: true, id: 'PG-251', count: 4 })
  assert.equal(checkHandoff(db, pg(b).sessionId, 'PG-251').ok, false)
})

test('unrelated edits and conflicting cards survive without replacement even after preview', () => {
  for (const change of [
    b => { pg(b).criteria.push('local edit') },
    b => { pg(b).notes.push({ note: 'local edit' }) },
    b => { pg(b).title = 'changed locally' },
    b => { pg(b).extra = 'new' },
    b => { pg(b).stage = 'build' },
    b => { b.items.push({ ...pg(b), id: 'PG-999' }) },
    b => { b.studio = { cards: [{ id: 'H-1', issueId: 'PG-251', status: 'accepted', kind: 'delegate' }] } },
    b => { b.studio = { cards: [{ id: 'H-1', issueId: 'PG-251', status: 'pending' }] } },
    b => { b.studio = { projects: { 'PG-251': { draft: { title: 'work in progress' } } } } },
  ]) {
    const a = desk(), b = desk()
    const raw = outgoing(a, b)
    assert.equal(inspectTransfer(b, raw, now).kind, 'H')
    change(b)
    const before = structuredClone(b)
    assert.equal(acceptTransfer(b, raw, raw, live, now).error, 'conflict')
    assert.deepEqual(b, before)
  }
})

test('receipt requires a later successful result for the same unique call and receiver', () => {
  const { b } = received()
  for (const rows of [[], [call], [result], [{ ...call, tool: 'wrong' }, result],
    [call, { ...result, tool: 'wrong' }], [call, { ...result, correlation: 'different' }],
    [{ ...call, correlation: '' }, { ...result, correlation: '' }],
    [{ ...call, session: 'other' }, result], [call, { ...result, session: 'other' }],
    [call, { ...result, id: 18 }], [call, { ...result, seq: 10 }],
    [call, result, { ...call, id: 23, correlation: 'new' }], [call, result, { ...result, id: 23 }],
    [{ ...call, id: 17 }, { ...result, id: 18 }],
    ...['failed', 'received', 'unknown', 'cancelled', ''].map(status => [call, { ...result, status }])]) {
    assert.equal(draftReceipt(b, trace(...rows), now).error, 'trace')
  }
  assert.equal(draftReceipt(b, { ...live, connected: false }, now).error, 'trace')
  assert.deepEqual(transferEvidence(b, live), { call: 21, result: 22 })
  assert.equal(draftReceipt(b, live, now + 86400000).error, 'time')
  for (const change of [
    state => { state.personal = receiver },
    state => { pg(state).sessionId = receiver },
    state => { card(state).status = 'withdrawn' },
    state => { state.studio.cards.push({ ...card(state), id: 'H-other' }) },
  ]) {
    const copy = structuredClone(b)
    change(copy)
    assert.equal(draftReceipt(copy, live, now).error, 'trace')
  }
})

test('returning an untrusted declaration to the matching sender never modifies its board or approval', () => {
  const { a, b } = received()
  commit(b, draftReceipt(b, live, now))
  assert.equal(draftReceipt(b, live, now).existing, b.transfer.accepted.id)
  const reply = 'PGX1.R.PG-251.' + key(b) + '.' + key(a) + '.' + b.transfer.accepted.id
  const initial = structuredClone(a.items)
  assert.equal(inspectTransfer(a, reply.replace(key(b), key(desk())), now).error, 'unknown')
  assert.equal(inspectTransfer(b, reply, now).error, 'self')
  commit(a, acceptTransfer(a, reply, reply, trace(), now))
  assert.equal(acceptTransfer(a, reply, reply, trace(), now).error, 'duplicate')
  assert.equal(a.transfer.offers[0].received, true)
  assert.deepEqual(a.items, initial)
  assert.equal(a.studio, undefined)
  assert.deepEqual(a.transfer.history.map(row => row.kind), ['received', 'issue'])
  assert.deepEqual(b.transfer.history.map(row => row.kind), ['receipt', 'accept'])
})

// The view test passes only rendered code strings between its two isolated state objects.
function panel() {
  const state = structuredClone(seed())
  const ui = {}
  const navigated = []
  let fields
  const host = {
    set innerHTML(html) {
      this.markup = html
      fields = new Map()
      for (const match of html.matchAll(/<(input|textarea)\b([^>]*data-xfer="([^"]+)"[^>]*)>([^<]*)/g)) {
        const [, tag, attrs, name, text] = match
        fields.set(name, { value: tag === 'textarea' ? text : /value="([^"]*)"/.exec(attrs)?.[1] || '', focus() {} })
      }
      this.firstElementChild = {
        querySelector: selector => fields.get(/data-xfer="([^"]+)"/.exec(selector)?.[1]),
      }
    },
  }
  const ctx = {
    state, ui, live: () => trace(), icon: () => '', save: () => true,
    go: (...args) => navigated.push(args),
    esc: value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    render: () => renderTransfer(host, ctx),
  }
  ctx.render()
  return {
    ctx, host, state, navigated,
    get: name => fields.get(name)?.value,
    fill(name, value) { fields.get(name).value = value },
    click(name) {
      assert.match(host.markup, new RegExp('data-xfer="' + name + '"'))
      return host.firstElementChild.onclick({ target: { closest: () => ({ dataset: { xfer: name } }) } })
    },
  }
}

test('two isolated renderers exchange only fixed codes and require a manual DSH draft', async () => {
  const a = panel(), b = panel()
  const pair = b.get('pair')
  assert.match(pair, /^[a-f0-9]{8}-[a-f0-9]{4}$/)
  assert.notEqual(a.get('pair'), pair)
  pg(a.state).summary = 'private-free-text'
  pg(a.state).sessionId = 'private-main'
  a.fill('target', pair)
  await a.click('issue')
  const raw = a.get('outgoing')
  assert.match(raw, /^PGX1\.H\.PG-251\.[a-f0-9.-]{64}$/)
  assert.doesNotMatch(raw, /private|session|approval|owner|credential|token/i)
  b.fill('incoming', raw)
  await b.click('preview')
  assert.equal(b.state.studio, undefined)
  assert.equal(b.navigated.length, 0)
  await b.click('accept')
  assert.equal(card(b.state).receiverSessionId, '')
  assert.equal(b.navigated.length, 0)
  assert.equal(b.get('reply'), undefined)
  await b.click('receipt')
  assert.equal(b.get('reply'), undefined)
  await b.click('verify')
  assert.deepEqual(b.navigated, [['agent', {
    id: 'PG-251', assignment: card(b.state).id, draft: '核对交接 PG-251',
  }]])
  assert.equal(card(b.state).receiverSessionId, '')
  card(b.state).receiverSessionId = receiver
  b.ctx.live = () => live
  b.ctx.render()
  assert.match(b.host.markup, /data-xfer="verified"/)
  assert.equal(b.get('reply'), undefined)
  await b.click('receipt')
  const reply = b.get('reply')
  assert.match(reply, /^PGX1\.R\.PG-251\.[a-f0-9.-]{64}$/)
  assert.doesNotMatch(reply, /private|session|approval|owner|credential|token/i)
  a.fill('incoming', reply)
  await a.click('preview')
  assert.equal(a.state.transfer.offers[0].received, undefined)
  await a.click('accept')
  assert.match(a.host.markup, /data-xfer="received"/)
  assert.equal(pg(a.state).summary, 'private-free-text')
  assert.equal(pg(a.state).sessionId, 'private-main')
  assert.equal(a.navigated.length, 0)
})

test('a failed save rolls back the proposed board and does not expose an accepted delegation', async () => {
  const a = panel(), b = panel()
  a.fill('target', b.get('pair'))
  await a.click('issue')
  const before = structuredClone(b.state)
  b.fill('incoming', a.get('outgoing'))
  await b.click('preview')
  b.ctx.save = async () => false
  await b.click('accept')
  assert.deepEqual(b.state, before)
  assert.match(b.host.markup, /保存失败/)
  assert.doesNotMatch(b.host.markup, /data-xfer="accepted"/)
})
