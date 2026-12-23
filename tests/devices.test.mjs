/** Keyless checks for the offline display and its handoff to requirement evidence. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { compareDeviceEvents, predictDeviceSteps, recordDeviceReplay, renderDevices } from '../modules/devices.mjs'

const at = '2026-12-22T09:00:00.000Z'
const choice = { device: 'tablet', issueId: 'PG-253', mode: 'duplicate' }
const issueIds = ['PG-251', 'PG-252', 'PG-253']
const complete = (...events) => ({ ordered: true, complete: true, events })
const result = run => compareDeviceEvents(run.steps.map(step => step.event), run.capture)

test('PG-253 distinguishes the same content in another slot and another visibility interval', () => {
  const prediction = predictDeviceSteps('PG-253')
  assert.deepEqual(prediction.map(step => step.event), ['home', 'show_A1', 'show_B1', 'tap_A', 'detail', 'back', 'show_A2', 'exit'])
  assert.equal(prediction[1].control, prediction[6].control)
  assert.notEqual(prediction[1].control, prediction[2].control)
  const [run] = recordDeviceReplay(undefined, choice, at).runs
  assert.equal(run.synthetic, true)
  assert.equal(run.capture.events.length, prediction.length)
  assert.deepEqual(result(run), { code: 'ALERT', first: 3, duplicate: ['show_A1'], missing: ['show_B1'], extra: [] })
  run.capture.events[1] = 'changed'
  run.steps[0].event = 'changed'
  assert.deepEqual(predictDeviceSteps('PG-253'), prediction)
  assert.equal(recordDeviceReplay(undefined, choice, at).runs[0].capture.events[1], 'show_A1')
})

test('every device and requirement compares the captured order or keeps an absent window unknown', () => {
  for (const device of ['tablet', 'phone']) for (const issueId of issueIds) {
    for (const [mode, code, first] of [
      ['match', 'MATCH', null], ['order', 'ALERT', 7], ['duplicate', 'ALERT', 3], ['window', 'UNVERIFIED', null],
    ]) {
      const [run] = recordDeviceReplay(undefined, { device, issueId, mode }, at).runs
      const comparison = result(run)
      assert.deepEqual([comparison.code, comparison.first], [code, first], [device, issueId, mode].join(' / '))
      if (mode === 'window') assert.equal(run.capture, null)
      if (mode === 'order') {
        assert.deepEqual(comparison.missing, [])
        assert.deepEqual(comparison.duplicate, [])
      }
    }
  }
})

test('untrusted order, partial reports and unavailable capture cannot establish a mismatch or match', () => {
  const sample = complete('shown')
  for (const capture of [null, {}, { ...sample, complete: false }, { ...sample, ordered: false }, complete('')]) {
    assert.deepEqual(compareDeviceEvents(['shown'], capture), { code: 'UNVERIFIED', first: null })
  }
  assert.equal(compareDeviceEvents([], complete()).code, 'UNVERIFIED')
  assert.deepEqual(compareDeviceEvents(['shown'], complete()).missing, ['shown'])
})

test('counts preserve expected repetitions and detect appended events', () => {
  const expected = ['a', 'a', 'b']
  assert.equal(compareDeviceEvents(expected, complete(...expected)).code, 'MATCH')
  assert.equal(compareDeviceEvents(expected, complete('a', 'b', 'a')).first, 2)
  assert.deepEqual(compareDeviceEvents(expected, complete('a', 'b', 'b')), {
    code: 'ALERT', first: 2, missing: ['a'], duplicate: ['b'], extra: [],
  })
  assert.deepEqual(compareDeviceEvents(expected, complete('a', 'a', 'b', 'z')), {
    code: 'ALERT', first: 4, missing: [], duplicate: [], extra: ['z'],
  })
})

test('replays retain only synthetic snapshots and never mutate earlier records', () => {
  let history = recordDeviceReplay(undefined, choice, at)
  const initial = structuredClone(history)
  const previous = history
  for (let index = 1; index < 26; index++) history = recordDeviceReplay(history, { ...choice, device: 'phone', mode: 'match' }, at)
  assert.deepEqual(previous, initial)
  assert.equal(history.serial, 26)
  assert.equal(history.runs.length, 24)
  assert.equal(history.runs[0].id, 'SIM-0026')
  assert.equal(history.runs.at(-1).id, 'SIM-0003')
  assert.deepEqual(JSON.parse(JSON.stringify(history)), history)
})

test('unknown fixtures cannot start a synthetic run', () => {
  for (const invalid of [{ device: 'usb' }, { mode: 'live' }, { issueId: 'PG-999' }, { issueId: '__proto__' }]) {
    assert.throws(() => recordDeviceReplay(undefined, { ...choice, ...invalid }, at), RangeError)
  }
})

test('rendering, inspecting and navigating do not create a run or write acceptance state', () => {
  const root = { contains: () => true }
  const host = { firstElementChild: root, querySelector: () => null }
  const writes = [], navigation = []
  const ctx = {
    state: { items: issueIds.map(id => ({ id, title: id })) }, ui: {},
    save: () => writes.push(structuredClone(ctx.state)),
    go: (...args) => navigation.push(args), issue: (...args) => navigation.push(args),
    esc: String, icon: () => '',
  }
  const click = dataset => root.onclick({ target: { closest: () => ({ dataset }) } })
  const change = (key, value) => root.onchange({ target: { value, hasAttribute: name => key === name } })
  const initial = structuredClone(ctx.state.items)
  renderDevices(host, ctx)
  assert.match(host.innerHTML, /合成画面/)
  assert.match(host.innerHTML, /HDC、Hypium 和投屏均未接入/)
  click({ devDevice: 'phone' })
  click({ devHit: 'game' })
  assert.equal(ctx.ui.devices.issueId, 'PG-251')
  assert.match(host.innerHTML, /data-dev-node="game" aria-pressed="true"/)
  click({ devNode: 'slot-b' })
  click({ devAction: 'locate' })
  assert.match(host.innerHTML, /data-dev-step="3" aria-pressed="true"/)
  assert.equal(writes.length, 0)
  click({ devAction: 'replay' })
  assert.match(host.innerHTML, /data-dev-verdict="ALERT"/)
  change('data-dev-mode', 'window')
  assert.match(host.innerHTML, /data-dev-verdict="READY"/)
  click({ devAction: 'replay' })
  assert.match(host.innerHTML, /data-dev-verdict="UNVERIFIED"/)
  click({ devDevice: 'tablet' })
  change('data-dev-issue', 'PG-252')
  assert.match(host.innerHTML, /data-dev-verdict="READY"/)
  click({ devTab: 'history' })
  click({ devRun: 'SIM-0001' })
  assert.match(host.innerHTML, /data-dev-screen="phone"/)
  assert.match(host.innerHTML, /data-dev-verdict="ALERT"/)
  click({ devAction: 'evidence' })
  click({ devAction: 'hilog' })
  assert.deepEqual(navigation, [['PG-253', 'evidence', 'duplicate'], ['hilog']])
  assert.equal(writes.length, 2)
  assert.deepEqual(ctx.state.items, initial)
  assert.deepEqual(Object.keys(ctx.state), ['items', 'devices'])
  const malformed = { runs: [{ synthetic: false }], serial: 1 }
  ctx.state.devices = malformed
  renderDevices(host, ctx)
  assert.match(host.innerHTML, /已暂停回放/)
  assert.equal(ctx.state.devices, malformed)
})
