import assert from 'node:assert/strict'
import test from 'node:test'
import * as connectors from '../runtime/plugins/connectors/index.js'

const path = '/api/paymentgo/connectors'
const owner = { principal: { kind: 'owner' }, signal: new AbortController().signal }
const origin = 'http://127.0.0.1:31234'

// Standalone tests exercise the plugin without opening a port or requiring app dependencies.
function fixture(t) {
  const active = new Map()
  function register(key, value) {
    assert.equal(active.has(key), false)
    active.set(key, value)
    return () => active.delete(key)
  }
  const effects = []
  const ctx = {
    effect(setup) { for (const dispose of setup()) effects.push(dispose) },
    provide: register, on: register,
    webServer: { getOrigin: () => origin, register: route => register(route.path, route) },
  }
  function unload() {
    while (effects.length) effects.pop()()
  }
  connectors.apply(ctx)
  t.after(unload)
  return { active, unload, service: active.get('paymentgoConnectors') }
}

test('discovery distinguishes local services, synthetic previews and unavailable devices', t => {
  const { service } = fixture(t)
  const page = service.list()
  assert.deepEqual(Object.keys(page), ['version', 'rows'])
  assert.equal(page.version, 1)
  assert.deepEqual(page.rows.map(r => [r.id, r.mode]), [
    ['auth', 'local'], ['chat', 'rehearsal'], ['devops', 'rehearsal'], ['model', 'rehearsal'],
    ['device', 'unavailable'], ['knowledge', 'local'], ['portal', 'rehearsal'],
  ])
  for (const row of page.rows) {
    assert.deepEqual(Object.keys(row).sort(), ['available', 'description', 'id', 'label', 'mode', 'provider'])
    assert.equal(row.available, row.mode !== 'unavailable')
    assert.ok(row.provider && row.label && row.description)
    if (row.mode === 'rehearsal') {
      const sample = service.preview(row.id)
      assert.equal(sample.synthetic, true)
      assert.equal(sample.id, row.id)
      assert.ok(sample.text.length > 0)
    } else assert.throws(() => service.preview(row.id), TypeError)
  }
  assert.throws(() => { page.rows[0].available = false }, TypeError)
  assert.throws(() => page.rows.push(null), TypeError)
  assert.throws(() => service.list('extra'), TypeError)
  for (const bad of [null, 'unknown', '__proto__', ['chat'], { id: 'chat' }]) {
    assert.throws(() => service.preview(bad), TypeError)
  }
  assert.throws(() => service.preview('chat', { recipient: 'private-test-sentinel' }), TypeError)
})

test('case summaries accept only bounded status arrays and never evaluate entry getters', t => {
  const { service } = fixture(t)
  const states = Object.freeze(['pending', 'accepted', 'pending', 'returned'])
  assert.deepEqual(service.summarizeCases(states), { total: 4, pending: 2, accepted: 1, returned: 1 })
  assert.equal(service.summarizeCases([]).total, 0)
  assert.equal(service.summarizeCases(Array(10000).fill('accepted')).accepted, 10000)
  const accessor = Object.defineProperty([], 0, { get() { assert.fail('unexpected value access') } })
  for (const bad of [null, {}, 'pending', new Array(1), accessor, Object.assign([], { extra: true }),
    ['__proto__'], ['constructor'], ['unknown'], [{ status: 'accepted' }], Array(10001).fill('returned')]) {
    assert.throws(() => service.summarizeCases(bad), TypeError)
  }
  assert.throws(() => service.summarizeCases([], 'extra'), TypeError)
})

test('only event types affect in-memory counts and unloading revokes every registration', t => {
  const { active, service, unload } = fixture(t)
  const before = service.summary()
  const session = { get id() { assert.fail('unexpected identity access') } }
  for (const type of ['turn/start', 'user/message', 'tool/call', 'tool/result', 'turn/end', 'turn/end']) {
    active.get('session/event')(session, { type, get data() { assert.fail('unexpected payload access') } })
  }
  assert.equal(before.turnsEnded, 0)
  assert.deepEqual(service.summary(), { turnsStarted: 1, turnsEnded: 2, toolsCalled: 1, toolResults: 1 })
  assert.match(service.list().rows.find(r => r.id === 'model').description, /2 次回合结束/)
  assert.throws(() => service.summary('extra'), TypeError)
  unload()
  assert.equal(active.size, 0)
  for (const operation of [service.summary, service.list, () => service.preview('chat'), () => service.summarizeCases([])]) {
    assert.throws(operation, /已卸载/)
  }
})

test('the exact route restricts owner, host, origin, method, parameters and body', t => {
  const { active, service } = fixture(t)
  const route = active.get(path)
  assert.equal(route.kind, 'exact')
  assert.equal(route.auth, 'required')
  function call(peer, options = {}) {
    const response = {}
    route.handler({
      method: options.method ?? 'GET', url: options.url ?? path,
      headers: { host: new URL(origin).host, 'x-pg-local': '1', ...options.headers },
    }, {
      writeHead(status, headers) { Object.assign(response, { status, headers }) },
      end(body) { response.body = JSON.parse(body) },
    }, peer)
    assert.equal(response.headers['Cache-Control'], 'no-store')
    if (response.status !== 200) assert.deepEqual(Object.keys(response.body), ['error'])
    return response
  }
  assert.deepEqual(call(owner, { headers: { origin } }).body, service.list())
  for (const peer of [undefined, {}, { principal: { kind: 'guest' } }, { ...owner, signal: AbortSignal.abort() }]) {
    assert.equal(call(peer).status, 403)
  }
  for (const headers of [{ host: '127.0.0.1:9' }, { host: 'localhost:31234' }, { origin: 'null' }, { 'x-pg-local': undefined }]) {
    assert.equal(call(owner, { headers }).status, 403)
  }
  for (const method of ['POST', 'HEAD', 'OPTIONS']) assert.equal(call(owner, { method }).status, 405)
  assert.equal(call(owner, { url: path + '?extra=1' }).status, 400)
  for (const headers of [{ 'content-length': '1' }, { 'transfer-encoding': 'chunked' }]) {
    assert.equal(call(owner, { headers }).status, 400)
  }
  assert.throws(() => connectors.apply({ webServer: { getOrigin: () => 'http://localhost:31234' } }), /仅支持本机/)
})

// Opt in only with the staged runtime. The authorization fixture is process-local and has no credentials.
if (process.env.PG_CONNECTORS_HTTP_TEST === '1') {
  test('real Cordis and DSH WebServer enforce admission and revoke the route on unload', { timeout: 10000 }, async t => {
    const { Context } = await import('../runtime/node_modules/@deepseek-ai/cordis/lib/index.js')
    const { WebServer } = await import('../runtime/node_modules/@deepseek-ai/dsh-host-webserver/lib/index.js')
    const ctx = new Context()
    t.after(() => ctx.fiber.dispose())
    await ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 })
    let admission = { kind: 'deny', status: 401 }
    const policies = []
    ctx.on('webserver/authorize', (_request, policy) => {
      policies.push(policy)
      return admission
    })
    const seen = []
    const consumer = await ctx.plugin({ inject: ['paymentgoConnectors'], apply(scope) { seen.push(scope.paymentgoConnectors) } })
    assert.equal(seen.length, 0)
    const plugin = await ctx.plugin(connectors)
    await consumer.await()
    const url = ctx.webServer.getOrigin() + path
    const get = (options = {}) => fetch(url, { redirect: 'error', headers: { 'X-Pg-Local': '1' }, ...options })
    assert.equal((await get()).status, 401)
    admission = { kind: 'allow', peer: { ...owner, principal: { kind: 'guest' } } }
    assert.equal((await get()).status, 403)
    admission = { kind: 'allow', peer: owner }
    assert.equal((await get({ headers: {} })).status, 403)
    assert.equal((await get({ method: 'POST' })).status, 405)
    ctx.emit('session/event', {}, { type: 'turn/end' })
    assert.equal(seen[0].summary().turnsEnded, 1)
    const response = await get()
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), seen[0].list())
    assert.deepEqual(policies, Array(5).fill('required'))
    await plugin.restart()
    await consumer.await()
    assert.throws(() => seen[0].summary(), /已卸载/)
    assert.equal(seen[1].summary().turnsEnded, 0)
    await plugin.dispose()
    assert.equal(ctx.get('paymentgoConnectors'), undefined)
    assert.equal((await get()).status, 404)
  })
}
