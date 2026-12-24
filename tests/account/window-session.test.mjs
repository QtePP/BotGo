import { test } from 'node:test'
import assert from 'node:assert/strict'
import { windowSession, parseSnapshot } from '../../ui/account/WindowSession.ts'

function snapshot(revision, phase = 'signedOut', id = 'alice') {
  return {
    type: 'paymentgo.auth.snapshot', revision, phase,
    accountId: phase === 'signedIn' ? id : null,
    displayName: phase === 'signedIn' ? '员工 ' + id : null,
    reason: null,
  }
}

function channel() {
  const handlers = new Set()
  const messages = []
  return {
    handlers, messages,
    addEventListener(type, listener) { assert.equal(type, 'message'); handlers.add(listener) },
    removeEventListener(type, listener) { assert.equal(type, 'message'); handlers.delete(listener) },
    postMessage(value) { messages.push(value) },
    push(data) { for (const listener of handlers) listener({ data }) },
  }
}

test('冷启动先订阅，宿主同步回复不会丢失，重载不继承网页状态', () => {
  const port = channel()
  let host = snapshot(8, 'signedIn')
  port.postMessage = value => {
    assert.equal(value, 'paymentgo.auth.read')
    port.push(host)
  }
  const first = windowSession(port)
  assert.deepEqual(first.getSnapshot(), host)
  first.dispose()
  assert.equal(port.handlers.size, 0)
  host = snapshot(0)
  const next = windowSession(port)
  assert.notEqual(first, next)
  assert.deepEqual(next.getSnapshot(), host)
})

test('重复创建和卸载订阅只保留一个宿主监听，不重复 read 或重复通知', () => {
  const port = channel()
  const store = windowSession(port)
  let count = 0
  const notify = () => { count++ }
  for (let i = 0; i < 100; i++) {
    assert.equal(store, windowSession(port))
    const remove = store.subscribe(notify)
    remove()
    remove()
  }
  const one = store.subscribe(notify)
  const two = store.subscribe(notify)
  assert.equal(port.handlers.size, 1)
  assert.deepEqual(port.messages, ['paymentgo.auth.read'])
  port.push(snapshot(0))
  assert.equal(count, 1)
  one()
  port.push(snapshot(1, 'waiting'))
  assert.equal(count, 2)
  two()
  port.push(snapshot(2, 'signedIn'))
  assert.equal(count, 2)
  assert.equal(store.getSnapshot().phase, 'signedIn')
})

test('只接受六字段纯数据快照，拒绝 token、多余字段、非法版本、账号和阶段', () => {
  const row = snapshot(10, 'signedIn')
  for (const bad of [
    null, [], JSON.stringify(row), { ...row, type: 'other' }, { ...row, token: 'fixture' },
    { ...row, accessToken: 'fixture' }, { ...row, [Symbol()]: 'fixture' },
    { ...row, revision: -1 }, { ...row, revision: 1.5 }, { ...row, revision: Infinity },
    { ...row, revision: 2 ** 53 }, { ...row, revision: '1' },
    { ...row, accountId: null }, { ...row, displayName: ' ' }, { ...row, reason: {} },
    { ...row, phase: 'waiting' }, { ...row, phase: 'unknown' },
    { ...snapshot(2), phase: 'unknown' }, { ...snapshot(2), displayName: 'extra' },
    { ...row, get displayName() { throw Error('不可调用访问器') } },
    Object.assign(Object.create({ token: 'fixture' }), row),
    Object.fromEntries(Object.entries(row).slice(0, -1)),
  ]) assert.equal(parseSnapshot(bad), null)
  const parsed = parseSnapshot(row)
  row.displayName = 'changed'
  assert.equal(parsed.displayName, '员工 alice')
  assert.equal(Object.isFrozen(parsed), true)
})

test('非法高版本不占用版本号，重复、迟到和同号不同账号均不能替换当前快照', () => {
  const port = channel()
  const store = windowSession(port)
  port.push(snapshot(2, 'signedIn', 'bob'))
  const stable = store.getSnapshot()
  port.push(snapshot(1))
  port.push(snapshot(2, 'signedIn', 'alice'))
  port.push({ ...snapshot(999), token: 'fixture' })
  assert.equal(store.getSnapshot(), stable)
  port.push(snapshot(3))
  assert.deepEqual(store.getSnapshot(), snapshot(3))
})

test('登录、取消与退出仅发送指定字符串，重复点击无额外指令', () => {
  const port = channel()
  const store = windowSession(port)
  assert.equal(store.login(), false)
  assert.equal(store.cancel(), false)
  assert.equal(store.logout(), false)
  port.push(snapshot(0))
  assert.equal(store.login(), true)
  assert.equal(store.login(), false)
  port.push(snapshot(1, 'waiting'))
  assert.equal(store.login(), false)
  port.push(snapshot(2, 'exchanging'))
  assert.equal(store.cancel(), true)
  assert.equal(store.cancel(), false)
  port.push(snapshot(3, 'signedIn'))
  assert.equal(store.getSnapshot(), null)
  port.push(snapshot(4))
  assert.equal(store.login(), true)
  port.push(snapshot(5, 'signedIn'))
  assert.equal(store.logout(), true)
  assert.equal(store.logout(), false)
  assert.deepEqual(port.messages, [
    'paymentgo.auth.read', 'paymentgo.auth.login', 'paymentgo.auth.cancel',
    'paymentgo.auth.login', 'paymentgo.auth.logout',
  ])
})

test('退出立即阻止旧请求及迟到登录，下发撤销未确认后仍保持退出', async () => {
  const port = channel()
  const store = windowSession(port)
  const pending = Promise.withResolvers()
  let signal
  port.push(snapshot(0, 'signedIn'))
  const result = store.run(ctx => { signal = ctx.signal; return pending.promise }, assert.fail)
  store.logout()
  assert.equal(signal.aborted, true)
  assert.equal(store.getSnapshot(), null)
  assert.equal(await store.run(assert.fail, assert.fail), 'ignored')
  pending.resolve('delayed')
  assert.equal(await result, 'ignored')
  port.push(snapshot(1, 'signedIn'))
  assert.equal(store.getSnapshot(), null)
  port.push(snapshot(2))
  port.push({ ...snapshot(3), reason: 'revoke_unconfirmed' })
  assert.equal(store.getSnapshot().phase, 'signedOut')
  assert.equal(store.getSnapshot().reason, 'revoke_unconfirmed')
})

test('换人后拒绝旧成功结果和迟到错误，账号相同的新代际也不复用', async () => {
  const port = channel()
  const store = windowSession(port)
  port.push(snapshot(1, 'signedIn', 'alice'))
  const ok = Promise.withResolvers()
  const err = Promise.withResolvers()
  const oldA = store.run(() => ok.promise, assert.fail)
  const oldB = store.run(() => err.promise, assert.fail, assert.fail)
  port.push(snapshot(2, 'signedIn', 'bob'))
  const oldC = store.run(async () => 'cached', assert.fail)
  port.push(snapshot(3, 'signedIn', 'bob'))
  ok.resolve('alice')
  err.reject(Error('late'))
  assert.deepEqual(await Promise.all([oldA, oldB, oldC]), ['ignored', 'ignored', 'ignored'])
  const data = []
  assert.equal(await store.run(async ctx => [ctx.accountId, ctx.revision], v => data.push(v)), 'applied')
  assert.deepEqual(data, [['bob', 3]])
})

test('当前请求失败只通知当前错误，失败态可重新登录', async () => {
  const port = channel()
  const store = windowSession(port)
  port.push(snapshot(1, 'signedIn'))
  const errors = []
  const result = await store.run(async () => { throw Error('offline') }, assert.fail, e => errors.push(e.message))
  assert.equal(result, 'failed')
  assert.deepEqual(errors, ['offline'])
  port.push({ ...snapshot(2, 'failed'), reason: 'expired' })
  assert.equal(await store.run(assert.fail, assert.fail), 'ignored')
  assert.equal(store.login(), true)
})

test('窗口销毁后忽略在途结果，禁止继续操作和旧通道重新注入', async () => {
  const port = channel()
  const store = windowSession(port)
  port.push(snapshot(0, 'signedIn'))
  const oldListener = [...port.handlers][0]
  const pending = store.run(async () => 1, assert.fail)
  store.dispose()
  store.dispose()
  oldListener({ data: snapshot(1, 'signedIn') })
  assert.equal(store.getSnapshot(), null)
  assert.equal(await pending, 'ignored')
  assert.equal(store.login(), false)
  assert.equal(store.logout(), false)
  assert.equal(store.cancel(), false)
  assert.throws(() => store.subscribe(() => {}), /session_disposed/)
  assert.equal(port.handlers.size, 0)
})

test('读通道失败清理监听器，注销指令失败仍禁止使用旧会话', async () => {
  const port = channel()
  port.postMessage = () => { throw Error('offline') }
  assert.throws(() => windowSession(port), /offline/)
  assert.equal(port.handlers.size, 0)
  port.postMessage = () => {}
  const store = windowSession(port)
  port.push(snapshot(1, 'signedIn'))
  port.postMessage = () => { throw Error('offline') }
  assert.throws(() => store.logout(), /offline/)
  assert.equal(store.getSnapshot(), null)
  assert.equal(await store.run(assert.fail, assert.fail), 'ignored')
})

test('核验只发送固定指令，旧版和不合规回执均不能结束核验', async () => {
  const port = channel()
  const session = windowSession(port)
  assert.equal(session.refresh(), false)
  port.push(snapshot(1, 'waiting'))
  assert.equal(session.refresh(), false)
  port.push(snapshot(2, 'signedIn'))
  const prior = session.run(async () => 'stale', assert.fail)
  assert.equal(session.refresh(), true)
  assert.equal(session.pending(), 'refresh')
  assert.equal(session.refresh(), false)
  port.push(snapshot(2, 'signedIn'))
  port.push({ ...snapshot(3, 'signedIn'), extra: true })
  assert.equal(session.pending(), 'refresh')
  port.push({ ...snapshot(3, 'signedIn'), reason: 'refresh_unconfirmed' })
  assert.equal(session.pending(), null)
  assert.equal(await prior, 'ignored')
  assert.equal(session.getSnapshot().reason, 'refresh_unconfirmed')
  assert.equal(session.refresh(), true)
  port.push({ ...snapshot(4, 'signedIn'), displayName: '新名字' })
  assert.equal(session.getSnapshot().displayName, '新名字')
  assert.equal(session.pending(), null)
  assert.deepEqual(port.messages, ['paymentgo.auth.read', 'paymentgo.auth.refresh', 'paymentgo.auth.refresh'])
})

test('核验进行中仍可退出，迟到的成功或失败回执均不能复活旧账号', () => {
  const port = channel()
  const session = windowSession(port)
  port.push(snapshot(1, 'signedIn'))
  session.refresh()
  assert.equal(session.logout(), true)
  assert.equal(session.pending(), null)
  assert.equal(session.refresh(), false)
  port.push(snapshot(2, 'signedIn'))
  port.push({ ...snapshot(3, 'signedIn'), reason: 'refresh_unconfirmed' })
  assert.equal(session.getSnapshot(), null)
  port.push(snapshot(4, 'signedOut'))
  assert.equal(session.getSnapshot().accountId, null)
  assert.equal(session.refresh(), false)
  assert.deepEqual(port.messages, ['paymentgo.auth.read', 'paymentgo.auth.refresh', 'paymentgo.auth.logout'])
})

test('核验同步回执不遗失，发送异常后不遗留待核验标记', () => {
  const port = channel()
  const session = windowSession(port)
  port.push(snapshot(1, 'signedIn'))
  port.postMessage = () => { throw Error('offline') }
  assert.throws(() => session.refresh(), /offline/)
  assert.equal(session.pending(), null)
  port.postMessage = action => {
    assert.equal(action, 'paymentgo.auth.refresh')
    port.push(snapshot(2, 'signedIn'))
  }
  assert.equal(session.refresh(), true)
  assert.equal(session.getSnapshot().revision, 2)
  assert.equal(session.pending(), null)
  session.dispose()
  assert.equal(session.refresh(), false)
})

test('拒绝超限账号字段，未知诊断不进入订阅状态', () => {
  const row = snapshot(1, 'signedIn')
  assert.equal(parseSnapshot({ ...row, displayName: 'a'.repeat(257) }), null)
  assert.equal(parseSnapshot({ ...row, accountId: 'a'.repeat(257) }), null)
  const error = parseSnapshot({ ...snapshot(2, 'failed'), reason: 'upstream diagnostic' })
  assert.equal(error.reason, 'unknown')
})
