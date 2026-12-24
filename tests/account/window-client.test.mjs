import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { setImmediate as drain } from 'node:timers/promises'

// Exercise the production entry and SuperAgent handlers without a server, React runtime or real profiles.
async function client(t, hold, required = true) {
  const calls = [], posts = [], listeners = new Set(), effects = [], slots = new Map()
  const delayed = Promise.withResolvers()
  const wait = async (name, signal) => {
    calls.push({ name, signal })
    if (name === hold) await delayed.promise
  }
  let plugin
  const win = {
    __paymentGoAccountRequired: required,
    __ModuleLoader__: { load(value) { plugin = value } },
    chrome: { webview: {
      postMessage: command => posts.push(command),
      addEventListener: (_, fn) => listeners.add(fn),
      removeEventListener: (_, fn) => listeners.delete(fn),
    } },
  }
  win.top = win
  const doc = {
    documentElement: { dataset: {} }, head: { append() {} },
    createElement: () => ({ remove() {} }), addEventListener() {}, removeEventListener() {},
  }
  const previous = globalThis.fetch
  globalThis.window = win
  globalThis.document = doc
  globalThis.fetch = async (url, options) => {
    const name = url.slice('/api/paymentgo/'.length)
    await wait(name, options.signal)
    const values = { state: { value: null, rev: 0 }, save: { rev: 1 }, trace: { trace: [] }, scope: { path: 'demo' } }
    return { ok: true, json: async () => values[name] }
  }
  t.after(() => {
    for (const dispose of effects.reverse()) dispose()
    globalThis.fetch = previous
    delete globalThis.window
    delete globalThis.document
    assert.equal(listeners.size, 0)
  })
  const css = registerHooks({ load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: 'export default ""', shortCircuit: true }
    return next(url, context)
  } })
  try { await import('../../ui/client.mjs?fixture=' + hold + required) }
  finally { css.deregister() }

  const ask = { value: '' }, submit = {}
  const fields = { '#pg-ask': ask, '#pg-target': { value: '' }, '[data-route]': {}, '[data-pg-action=submit]': submit }
  const body = { querySelector: key => fields[key], querySelectorAll: () => [] }
  const shell = { '.pg-page': body, '[data-pg-action="submit"]': submit, '[data-pg-account="details"]': {} }
  const host = {
    dataset: {}, isConnected: true, replaceChildren() { this.innerHTML = '' },
    querySelector: key => shell[key], querySelectorAll: () => [],
  }
  const react = {
    createElement() {}, useRef: () => ({ current: host }), useLayoutEffect: enter => effects.push(enter()),
  }
  plugin.factory(() => react).apply({
    effect: start => effects.push(start()),
    slots: {
      inject: (_, register) => register(),
      register(options, component) { if (options.name === 'main') slots.set(options.key, component) },
      entriesOfSlot: () => [],
    },
    workspaces: { async create() { await wait('create'); return { workspaceId: 'test-workspace' } } },
    uiWorkspace: {
      async connectWorkspace() { await wait('connect'); return 'test-session' },
      openSession() { calls.push({ name: 'open' }) },
    },
    sessions: {
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} },
      using: (_id, _options, use) => use({ ready: wait('ready').then(() => ({
        session: { async prompt() { await wait('prompt'); return { ok: true, value: { accepted: true } } } },
      })) }),
    },
  })
  assert.equal(slots.size, 7)
  slots.get('pg-agent')()
  function publish(revision, signedIn) {
    const data = { type: 'paymentgo.auth.snapshot', revision, phase: signedIn ? 'signedIn' : 'signedOut',
      accountId: signedIn ? 'demo-A' : null, displayName: signedIn ? '演练甲' : null, reason: signedIn ? null : 'session_revoked' }
    for (const receive of listeners) receive({ data })
  }
  if (required) {
    assert.deepEqual(calls, [])
    publish(1, true)
  }
  await drain()
  assert.deepEqual(posts, required ? ['paymentgo.auth.read'] : [])
  if (!['state', 'save', 'trace'].includes(hold)) {
    assert.equal(host.innerHTML.includes('data-pg-account="details"'), required)
    ask.value = '合成测试'
    ask.oninput()
    submit.onclick()
    await drain()
  }
  return { host, calls, invalidate: () => publish(2, false), release: delayed.resolve }
}

for (const point of ['state', 'save', 'trace', 'scope', 'create', 'connect', 'ready', 'prompt']) {
  test('账号在 ' + point + ' 等待时失效，迟到的结果不再触发后续操作', async t => {
    const f = await client(t, point)
    const blocked = f.calls.find(call => call.name === point)
    assert.ok(blocked)
    const count = f.calls.length
    f.invalidate()
    assert.match(f.host.innerHTML, /登录已失效/)
    assert.doesNotMatch(f.host.innerHTML, /演练甲|pg-shell/)
    if (blocked.signal) assert.equal(blocked.signal.aborted, true)
    f.release()
    await drain()
    assert.equal(f.calls.length, count)
    assert.equal(f.calls.some(call => call.name === 'open'), false)
    assert.match(f.host.innerHTML, /登录已失效/)
  })
}

for (const required of [false, true]) {
  test((required ? '账号模式' : '纯演练') + '正常提交只发送并打开一次会话', async t => {
    const f = await client(t, 'none', required)
    const submitted = f.calls.map(call => call.name).filter(name => ['prompt', 'open'].includes(name))
    assert.deepEqual(submitted, ['prompt', 'open'])
  })
}
