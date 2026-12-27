// Test-only transport. The Swift window requests a gate operation on its own
// controls. A separately approved CUA driver must type the requested value.
// There is no OS input, DSH discovery, listening socket, or production hook here.
import { createInterface } from 'node:readline'
import { writeFileSync } from 'node:fs'
import { join, realpathSync } from 'node:path'
import { createCuaGate, CUA_TARGET } from '../../botgo/cua/index.mjs'

const root = realpathSync(process.argv[2])
const stop = new AbortController()
const report = { mode: 'native-mac-window-with-test-transport', dshNativeInput: false,
  confirmedValues: 0, requestedInputs: 0, inputAfterStop: 0, stopped: false, lateReadRejected: false, records: [] }
let gate, current, reading, writing, verified, windowId
function log(event) {
  report.records.push({ time: new Date().toISOString(), event })
  writeFileSync(join(root, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 })
}
async function run(test) {
  const delayed = test.action === 'delay'
  if (gate?.status().busy || !test.empty || (!delayed && report.requestedInputs) ||
      delayed && !report.confirmedValues || report.stopped) throw Error()
  const { marker } = test
  const label = '"BotGoProbe-' + marker + '"'
  const expected = 'BotGo-' + marker
  verified = false
  const window = {
    windowId,
    async getAccessibilityTree() {
      if (delayed) {
        reading = Promise.withResolvers()
        log('read_in_flight')
        console.log('waiting')
        await reading.promise
        log('late_read_returned')
      }
      return '- [1] AXTextField valueWritable=true ' + label + (verified ? ' = "' + expected + '"' : ' value=""')
    },
    async setValue(id, value) {
      report.requestedInputs++
      if (report.stopped) { report.inputAfterStop++; throw Error() }
      if (id !== '1' || value !== expected || delayed || writing) throw Error()
      writing = Promise.withResolvers()
      log('awaiting_external_cua_input')
      console.log('write')
      await writing.promise
      return { dispatched: verified }
    },
  }
  gate = createCuaGate({
    app: {
      appHandle: 'fixture-' + process.ppid,
      getWindows: () => [{ windowId, title: current.title, isOnScreen: current.visible, onCurrentSpace: null }],
      getWindow: id => id === windowId ? window : null,
    },
    windowId, marker, leaseRoot: root, signal: stop.signal, taskId: 'fixture',
    runId: delayed ? 'late' : 'input', timeoutMs: 120_000,
    confirm: scope => current === test && current.visible ? scope : null,
    isCurrent: () => current.marker === marker && current.visible && current.window === windowId && current.title === CUA_TARGET,
  })
  await gate.authorize()
  log('gate_authorized')
  try {
    await gate.probe()
    if (!verified || delayed || !current.matched) throw Error()
    report.confirmedValues++
    log('native_field_matched')
    console.log('verified')
  } catch (error) {
    if (error.message !== 'CUA_STOP' || !delayed || !report.stopped || report.inputAfterStop) throw error
    report.lateReadRejected = true
    log('late_callback_refused')
    console.log('stopped')
  }
}
function fail() {
  gate?.revoke()
  log('failed')
  console.log('failed')
}
const input = createInterface({ input: process.stdin })
input.on('line', line => {
  try {
    const test = JSON.parse(line)
    if (!windowId) windowId = test.window
    if (test.title !== CUA_TARGET || test.window !== windowId || !test.visible) throw Error()
    current = test
    switch (test.action) {
      case 'begin': case 'delay': run(test).catch(fail); break
      case 'verify':
        if (!writing || test.matched !== true) throw Error()
        verified = true
        writing.resolve()
        writing = undefined
        break
      case 'stop':
        if (!gate) throw Error()
        report.stopped = gate.emergencyStop().status === 'STOPPED'
        log('emergency_stop')
        reading?.resolve()
        writing?.resolve()
        break
      default: throw Error()
    }
  } catch { fail() }
})
input.on('close', () => { stop.abort(); reading?.resolve(); writing?.resolve() })
console.log('ready')
