import { windowSession } from './WindowSession.ts'
import { esc, icon } from '../icons.mjs'

const notices = {
  start_failed: '无法打开登录页，请重试',
  login_expired: '登录已超时，请重新登录',
  login_unconfirmed: '未能确认身份，请重新登录',
  session_expired: '登录已过期，请重新登录',
  session_revoked: '登录已失效，请重新登录',
  account_changed: '账号已变更，请重新登录',
  revoke_unconfirmed: '已在本机退出，服务端撤销待确认',
}
const disconnected = '连接中断，请重新加载窗口核实'

function gate(session) {
  const snapshot = session?.getSnapshot()
  const waiting = snapshot?.phase === 'waiting' || snapshot?.phase === 'exchanging'
  const pending = session?.pending() === 'login'
  let message = '正在核对会话…'
  if (!session) message = disconnected
  else if (pending) message = '正在启动登录…'
  else if (waiting) message = snapshot.phase === 'waiting' ? '请在登录页完成验证' : '正在核验登录信息…'
  else if (snapshot) message = notices[snapshot.reason] || (snapshot.phase === 'failed' ? '登录失败，请重试' : '请登录 PaymentGo')
  const action = waiting ? '<button class="pg-btn" data-pg-account="cancel">取消登录</button>'
    : snapshot && !pending ? '<button class="pg-btn primary" data-pg-account="login">登录</button>' : ''
  return `<div class="pg-account-gate">${icon('shield',24)}<p role="status" data-pg-account-status>${message}</p>${action}</div>`
}

function identity(snapshot) {
  const warning = snapshot.reason !== null
  return `${icon(warning ? 'alert' : 'shield',16)}<bdi data-pg-account-name${warning ? ' data-pg-account-warning' : ''}>${esc(snapshot.displayName)}</bdi>${icon('down',14)}`
}

function drawDetails(dialog, session, confirm) {
  const snapshot = session.getSnapshot()
  const refreshing = session.pending() === 'refresh'
  const warning = snapshot.reason !== null
  const status = refreshing ? '正在核验本人…' : warning ? '本次核验未完成，当前登录仍有效。请稍后重试' : '已核验本人'
  const actions = confirm
    ? `<button class="pg-btn" data-pg-account="cancel-logout">取消</button>
       <button class="pg-btn pg-account-confirm" data-pg-account="confirm-logout">确认退出</button>`
    : `<button class="pg-btn" data-pg-account="logout">退出登录</button>
       <button class="pg-btn primary" data-pg-account="refresh" ${refreshing ? 'disabled' : ''}>${icon('refresh',15)}核验本人</button>`
  dialog.innerHTML = `<section>
    <div class="pg-row"><h2>${confirm ? '退出当前账号？' : '账号详情'}</h2><span class="pg-grow"></span>
      <button class="pg-btn quiet pg-ico" data-pg-account="close" aria-label="关闭账号详情" title="关闭">${icon('close')}</button></div>
    <dl><dt>姓名</dt><dd><bdi>${esc(snapshot.displayName)}</bdi></dd>
      <dt>账号</dt><dd class="pg-code"><bdi data-pg-account-id>${esc(snapshot.accountId)}</bdi></dd></dl>
    ${confirm ? '<p class="pg-sub">退出后将关闭当前工作台，正在运行的任务可能中断。请先保存更改。</p>'
      : `<p role="status" tabindex="-1" data-pg-account-status class="${warning ? 'pg-account-warning' : ''}">${status}</p>`}
    <div class="pg-row pg-wrap">${actions}</div>
  </section>`
  if (dialog.open) dialog.querySelector(confirm ? '[data-pg-account="cancel-logout"]'
    : refreshing ? '[data-pg-account-status]' : '[data-pg-account="refresh"]').focus()
}

/** One Cordis plugin owns the channel across React slot remounts. Native code owns authorization. */
export function createWindowDesk(win, createDesk) {
  if (win.__paymentGoAccountRequired !== true) return createDesk()

  let session, unsubscribe, desk, subject, host, page, detach, dialog, confirming = false
  if (win.top === win && win.chrome?.webview) {
    try { session = windowSession(win.chrome.webview) }
    catch (error) { session = null }
  }

  function close() {
    dialog?.close()
    dialog?.remove()
    dialog = null
    confirming = false
  }

  function clearPage() {
    close()
    detach?.()
    detach = null
    if (!host) return
    host.onclick = host.onsubmit = null
    host.replaceChildren()
    delete host.dataset.pgApp
    delete host.dataset.pgAccountPhase
    delete host.dataset.pgAccountRevision
  }

  function disconnect() {
    unsubscribe?.()
    unsubscribe = null
    session?.dispose()
    session = null
  }

  function send(command) {
    try { session[command]() }
    catch (error) { disconnect() }
    sync()
  }

  function open() {
    if (!host || dialog || session?.getSnapshot()?.phase !== 'signedIn') return
    const current = host.ownerDocument.createElement('dialog')
    dialog = current
    current.className = 'pg-account-dialog'
    current.setAttribute('aria-label', '账号详情')
    current.setAttribute('aria-modal', 'true')
    current.onclose = () => { if (dialog === current) close() }
    current.onclick = event => {
      if (dialog !== current) return
      if (event.target === current) return close()
      switch (event.target.closest('[data-pg-account]')?.dataset.pgAccount) {
        case 'close': return close()
        case 'refresh': return send('refresh')
        case 'confirm-logout': if (confirming) send('logout'); return
        case 'logout': confirming = true; break
        case 'cancel-logout': confirming = false; break
        default: return
      }
      drawDetails(current, session, confirming)
    }
    host.append(current)
    drawDetails(current, session, false)
    current.showModal()
  }

  function sync() {
    const next = session?.getSnapshot()
    const signedIn = next?.phase === 'signedIn'
    if (desk && (!signedIn || subject !== next.accountId)) {
      clearPage()
      desk.stop()
      desk = subject = null
    }
    if (signedIn && !desk) {
      subject = next.accountId
      desk = createDesk({ run: session.run, open, badge: () => identity(session.getSnapshot()) })
    }
    if (!host) return
    host.dataset.pgAccountPhase = next?.phase ?? (session ? 'checking' : 'unavailable')
    if (next) host.dataset.pgAccountRevision = String(next.revision)
    else delete host.dataset.pgAccountRevision
    if (!desk) {
      host.innerHTML = gate(session)
      host.onclick = event => {
        const action = event.target.closest('[data-pg-account]')?.dataset.pgAccount
        if (action === 'login' || action === 'cancel') send(action)
      }
      return
    }
    if (!detach) {
      host.onclick = null
      detach = desk.mount(host, page)
    } else {
      // A fresh verification for the same person leaves in-progress edits intact.
      const badge = host.querySelector('[data-pg-account="details"]')
      if (badge) badge.innerHTML = identity(next)
      if (dialog) drawDetails(dialog, session, confirming)
    }
  }

  unsubscribe = session?.subscribe(sync)
  sync()
  return {
    mount(el, key) {
      clearPage()
      host = el
      page = key
      sync()
      return () => {
        if (host !== el) return
        clearPage()
        host = null
      }
    },
    stop() {
      clearPage()
      host = null
      desk?.stop()
      desk = subject = null
      disconnect()
    },
  }
}
