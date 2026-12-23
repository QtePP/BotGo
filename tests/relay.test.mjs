import assert from 'node:assert/strict'
import test from 'node:test'
import { renderRelay, getRelaySummary } from '../modules/relay.mjs'
import { inboxFor, makeSample, newRelay, previewFor, receive, stepRelay, threadFor } from '../modules/relay-rules.mjs'

const items = Object.freeze([
  Object.freeze({ id: 'PG-251', version: 'v2.1', sessionId: 'session-251' }),
  Object.freeze({ id: 'PG-253', version: 'v1.2', sessionId: '' }),
])
const at = '10:23:55'
const step = (state, type, data = {}) => stepRelay(state, items, { type, ...data }, at).relay
const confirm = (state, id) => step(state, 'confirm', { preview: previewFor(state, items, id) })
const simulate = (state, key) => step(state, 'simulate', { key })
const bothWaiting = () => confirm(confirm(newRelay(), 'PG-251'), 'PG-253')

test('no dashboard work before rehearsal and no send from a preview alone', () => {
  assert.deepEqual(getRelaySummary({ items }), { pending: 0, resolved: 0, latest: '' })
  const state = newRelay()
  const preview = previewFor(state, items, 'PG-251')
  assert.match(preview.text, /PG-251（v2.1）/)
  assert.equal(state.events.length, 0)
  assert.equal(step(state, 'confirm'), state)
  assert.equal(simulate(state, 'PG-251'), state)
  for (const mutation of [{ to: 'other' }, { text: 'different wording' }, { ref: 'fake' }]) {
    assert.equal(step(state, 'confirm', { preview: { ...preview, ...mutation } }), state)
  }
  const sent = step(state, 'confirm', { preview })
  assert.equal(sent.events[0].text, preview.text)
  assert.equal(step(sent, 'confirm', { preview }), sent)
  assert.equal(getRelaySummary({ relay: sent, items }).pending, 1)
})

test('two questions for one contact stay separate even if replies arrive out of order', () => {
  const waiting = bothWaiting()
  assert.equal(waiting.events[0].to, waiting.events[1].to)
  assert.equal(getRelaySummary({ items, relay: waiting }).pending, 0)
  const ambiguous = simulate(waiting, 'plain')
  assert.equal(inboxFor(ambiguous)[0].text, '可以')
  assert.equal(getRelaySummary({ items, relay: ambiguous }).resolved, 0)
  for (const { id } of items) assert.equal(threadFor(ambiguous, items, id).answer, undefined)
  const first = simulate(ambiguous, 'PG-253')
  assert.equal(threadFor(first, items, 'PG-251').answer, undefined)
  assert.equal(threadFor(first, items, 'PG-253').answer.ref, waiting.events[1].id)
  const both = simulate(first, 'PG-251')
  assert.equal(threadFor(both, items, 'PG-251').answer.ref, waiting.events[0].id)
  const summary = getRelaySummary({ items, relay: both })
  assert.equal(summary.resolved, 2)
  assert.equal(summary.pending, 3)
  assert.match(summary.latest, /PG-251.*待人工续接/)
  const read = step(both, 'read', { id: inboxFor(both)[0].id })
  assert.equal(inboxFor(read).length, 0)
  assert.equal(getRelaySummary({ items, relay: read }).pending, 2)
  assert.equal(read.events[2].text, '可以')
  assert.equal(step(read, 'read', { id: both.events[2].id }), read)
})

test('old versions, other people, echoes, bots and false references cannot trigger a receipt', () => {
  const waiting = bothWaiting()
  for (const key of ['stale', 'stranger', 'echo', 'bot']) {
    const relay = simulate(waiting, key)
    assert.equal(relay.events.at(-1).route, 'held')
    assert.equal(getRelaySummary({ items, relay }).resolved, 0)
    assert.equal(inboxFor(relay).length, 0)
    for (const { id } of items) assert.equal(previewFor(relay, items, id), null)
  }
  const message = makeSample(waiting, items, 'PG-251')
  for (const patch of [{ issue: 'PG-253' }, { ref: 'nonexistent' }, { author: 'bot' }]) {
    const { relay } = receive(waiting, items, { ...message, ...patch }, at)
    assert.equal(relay.events.at(-1).route, 'held')
  }
  const modified = [{ ...items[0], version: 'v3' }, items[1]]
  const { relay } = receive(waiting, modified, message, at)
  assert.equal(relay.events.at(-1).route, 'held')
  assert.equal(previewFor(relay, modified, 'PG-251').version, 'v3')
  const single = newRelay()
  const preview = previewFor(single, items, 'PG-251')
  assert.equal(stepRelay(single, modified, { type: 'confirm', preview }, at).relay, single)
})

test('offline delivery retains IDs after reload and replay does not duplicate events', () => {
  const offline = step(bothWaiting(), 'offline')
  const queued = simulate(simulate(simulate(offline, 'plain'), 'PG-251'), 'PG-253')
  assert.equal(queued.backlog.length, 3)
  assert.equal(getRelaySummary({ items, relay: queued }).resolved, 0)
  assert.equal(step(queued, 'replay'), queued)
  const restored = step(JSON.parse(JSON.stringify(queued)), 'offline')
  assert.equal(restored.backlog.length, 0)
  assert.deepEqual(restored.events.slice(-3).map(e => e.id), queued.backlog.map(e => e.id))
  assert.equal(getRelaySummary({ items, relay: restored }).resolved, 2)
  assert.equal(inboxFor(restored).length, 1)
  assert.equal(step(restored, 'replay'), restored)
  for (const message of queued.backlog) assert.equal(receive(restored, items, message, at).relay, restored)
})

test('takeover suspends drafts and a confirmed receipt cannot initiate another conversation', () => {
  const answered = simulate(bothWaiting(), 'PG-251')
  const preview = previewFor(answered, items, 'PG-251')
  assert.equal(preview.kind, 'receipt')
  assert.equal(answered.events.filter(event => event.kind === 'receipt').length, 0)
  const manual = step(answered, 'manual')
  assert.equal(previewFor(manual, items, 'PG-251'), null)
  assert.equal(step(manual, 'confirm', { preview }), manual)
  const returned = step(manual, 'manual')
  assert.equal(step(returned, 'confirm', { preview }), returned)
  const receipt = confirm(returned, 'PG-251')
  assert.equal(previewFor(receipt, items, 'PG-251'), null)
  const reply = makeSample(receipt, items, 'PG-251')
  const intercepted = receive(receipt, items, { ...reply, ref: receipt.events.at(-1).id }, at).relay
  assert.equal(intercepted.events.at(-1).route, 'held')
  const followup = simulate(intercepted, 'PG-251')
  assert.equal(inboxFor(followup).length, 1)
  assert.equal(previewFor(followup, items, 'PG-251'), null)
  assert.equal(followup.events.filter(event => event.kind === 'receipt').length, 1)
})

test('the view escapes local data and only an explicit click opens a bound session draft', () => {
  const root = { querySelectorAll: () => [] }
  const host = { querySelector: () => root }
  const chats = []
  const state = { items: [{ ...items[0], sessionId: 's"><img src=x>' }, items[1]] }
  const ctx = {
    state, ui: {}, icon: () => '', save() {}, toast() {},
    esc: value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
    chat: (...args) => chats.push(args), render: () => renderRelay(host, ctx),
  }
  const click = (rly, id = '') => root.onclick({ target: { closest: () => ({ dataset: { rly, id } }) } })
  ctx.render()
  assert.doesNotMatch(host.innerHTML, /<img/)
  assert.match(host.innerHTML, /待绑定/)
  assert.equal(state.relay, undefined)
  for (const { id } of items) {
    click('preview', id)
    assert.match(host.innerHTML, /本人确认，模拟发送/)
    click('confirm', id)
    click('simulate')
  }
  assert.equal(chats.length, 0)
  assert.equal((host.innerHTML.match(/data-rly="continue"/g) || []).length, 1)
  click('continue', 'PG-253')
  assert.equal(chats.length, 0)
  click('continue', 'PG-251')
  assert.equal(chats[0][0], 'PG-251')
  assert.match(chats[0][1], /离线演练.*合成材料/)
  assert.match(chats[0][1], /详情返回曝光/)
  assert.doesNotMatch(chats[0][1], /PG-253/)
  assert.doesNotMatch(host.innerHTML, /<img/)
})
