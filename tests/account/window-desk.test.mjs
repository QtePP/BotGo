import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createWindowDesk } from '../../ui/account/desk.mjs'
import { pages } from '../../ui/data.mjs'

function fixture({ required = true, child = false, missing = false, fail = '' } = {}) {
  const listeners = new Set()
  const messages = [], desks = [], calls = []
  const port = {
    postMessage(command) {
      if (command === fail) throw Error('private diagnostic')
      messages.push(command)
    },
    addEventListener(name, handler) { assert.equal(name, 'message'); listeners.add(handler) },
    removeEventListener(name, handler) { assert.equal(name, 'message'); listeners.delete(handler) },
  }
  const win = { __paymentGoAccountRequired: required, chrome: missing ? {} : { webview: port } }
  win.top = child ? {} : win
  const host = {
    dataset: {}, innerHTML: '',
    replaceChildren() { this.innerHTML = ''; this.badge = null },
    querySelector(selector) { assert.equal(selector, '[data-pg-account="details"]'); return this.badge },
    ownerDocument: {
      createElement(tag) {
        assert.equal(tag, 'dialog')
        return {
          setAttribute() {}, querySelector() { return { focus() {} } },
          showModal() { this.open = true }, close() { this.open = false },
          remove() { host.dialog = null },
        }
      },
    },
    append(dialog) { this.dialog = dialog },
  }
  const desk = createWindowDesk(win, account => {
    desks.push(account)
    return {
      mount(el, page) {
        calls.push('mount:' + page)
        el.innerHTML = page
        if (account) el.badge = { innerHTML: account.badge(), onclick: account.open }
        return () => { calls.push('unmount:' + page) }
      },
      stop() { calls.push('stop') },
    }
  })
  const push = (revision, phase, reason = null, accountId = 'demo-A', displayName = '用户甲') => {
    const data = { type: 'paymentgo.auth.snapshot', revision, phase, reason,
      accountId: phase === 'signedIn' ? accountId : null, displayName: phase === 'signedIn' ? displayName : null }
    for (const listener of listeners) listener({ data })
  }
  const click = action => {
    const root = host.dialog || host
    assert.match(root.innerHTML, new RegExp('data-pg-account="' + action + '"'))
    root.onclick({ target: { closest: () => ({ dataset: { pgAccount: action } }) } })
  }
  return { desk, listeners, messages, calls, desks, host, push, click }
}

test('纯演练保留原工作台，无论是否有 WebView2 均不读账号', () => {
  for (const missing of [true, false]) {
    const f = fixture({ required: false, missing })
    f.desk.mount(f.host, 'agent')
    assert.deepEqual(f.desks, [undefined])
    assert.equal(f.host.innerHTML, 'agent')
    assert.deepEqual(f.messages, [])
    assert.equal(f.listeners.size, 0)
    f.desk.stop()
  }
})

test('缺失桌面通道、读取失败和子框架均不启动受限工作台', () => {
  for (const settings of [{ missing: true }, { fail: 'paymentgo.auth.read' }, { child: true }]) {
    const f = fixture(settings)
    f.desk.mount(f.host, 'overview')
    assert.match(f.host.innerHTML, /连接中断/)
    assert.doesNotMatch(f.host.innerHTML, /private diagnostic/)
    assert.equal(f.desks.length, 0)
    assert.equal(f.listeners.size, 0)
    assert.deepEqual(f.messages, [])
    f.desk.stop()
  }
})

test('主窗口先读取，在完成验证前不加载页面和业务数据，取消后允许重试', () => {
  const f = fixture()
  f.desk.mount(f.host, 'todos')
  assert.match(f.host.innerHTML, /正在核对会话/)
  f.push(1, 'signedOut')
  f.click('login')
  assert.match(f.host.innerHTML, /正在启动登录/)
  f.push(2, 'waiting')
  assert.match(f.host.innerHTML, /登录页/)
  f.push(3, 'exchanging')
  assert.match(f.host.innerHTML, /核验登录信息/)
  f.click('cancel')
  f.push(4, 'signedIn')
  assert.equal(f.host.dataset.pgAccountPhase, 'checking')
  f.push(5, 'signedOut')
  f.click('login')
  f.push(6, 'failed', 'login_expired')
  assert.match(f.host.innerHTML, /登录已超时/)
  assert.equal(f.desks.length, 0)
  f.click('login')
  f.push(7, 'signedIn')
  assert.deepEqual(f.calls, ['mount:todos'])
  assert.deepEqual(f.messages, ['paymentgo.auth.read', 'paymentgo.auth.login', 'paymentgo.auth.cancel',
    'paymentgo.auth.login', 'paymentgo.auth.login'])
  f.desk.stop()
})

test('七页切换和组件重复挂载共用一个原生订阅，插件销毁才取消订阅', () => {
  const f = fixture()
  f.push(1, 'signedIn')
  assert.equal(Object.keys(pages).length, 7)
  for (const page of [...Object.keys(pages), 'overview']) {
    const remove = f.desk.mount(f.host, page)
    assert.equal(f.host.innerHTML, page)
    assert.match(f.host.badge.innerHTML, /用户甲/)
    remove()
    remove()
    assert.equal(f.listeners.size, 1)
    assert.equal(f.host.innerHTML, '')
  }
  assert.equal(f.desks.length, 1)
  assert.deepEqual(f.messages, ['paymentgo.auth.read'])
  f.desk.stop()
  assert.equal(f.listeners.size, 0)
  assert.equal(f.calls.filter(name => name === 'stop').length, 1)
})

test('核验更新姓名并保留当前页面，离线不误报新核验成功，账号标签按纯文本显示', () => {
  const f = fixture()
  f.desk.mount(f.host, 'studio')
  f.push(1, 'signedIn', null, 'demo<A>', '<测试用户>')
  assert.match(f.host.badge.innerHTML, /&lt;测试用户&gt;/)
  f.host.badge.onclick()
  assert.match(f.host.dialog.innerHTML, /demo&lt;A&gt;/)
  f.click('refresh')
  assert.match(f.host.dialog.innerHTML, /正在核验本人/)
  assert.match(f.host.dialog.innerHTML, /"refresh" disabled/)
  f.push(2, 'signedIn', 'refresh_unconfirmed', 'demo<A>', '<测试用户>')
  assert.match(f.host.dialog.innerHTML, /核验未完成/)
  assert.doesNotMatch(f.host.dialog.innerHTML, /已核验本人/)
  f.click('refresh')
  f.push(3, 'signedIn', null, 'demo<A>', '新名字')
  assert.match(f.host.badge.innerHTML, /新名字/)
  assert.match(f.host.dialog.innerHTML, /已核验本人/)
  assert.equal(f.host.dataset.pgAccountRevision, '3')
  assert.deepEqual(f.calls, ['mount:studio'])
  f.click('close')
  assert.equal(f.host.dialog, null)
  f.desk.stop()
})

test('退出先确认，确认后立即清除旧内容并中止请求，迟到答复不重开页面', async () => {
  const f = fixture()
  f.desk.mount(f.host, 'overview')
  f.push(1, 'signedIn')
  const held = Promise.withResolvers()
  let signal
  const late = f.desks[0].run(ctx => { signal = ctx.signal; return held.promise }, assert.fail)
  f.host.badge.onclick()
  f.click('logout')
  f.click('cancel-logout')
  assert.deepEqual(f.messages, ['paymentgo.auth.read'])
  f.click('logout')
  f.click('confirm-logout')
  assert.equal(signal.aborted, true)
  assert.equal(f.host.dialog, null)
  assert.equal(f.host.badge, null)
  assert.deepEqual(f.calls, ['mount:overview', 'unmount:overview', 'stop'])
  assert.deepEqual(f.messages, ['paymentgo.auth.read', 'paymentgo.auth.logout'])
  f.push(2, 'signedIn')
  assert.doesNotMatch(f.host.innerHTML, /overview|用户甲/)
  f.push(3, 'signedOut', 'revoke_unconfirmed')
  assert.match(f.host.innerHTML, /服务端撤销待确认/)
  held.resolve('delayed')
  assert.equal(await late, 'ignored')
  f.desk.stop()
})

test('过期、账号变化和撤销均同步清理旧页面，换人使用新的工作台', () => {
  for (const reason of ['session_expired', 'account_changed', 'session_revoked']) {
    const f = fixture()
    f.desk.mount(f.host, 'cases')
    f.push(1, 'signedIn')
    f.host.badge.onclick()
    f.push(2, 'signedOut', reason)
    assert.equal(f.host.dialog, null)
    assert.equal(f.host.badge, null)
    assert.match(f.host.innerHTML, /请重新登录/)
    f.push(3, 'signedIn', null, 'demo-B', '用户乙')
    assert.match(f.host.badge.innerHTML, /用户乙/)
    f.push(4, 'signedIn', null, 'demo-C', '用户丙')
    assert.match(f.host.badge.innerHTML, /用户丙/)
    assert.equal(f.desks.length, 3)
    assert.deepEqual(f.calls, ['mount:cases', 'unmount:cases', 'stop', 'mount:cases', 'unmount:cases', 'stop', 'mount:cases'])
    f.desk.stop()
  }
})

test('退出发送异常只报告连接中断，不宣称已注销或回到演练模式', () => {
  const f = fixture({ fail: 'paymentgo.auth.logout' })
  f.desk.mount(f.host, 'ops')
  f.push(1, 'signedIn')
  f.host.badge.onclick()
  f.click('logout')
  f.click('confirm-logout')
  assert.match(f.host.innerHTML, /连接中断/)
  assert.doesNotMatch(f.host.innerHTML, /已退出|private diagnostic/)
  assert.equal(f.listeners.size, 0)
  assert.equal(f.host.badge, null)
  f.desk.stop()
})
