import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import {
  getRelaySummary, inboxFor, makeSample, newRelay, previewFor, receive, stepRelay, threadFor,
} from '../modules/relay-rules.mjs'
import { renderRelay } from '../modules/relay.mjs'
import { createReplyLedger } from '../runtime/plugins/desk/index.js'
import { matchesReply, replyDraft } from '../runtime/plugins/desk/reply.mjs'

const a = 'PG-251', b = 'PG-253'
const items = Object.freeze([a, b, 'PG-247'].map(id =>
  Object.freeze({ id, version: 'v2.1', sessionId: 'session-' + id })))
const step = (relay, type, data = {}) => stepRelay(relay, items, { type, ...data }, 'clock').relay
const send = (relay, id) => step(relay, 'confirm', { preview: previewFor(relay, items, id, 'same') })
const waiting = () => send(send(newRelay(), a), b)
const thread = (relay, id) => threadFor(relay, items, id)
const simulate = (relay, key) => step(relay, 'simulate', { key })
const close = (relay, id) => step(relay, 'close', { id, ref: thread(relay, id).sent.id })
const draft = (relay, id) => replyDraft({ items, relay }, id)

test('identical questions and answers never select the latest or the sole remaining session', () => {
  const start = waiting()
  const [first, last] = start.events
  assert.equal(first.text, last.text)
  assert.equal(first.to, last.to)
  assert.notEqual(first.sessionId, last.sessionId)
  assert.notEqual(first.id, last.id)
  assert.equal(makeSample(start, items, a).text, makeSample(start, items, b).text)
  for (const [cancelled, active] of [[a, b], [b, a]]) {
    const plain = simulate(start, 'plain')
    const one = close(plain, cancelled)
    const ambiguous = receive(one, items, { ...makeSample(one, items, active), ref: '' }, 'clock').relay
    assert.deepEqual(inboxFor(ambiguous).map(e => e.text), ['可以', '可以'])
    const late = simulate(ambiguous, cancelled)
    assert.equal(late.events.at(-1).route, 'held')
    assert.match(late.events.at(-1).detail, /已关闭/)
    for (const id of [a, b]) {
      assert.equal(thread(late, id).answer, undefined)
      assert.equal(draft(late, id), undefined)
      assert.equal(previewFor(late, items, id), null)
    }
    assert.equal(getRelaySummary({ items, relay: late }).resolved, 0)
    const exact = simulate(late, active)
    const result = draft(exact, active)
    assert.equal(result.resume.sessionId, thread(start, active).sent.sessionId)
    assert.equal(result.resume.questionId, thread(start, active).sent.id)
    assert.equal(result.resume.messageId, exact.events.at(-1).id)
    assert.ok(result.text.includes(first.text))
    assert.ok(!result.text.includes(cancelled))
    assert.equal(draft(exact, cancelled), undefined)
    assert.equal(step(exact, 'replay'), exact)
  }
})

test('wrong source, reference, issue, version, session and closed issues cannot create a continuation', () => {
  const start = waiting()
  const sample = makeSample(start, items, a)
  for (const patch of [
    { from: 'other' }, { author: 'automatic' }, { ref: start.events[1].id }, { issue: b },
    { version: 'v1' }, { sessionId: items[1].sessionId }, { sessionId: undefined },
  ]) {
    const { relay } = receive(start, items, { ...sample, ...patch }, 'clock')
    assert.equal(relay.events.at(-1).route, 'held')
    assert.equal(draft(relay, a), undefined)
    assert.equal(draft(relay, b), undefined)
    const altered = structuredClone(simulate(start, a))
    Object.assign(altered.events.at(-1), patch)
    assert.equal(draft(altered, a), undefined)
    assert.equal(previewFor(altered, items, a), null)
  }
  for (const patch of [
    { health: 'done' }, { status: 'cancelled' }, { status: 'closed' },
    { version: 'v2.2' }, { sessionId: items[1].sessionId },
  ]) {
    const changed = [{ ...items[0], ...patch }, ...items.slice(1)]
    assert.equal(receive(start, changed, sample, 'clock').relay.events.at(-1).route, 'held')
    assert.equal(replyDraft({ relay: simulate(start, a), items: changed }, a), undefined)
  }
  assert.equal(matchesReply({}, {}), false)
  const specific = step(newRelay(), 'confirm', { preview: previewFor(newRelay(), items, a) })
  const legacy = simulate(specific, a)
  const current = draft(legacy, a)
  delete legacy.events[1].sessionId
  assert.equal(draft(legacy, a), undefined)
  delete legacy.events[0].wording
  assert.deepEqual(draft(legacy, a), current)
  assert.equal(draft(close(legacy, a), a), undefined)
})

test('cancel consumes only the preview and close invalidates the question even after a receipt preview', () => {
  const start = newRelay()
  const preview = previewFor(start, items, a, 'same')
  const cancelled = step(start, 'cancel', { preview })
  assert.equal(getRelaySummary({ items, relay: cancelled }).pending, 0)
  assert.equal(step(cancelled, 'confirm', { preview }), cancelled)
  assert.equal(step(cancelled, 'simulate', { key: a }), cancelled)
  const sent = send(cancelled, a)
  assert.notEqual(thread(sent, a).sent.id, preview.id)
  const answered = simulate(sent, a)
  const receipt = previewFor(answered, items, a)
  const noReceipt = step(answered, 'cancel', { preview: receipt })
  assert.equal(step(noReceipt, 'confirm', { preview: receipt }), noReceipt)
  assert.deepEqual(draft(noReceipt, a), draft(answered, a))
  const again = previewFor(noReceipt, items, a)
  const closed = close(noReceipt, a)
  assert.equal(step(closed, 'confirm', { preview: again }), closed)
  assert.equal(draft(closed, a), undefined)
  assert.ok(!closed.events.some(event => event.kind === 'receipt'))
})

test('offline replies use original IDs after a close, a restart and a per-question reset', () => {
  const start = waiting()
  const [first, last] = start.events
  const queued = simulate(simulate(simulate(step(start, 'offline'), b), a), 'plain')
  const closed = close(queued, a)
  const reset = step(closed, 'reset', { id: a, ref: first.id })
  const resumed = step(JSON.parse(JSON.stringify(reset)), 'offline')
  assert.deepEqual(resumed.events.slice(-3).map(e => e.route), ['matched', 'held', 'inbox'])
  assert.equal(draft(resumed, b).resume.questionId, last.id)
  const next = send(resumed, a)
  assert.deepEqual(next.events.slice(0, 2), start.events)
  assert.notEqual(thread(next, a).sent.id, first.id)
  assert.equal(step(next, 'close', { id: a, ref: first.id }), next)
  assert.equal(step(next, 'close', { id: b, ref: first.id }), next)
  const late = receive(next, items, { ...makeSample(next, items, a), ref: first.id }, 'clock').relay
  assert.equal(late.events.at(-1).route, 'held')
  assert.equal(draft(late, a), undefined)
  assert.deepEqual(draft(late, b), draft(resumed, b))
  const answered = simulate(late, a)
  assert.equal(draft(answered, a).resume.questionId, thread(next, a).sent.id)
  for (const message of queued.backlog) assert.equal(receive(answered, items, message, 'clock').relay, answered)
})

test('closing one question blocks stale reservations and in-flight receipts without touching the other run', t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const state = { items, relay: simulate(simulate(waiting(), b), a) }
  const ledger = createReplyLedger(db, () => state)
  const requests = [a, b].map(id => {
    const { resume, text } = draft(state.relay, id)
    return { ...resume, text }
  })
  const original = state.relay
  state.relay = close(original, a)
  assert.throws(() => ledger.reserve(requests[0]), { http: 409 })
  assert.equal(ledger.rows().length, 0)
  state.relay = original
  const runs = requests.map(request => {
    const { requestId } = ledger.reserve(request)
    const emit = (type, seq, data) => ledger.observe(request.sessionId, { type, seq, data })
    emit('turn/start', 1, { turn: 1 })
    emit('user/message', 2, { role: 'user', source: { kind: 'user', rpcId: requestId },
      id: 'in', content: [{ type: 'text', text: request.text }] })
    return () => {
      emit('assistant/message', 3, { turn: 1, message: { role: 'assistant', source: { kind: 'model' },
        id: 'out', content: [{ type: 'text', text: '合成回合' }] } })
      emit('turn/end', 4, { turn: 1, reason: { kind: 'completed' } })
      return ledger.rows().find(row => row.requestId === requestId)
    }
  })
  state.relay = close(state.relay, a)
  const blocked = runs[0]()
  assert.equal(blocked.status, 'unverified')
  assert.equal(blocked.runReceiptId, null)
  const completed = runs[1]()
  assert.ok(matchesReply(draft(state.relay, b).resume, completed))
  assert.match(completed.runReceiptId, /^PG-R-[a-f0-9]{64}$/)
  assert.deepEqual(runs[1](), completed)
  for (const request of requests) assert.throws(() => ledger.reserve(request), { http: 409 })
  assert.equal(ledger.rows().length, 2)
})

test('the page rejects clicks on cancelled previews and disables stale destinations without changing unrelated drafts', () => {
  const root = { querySelectorAll: () => [] }, host = { querySelector: () => root }
  const chats = []
  const other = { id: 'PG-247', draft: '另一条会话的草稿' }
  const ctx = {
    state: { items }, ui: { agent: other }, esc: String, icon: () => '', save() {}, toast() {},
    render: () => renderRelay(host, ctx), chat: (...args) => chats.push(args),
  }
  const click = (rly, id = '', ref) => root.onclick({ target: { closest: () => ({ dataset: { rly, id, ref } }) } })
  ctx.render()
  click('preview-same', a)
  const cancelled = ctx.ui.relay.preview.id
  root.onkeydown({ key: 'Escape', stopPropagation() {} })
  click('preview-same', a)
  click('confirm', a, cancelled)
  assert.equal(ctx.state.relay.events.length, 1)
  assert.equal(ctx.state.relay.events[0].kind, 'cancel-preview')
  click('confirm', a, ctx.ui.relay.preview.id)
  click('preview-same', b)
  click('confirm', b, ctx.ui.relay.preview.id)
  const q1 = thread(ctx.state.relay, a).sent, q2 = thread(ctx.state.relay, b).sent
  assert.equal(q1.text, q2.text)
  click('simulate')
  click('close', a, q1.id)
  assert.equal(ctx.ui.agent, other)
  assert.match(host.innerHTML, /重置此题/)
  click('continue', a, q1.id)
  click('continue', b, q1.id)
  assert.deepEqual(chats, [])
  click('continue', b, q2.id)
  assert.equal(chats.length, 1)
  assert.equal(chats[0][2].sessionId, items[1].sessionId)
  click('reset', a, q1.id)
  assert.equal(thread(ctx.state.relay, a).sent, undefined)
  assert.equal(thread(ctx.state.relay, b).sent, q2)
})
