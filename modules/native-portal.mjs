/** The main slot owns a short-lived rectangle. Windows exclusively owns all browser tabs. */
const channel = 'paymentgo.native.v1'
const random = () => crypto.randomUUID().replaceAll('-', '')
const labels = {
  NOT_READY:'页面尚未就绪。请刷新标签列表，必要时关闭后重新打开。',
  CLOSED:'标签已关闭。刷新列表可查看其余标签。',
  STALE:'该区域已重新绑定，请刷新标签列表。',
  SCOPE_MISMATCH:'工作区已变更，请重新核对身份和需求。',
  TAB_LIMIT:'最多保留 6 个原生页。请先关闭不再需要的标签。',
  UNAVAILABLE:'暂时无法连接 Windows 桌面程序。请保留当前窗口，稍后刷新标签列表。'
}

/** One message subscription for the plugin, no global store or background copy of a panel. */
export function createPortalClient(port, invalidated = () => {}) {
  const pending = new Map()
  let stopped = false
  const receive = ({ data }) => {
    if (data?.channel !== channel) return
    if (data.invalidated) invalidated(data)
    else pending.get(data.id)?.(data)
  }
  port?.addEventListener('message', receive)
  function request(action, fields = {}) {
    const id = random()
    return new Promise(resolve => {
      const finish = data => {
        clearTimeout(timer)
        pending.delete(id)
        resolve(data)
      }
      const fail = () => finish({ ok: false, code: 'UNAVAILABLE' })
      const timer = setTimeout(fail, action === 'open' ? 33000 : 4500)
      if (!port || stopped || pending.size >= 32) return fail()
      pending.set(id, finish)
      try { port.postMessage({ ...fields, channel, action, id }) }
      catch (error) { fail() }
    })
  }
  return { request, stop() {
    stopped = true
    port?.removeEventListener('message', receive)
    for (const finish of pending.values()) finish({ ok:false, code:'UNAVAILABLE' })
  } }
}

/** Never attach after a late bind reply. A lease only retires the rectangle that acquired it. */
export function leasePane(send, identity, observe, error) {
  let retired = false, detach, lease
  const release = () => send('release', { ...identity, lease })
  void send('bind', identity).then(reply => {
    if (!reply.ok) { if (!retired) error(reply.code); return }
    lease = reply.lease
    if (retired) { void release(); return }
    let last = '', busy = false, queued = false, rect
    const update = async next => {
      if (retired) return
      rect = next
      if (busy) { queued = true; return }
      const key = JSON.stringify(next)
      if (last === key) return
      last = key
      busy = true
      const r = await send(next ? 'layout' : 'conceal', { ...identity, lease, ...next })
      busy = false
      if (retired) return
      if (!r.ok && r.code !== 'BOUNDS') error(r.code)
      if (!r.ok) last = ''
      if (queued) { queued = false; void update(rect) }
    }
    detach = observe(update)
  })
  return () => {
    if (retired) return
    retired = true
    detach?.()
    if (lease) void release()
  }
}

function watch(slot, update) {
  const doc = slot.ownerDocument, win = doc.defaultView
  const viewport = slot.closest('.pg-content')
  function measure() {
    if (!slot.isConnected || doc.hidden || slot.closest('[inert]') || doc.querySelector('[aria-modal="true"]'))
      return void update(null)
    const box = slot.getBoundingClientRect(), clip = viewport.getBoundingClientRect()
    const x = Math.max(0, box.left, clip.left), y = Math.max(0, box.top, clip.top)
    const right = Math.min(win.innerWidth, box.right, clip.right), bottom = Math.min(win.innerHeight, box.bottom, clip.bottom)
    const covered = [...doc.querySelectorAll('.pg-toast:not([hidden]),[role="menu"],[role="dialog"],dialog[open]')].some(overlay => {
      if (slot.contains(overlay) || overlay.contains(slot)) return false
      const area = overlay.getBoundingClientRect()
      return area.width > 0 && area.height > 0 && area.right > x && area.left < right && area.bottom > y && area.top < bottom
    })
    if (covered || right - x < 100 || bottom - y < 60 ||
        ![[x+2,y+2],[right-2,y+2],[x+2,bottom-2],[right-2,bottom-2],[(x+right)/2,(y+bottom)/2]]
          .every(([a,b]) => slot.contains(doc.elementFromPoint(a,b)))) return void update(null)
    const ratio = win.devicePixelRatio || 1
    const px = Math.ceil(x * ratio), py = Math.ceil(y * ratio)
    void update({ x:px, y:py, width:Math.floor(right*ratio)-px, height:Math.floor(bottom*ratio)-py })
  }
  const resized = new ResizeObserver(measure)
  resized.observe(slot)
  resized.observe(viewport)
  const dialogs = new MutationObserver(measure)
  dialogs.observe(doc.body, { subtree:true, childList:true, attributes:true, attributeFilter:['inert','aria-modal','hidden','open','aria-hidden'] })
  const events = [[win,'scroll'],[win,'resize'],[doc,'visibilitychange'],[doc,'transitionend']]
  for (const [target, event] of events) target.addEventListener(event, measure, true)
  measure()
  return () => {
    resized.disconnect()
    dialogs.disconnect()
    for (const [target, event] of events) target.removeEventListener(event, measure, true)
  }
}

export function createNativePortals(port) {
  let detach, onInvalidated
  const client = createPortalClient(port, data => onInvalidated?.(data))
  function unmount() { detach?.(); detach = undefined }
  function mount(host, ctx) {
    unmount()
    const { esc, icon } = ctx
    const button = (op, title, symbol, style = '', attr = '') =>
      `<button type="button" class="pg-btn ${style}" data-native="${op}" ${attr}>${icon(symbol,15)}${title}</button>`
    const fixtures = ['PG-251','PG-252','PG-253'].map(id => ctx.get(id)).filter(Boolean)
    if (!port) {
      host.innerHTML = '<div class="pg-empty pg-card"><b>请在 PaymentGo Windows 桌面版中使用原生门户</b><p>浏览器预览只提供多标签演练，不会启动 WebView2。</p></div>'
      return
    }
    if (ctx.ui.issue || ctx.ui.layer) return
    let active = true, busy = false, release, state
    const usable = () => active && host.isConnected
    const failed = code => {
      if (!usable()) return
      release?.()
      host.innerHTML = `<div class="pg-empty pg-card"><p>${esc(labels[code] || labels.UNAVAILABLE)}</p>${button('list','刷新列表','refresh')}</div>`
    }
    const identity = t => ({ tabId:t.tabId, instanceId:t.instanceId, scope:state.scope })
    const target = () => state.tabs.find(t => t.tabId === state.selected)
    function draw() {
      release?.()
      const tab = target(), choice = fixtures.find(x => x.id === ctx.ui.pipelineChoice) || fixtures[1] || fixtures[0]
      const tabs = state.tabs.map(t => `<div class="np-tab" data-current="${t===tab}">
        <button type="button" data-native="select" data-tab="${esc(t.tabId)}" aria-pressed="${t===tab}">${icon('branch',14)}${esc(t.issueId)}</button>
        <button type="button" data-native="close" data-tab="${esc(t.tabId)}" aria-label="关闭 ${esc(t.issueId)} 原生门户">${icon('close',14)}</button>
      </div>`).join('')
      const intro = `<div class="np-intro">
        <span>${icon('monitor',25)}</span><h2>在同一个标签页继续工作</h2>
        <p>选一条需求，打开本机流水线。切到 SuperAgent 后，页面和滚动位置会保留到你关闭标签。</p>
        <p>也可以直接查最近一次运行，结果来自本地合成数据。</p></div>`
      host.innerHTML = `<section class="np" aria-label="Windows 原生门户">
        <div class="np-actions pg-row pg-wrap">
          <div class="pg-row np-tabs">${tabs}</div>
          <div class="pg-grow"></div>
          <select data-native-issue class="pg-input" aria-label="选择流水线需求">
           ${fixtures.map(item=>`<option value="${esc(item.id)}" ${item===choice?'selected':''}>${esc(item.id+' · '+item.title)}</option>`).join('')}
          </select>
          ${button('open','打开流水线','plus',tab?'':'primary')}
          ${button('latest','查最近运行','search','quiet')}
        </div>
        ${!tab ? intro : `<div class="np-live pg-row pg-wrap" data-native-active="${esc(tab.issueId)}">
          <span class="np-mode" data-human="${tab.human}">${icon(tab.human?'pause':'shield',14)} ${tab.human?'由你接管':'允许只读核对'}</span>
          <span class="np-id">${esc(tab.issueId)} · ${esc(tab.instanceId.slice(0,8))}</span><div class="pg-grow"></div>
          ${tab.human?button('return','交还给 Agent','play','primary'):button('take','我来接管','pause')}
          ${button('read','请 SuperAgent 核对','agent',tab.human?'':'primary')}
        </div>
        ${tab.healthy?'<div class="np-viewport" data-native-area></div>':'<div class="pg-empty">页面不可用。请关闭此标签，再重新打开。</div>'}`}
      </section>
      <div class="np-caption">${icon('shield',14)} WebView2 · 本地合成页　${tab?'离开只隐藏，关闭会清除临时备注。接管或编辑时暂停 Agent 读取。':'只使用独立临时配置，不连接外部站点。'}</div>`
      if (tab?.healthy) {
        const area = host.querySelector('[data-native-area]')
        release = leasePane(client.request, identity(tab), update => watch(area, update), failed)
      }
    }
    async function invoke(action, fields = {}) {
      if (busy || !usable()) return
      busy = true
      host.setAttribute('aria-busy', 'true')
      if (action === 'open') {
        const b = host.querySelector('[data-native="open"]')
        b.disabled = true
        b.textContent = '正在打开…'
      }
      const info = await client.request(action, fields)
      busy = false
      if (!usable()) return
      host.removeAttribute('aria-busy')
      if (!info.ok) return failed(info.code)
      state = info
      if (action === 'select') ctx.ui.pipelineChoice = target()?.issueId
      draw()
      if (target()?.opening) setTimeout(() => { if (usable()) void invoke('list') }, 350)
    }
    host.onchange = e => { if (e.target.matches('[data-native-issue]')) ctx.ui.pipelineChoice = e.target.value }
    host.onclick = e => {
      const el = e.target.closest('button[data-native]')
      if (!el || !usable() || busy) return
      const op = el.dataset.native
      if (op === 'list') return void invoke('list')
      const issueId = host.querySelector('[data-native-issue]').value
      if (op === 'latest') return ctx.chat(issueId, '查询最近流水线 ' + issueId)
      if (op === 'read') return ctx.chat(target().issueId, '读取原生门户 ' + target().issueId, undefined, identity(target()))
      if (op === 'open') return void invoke(op, { scope:state.scope, issueId })
      const tab = el.dataset.tab ? state.tabs.find(t => t.tabId === el.dataset.tab) : target()
      if (tab) void invoke(op, identity(tab))
    }
    onInvalidated = data => {
      if (!usable() || state?.scope !== data.scope || target()?.instanceId !== data.invalidated) return
      release?.()
      if (!busy) void invoke('list')
    }
    detach = () => { active = false; onInvalidated = undefined; release?.(); host.onclick = host.onchange = null }
    host.innerHTML = '<div class="pg-sub" role="status">正在核对本机原生标签…</div>'
    void invoke('list')
  }
  async function matches(pin, issueId) {
    const info = await client.request('list')
    return info.ok && info.scope === pin.scope && info.tabs.some(tab => tab.tabId === pin.tabId &&
      tab.instanceId === pin.instanceId && tab.issueId === issueId && tab.healthy)
  }
  return { mount, unmount, matches, stop() { unmount(); client.stop() } }
}
