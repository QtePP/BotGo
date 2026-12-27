import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CUA_TARGET, createCuaGate } from '../botgo/cua/index.mjs'

// No provider, desktop, profile, or persisted permission is opened by the fixture.
function fixture(t) {
  const leaseRoot = realpathSync(mkdtempSync(join(tmpdir(), 'botgo-cua-')))
  const life = new AbortController()
  t.after(() => { life.abort(); rmSync(leaseRoot, { recursive: true, force: true }) })
  const marker = randomBytes(16).toString('hex')
  const log = []
  const window = {
    windowId: 'win-5',
    tree: () => '- [1] AXWindow\n  - [7] AXTextField focused valueWritable=true selectionWritable=true "BotGoProbe-' +
      marker + '" ' + (window.value ? '= "' + window.value + '"' : 'value=""'),
    getAccessibilityTree() { log.push('read'); return window.tree() },
    setValue(id, value) {
      log.push('write')
      assert.equal(id, '7')
      window.value = value
      return { dispatched: true }
    },
  }
  const app = {
    appHandle: 'application-8',
    getWindows: () => [{ windowId: window.windowId, title: CUA_TARGET, isOnScreen: true, onCurrentSpace: true }],
    getWindow: id => { assert.equal(id, 'win-5'); return window },
  }
  const options = {
    app, windowId: window.windowId, marker, taskId: 'synthetic', runId: 'run-1',
    leaseRoot, isCurrent: () => true, confirm: scope => scope, signal: life.signal,
  }
  return { options, life, app, window, log, marker }
}

test('BotGo desktop is blocked by default and JSON cannot provide host consent', async t => {
  const lock = createCuaGate()
  assert.deepEqual(lock.status(), {
    status: 'BLOCKED', enabled: false, reason: '未接入经本人确认的原生测试窗口',
    target: CUA_TARGET, busy: false,
  })
  await assert.rejects(lock.authorize({ approved: true }), /HOST_ONLY/)
  await assert.rejects(lock.probe(), /UNAVAILABLE/)
  const { options, log } = fixture(t)
  for (const confirm of [() => true, scope => ({ ...scope }), () => null]) {
    const gate = createCuaGate({ ...options, confirm })
    await assert.rejects(gate.authorize(), /DENIED/)
    assert.equal(gate.status().enabled, false)
  }
  assert.deepEqual(log, [])
})

test('only the approved marker can be set, with fresh readback and no automatic retry', async t => {
  const { options, window, log, marker } = fixture(t)
  const g = createCuaGate(options)
  assert.equal((await g.authorize()).status, 'READY')
  await assert.rejects(g.probe('arbitrary input'), /HOST_ONLY/)
  assert.deepEqual(await g.probe(), { verified: true, writes: 1 })
  assert.equal(window.value, 'BotGo-' + marker)
  assert.equal(g.status().status, 'STOPPED')
  await assert.rejects(g.probe(), /UNAVAILABLE/)
  await assert.rejects(g.authorize(), /UNAVAILABLE/)
  assert.deepEqual(log, ['read', 'write', 'read'])
  assert(!JSON.stringify(g.status()).includes(marker))
})

test('a second host cannot take the same desktop lease', async t => {
  const { options } = fixture(t)
  const a = createCuaGate(options)
  const b = createCuaGate(options)
  await a.authorize()
  await assert.rejects(b.authorize(), /BUSY/)
  const connection = new DatabaseSync(join(options.leaseRoot, 'botgo-cua-lease.sqlite'))
  try {
    assert.throws(() => connection.exec('BEGIN EXCLUSIVE'), /locked/)
    a.revoke()
    connection.exec('BEGIN EXCLUSIVE')
    await assert.rejects(createCuaGate(options).authorize(), /BUSY/)
  } finally { connection.close() }
  const c = createCuaGate(options)
  await c.authorize()
  c.emergencyStop()
})

test('approval expires and a late confirmation or new desktop does not revive the lease', async t => {
  const { options, log } = fixture(t)
  const late = Promise.withResolvers()
  const gate = createCuaGate({ ...options, confirm: async scope => { await late.promise; return scope } })
  const attempt = gate.authorize()
  assert.equal(gate.emergencyStop().status, 'STOPPED')
  late.resolve()
  await assert.rejects(attempt, /CUA_STOP/)
  assert.deepEqual(log, [])
  const short = createCuaGate({ ...options, timeoutMs: 5 })
  await short.authorize()
  await new Promise(resolve => setTimeout(resolve, 25))
  assert.equal(short.status().status, 'BLOCKED')
  await assert.rejects(short.probe(), /UNAVAILABLE/)
})

test('window, application and ownership are checked again after approval', async t => {
  for (const mode of ['handle', 'window', 'title', 'hidden', 'duplicate', 'owner']) {
    const { options, app, log } = fixture(t)
    let owner = true
    const gate = createCuaGate({ ...options, isCurrent: () => owner })
    await gate.authorize()
    const [row] = app.getWindows()
    if (mode === 'handle') app.appHandle = 'replacement'
    if (mode === 'window') row.windowId = 'replacement'
    if (mode === 'title') row.title = 'other'
    if (mode === 'hidden') row.isOnScreen = false
    if (mode === 'owner') owner = false
    app.getWindows = () => mode === 'duplicate' ? [row, row] : [row]
    await assert.rejects(gate.probe(), /CHANGED/)
    assert.deepEqual(log, [])
  }
})

test('invalid, incomplete, secure or filled fields are never touched', async t => {
  for (const mode of ['missing', 'ambiguous', 'disabled', 'secure', 'edited', 'truncated']) {
    const { options, window, log, marker } = fixture(t)
    const gate = createCuaGate(options)
    await gate.authorize()
    const tree = window.tree()
    window.tree = () => ({
      missing: tree.replace(marker, 'wrong'), ambiguous: tree + '\n' + tree,
      disabled: tree.replace('focused', 'disabled'),
      secure: tree.replace('focused', 'subrole=AXSecureTextField'),
      edited: tree.replace('value=""', '= "user input"'), truncated: tree + '\n[truncated]',
    })[mode]
    await assert.rejects(gate.probe(), /CHANGED/)
    assert.deepEqual(log, ['read'])
  }
})

test('a stop during the lookup prevents input even if a valid element arrives later', async t => {
  const { options, window, log } = fixture(t)
  const reading = Promise.withResolvers()
  const resume = Promise.withResolvers()
  window.getAccessibilityTree = async () => {
    reading.resolve()
    await resume.promise
    return window.tree()
  }
  const g = createCuaGate(options)
  await g.authorize()
  const pending = g.probe()
  await reading.promise
  assert.equal(g.status().status, 'ACTIVE')
  assert.equal(g.emergencyStop().status, 'STOPPED')
  await assert.rejects(createCuaGate(options).authorize(), /BUSY/)
  resume.resolve()
  await assert.rejects(pending, /CUA_STOP/)
  assert.deepEqual(log, [])
  assert.equal(g.status().busy, false)
})

test('disconnect during native dispatch invalidates its result and suppresses further calls', async t => {
  const { options, life, window, log } = fixture(t)
  const submitted = Promise.withResolvers()
  const delivery = Promise.withResolvers()
  window.setValue = () => { submitted.resolve(); return delivery.promise }
  const gate = createCuaGate(options)
  await gate.authorize()
  const pending = gate.probe()
  await submitted.promise
  life.abort()
  assert.equal(gate.status().status, 'BLOCKED')
  delivery.resolve({ dispatched: true })
  await assert.rejects(pending, /DISCONNECTED/)
  assert.deepEqual(log, ['read'])
})

test('dispatch is not verification and native errors are redacted', async t => {
  for (const outcome of ['unchanged', 'error', 'ignored']) {
    const { options, marker, window } = fixture(t)
    window.setValue = () => {
      if (outcome === 'error') throw Error('private native data ' + marker)
      return { dispatched: outcome !== 'ignored' }
    }
    const gate = createCuaGate(options)
    await gate.authorize()
    await assert.rejects(gate.probe(), error => /^CUA_(CHANGED|FAILED)$/.test(error.message))
    assert(!JSON.stringify(gate.status()).includes(marker))
    await assert.rejects(gate.probe(), /UNAVAILABLE/)
  }
})

// Optional real DSH API + in-memory native transport, never a live desktop.
if (process.env.BOTGO_CUA_BRIDGE) {
  test('locked DSH connectCua applies window and snapshot IDs (synthetic native transport)', async t => {
    const entry = process.env.BOTGO_CUA_BRIDGE
    const pkg = JSON.parse(readFileSync(join(entry, 'package.json'), 'utf8'))
    assert.equal(pkg.name, '@deepseek-ai/dsh-cua')
    assert.equal(pkg.version, '0.4.0-alpha.1')
    const { connectCua } = await import(pathToFileURL(join(entry, 'lib/bridge.js')).href)
    const { options, marker } = fixture(t)
    const list = [{
      windowId: options.windowId, title: CUA_TARGET, appName: 'Synthetic fixture',
      bounds: { x: 0, y: 0, width: 630, height: 460 }, isOnScreen: true, onCurrentSpace: null,
    }]
    const appHandle = 'app-77'
    let value = '', calls = 0, reads = 0
    const api = connectCua(() => async ({ method, params }) => {
      if (method === 'getCapabilities') return {
        platform: 'windows', permissions: { accessibility: true, screenRecording: false },
        appLevelAccessibility: false, keyboard: ['window'], sessionLocked: false,
        methods: ['getState', 'setValue'], coordinateSpace: 'screenshot-pixels', browser: false,
      }
      if (method === 'getApp') return { appHandle, name: 'Fixture', running: true }
      assert.equal(params.appHandle, appHandle)
      if (method === 'listWindows') return list
      assert.equal(params.windowId, options.windowId)
      if (method === 'getState') {
        return { appHandle, windowId: options.windowId, snapshotId: 'snap-' + (++reads), windows: list,
          tree: '- [1/4/3] Edit valueWritable=true "BotGoProbe-' + marker + '" = "' + value + '"', truncated: false }
      }
      if (method === 'setValue') {
        assert.equal(params.snapshotId, 'snap-1')
        assert.equal(params.elementId, '1/4/3')
        value = params.value
        calls++
        return { dispatched: true }
      }
      assert.fail('Unexpected method: ' + method)
    })
    const app = await api.getApp('test.only')
    const gate = createCuaGate({ ...options, app })
    await gate.authorize()
    await gate.probe()
    assert.deepEqual([calls, reads, value], [1, 2, 'BotGo-' + marker])
  })
}
