const VIEW_HEADER = 'workspace'
const STORAGE_PREFIX = 'botgo.workbench.v1.'
const VALID_ZOOMS = new Set([50, 75, 100, 125, 150])
const SPECIAL_KEYS = new Set(['Backspace', 'Delete', 'Enter', 'ArrowLeft', 'ArrowRight', 'Home', 'End'])
const FINISHED_STATUSES = new Set(['completed', 'failed', 'cancelled', 'interrupted'])
const PREVIEWABLE_STATUSES = new Set(['running', 'waiting_human', 'human'])

const urlParams = new URLSearchParams(window.location.search)
const isTakeoverMode = window.location.pathname === '/takeover' || urlParams.get('mode') === 'takeover'
const urlTaskId = urlParams.get('taskId') || null
const urlRunId = urlParams.get('runId') || null

const STATUS_LABELS = {
  queued: '排队中',
  running: '运行中',
  waiting_human: '等待人工接管',
  human: '人工接管中',
  returning: '交还核对中',
  submitting: '单次提交中',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
  interrupted: '已中断',
}

const TEAM_STATUS_LABELS = {
  pending: '等待依赖',
  ready: '就绪',
  running: '执行中',
  awaiting_acceptance: '待验收',
  accepted: '已验收',
  failed: '失败',
}

const MAILBOX_STATE_LABELS = {
  queued: '已入队 (queued)',
  delivered: '已送达 (delivered)',
  acked: '已确认 (acked)',
}

const state = {
  activeTab: 'workbench',
  zoom: 100,
  serverState: null,
  tasks: [],
  selectedTaskId: null,
  selectedRunId: null,
  claim: null,
  claimTaskId: null,
  claimRunId: null,
  claimPageId: null,
  serial: 0,
  inputChain: Promise.resolve(),
  pulseTimer: null,
  lastPulseAt: 0,
  frameTimer: null,
  frameInflightPromise: null,
  frameSuspendedKey: null,
  frameObjectUrl: null,
  imeComposing: false,
  eventsByTask: new Map(),
  lastEventIdByTask: new Map(),
  globalLastEventId: 0,
  taskSseAbort: null,
  globalSseAbort: null,
  pollTimer: null,
  teamState: { tasks: [], mailbox: [], stats: null },
  networkState: { available: false, bots: [], edges: [], memories: [], stats: null },
}

const $ = id => document.getElementById(id)

function storageGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

function storageSet(key, value) {
  try {
    if (value == null) localStorage.removeItem(STORAGE_PREFIX + key)
    else localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function showNotice(text, tone = 'info') {
  const bar = $('notice-bar')
  const label = $('notice-text')
  if (!bar || !label) return
  label.textContent = text
  bar.classList.remove('is-hidden', 'is-ok', 'is-warn', 'is-danger')
  if (tone === 'ok') bar.classList.add('is-ok')
  else if (tone === 'warn') bar.classList.add('is-warn')
  else if (tone === 'danger') bar.classList.add('is-danger')
}

function hideNotice() {
  $('notice-bar')?.classList.add('is-hidden')
}

function setPillTone(el, tone) {
  if (!el) return
  el.classList.remove('pill-ok', 'pill-warn', 'pill-danger', 'pill-info', 'pill-brand')
  if (tone) el.classList.add('pill-' + tone)
}

function formatTime(ts) {
  if (!ts) return ''
  try {
    return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
  } catch {
    return ''
  }
}

function sanitizeText(text) {
  return String(text ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 120)
}

async function apiGet(path) {
  const res = await fetch(path, {
    method: 'GET',
    headers: { 'x-botgo-view': VIEW_HEADER },
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `请求失败 (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

async function apiPost(path, payload = {}) {
  const res = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-botgo-view': VIEW_HEADER,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `操作失败 (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

function getSelectedTask() {
  if (!state.selectedTaskId) return null
  return state.tasks.find(t => t.taskId === state.selectedTaskId) || null
}

function taskCacheKey(taskId, runId) {
  return `${taskId}:${runId}`
}

function isFrameSuspendedFor(taskId, runId) {
  return Boolean(taskId && runId && state.frameSuspendedKey === taskCacheKey(taskId, runId))
}

function persistSelection() {
  if (state.selectedTaskId && state.selectedRunId) {
    storageSet('selectedTask', { taskId: state.selectedTaskId, runId: state.selectedRunId })
  } else {
    storageSet('selectedTask', null)
  }
}

function loadTaskEventsCache(taskId, runId) {
  const key = taskCacheKey(taskId, runId)
  if (state.eventsByTask.has(key)) return state.eventsByTask.get(key)
  const cached = storageGet('events.' + key, [])
  const list = Array.isArray(cached) ? cached : []
  state.eventsByTask.set(key, list)
  const savedCursor = Number(storageGet('cursor.' + key, 0))
  const maxSeq = list.reduce((m, e) => Math.max(m, Number(e?.seq || 0)), 0)
  state.lastEventIdByTask.set(key, Math.max(savedCursor, maxSeq))
  return list
}

function appendTaskEvent(taskId, runId, ev) {
  if (!taskId || !runId || !ev) return
  const key = taskCacheKey(taskId, runId)
  const list = loadTaskEventsCache(taskId, runId)
  const seq = Number(ev.seq || 0)
  if (seq > 0 && list.some(item => Number(item.seq) === seq)) return
  list.push(ev)
  list.sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0))
  if (list.length > 250) list.splice(0, list.length - 250)
  const prevCursor = state.lastEventIdByTask.get(key) || 0
  const nextCursor = Math.max(prevCursor, seq)
  state.lastEventIdByTask.set(key, nextCursor)
  storageSet('events.' + key, list)
  storageSet('cursor.' + key, nextCursor)
}

function hasActiveClaimFor(task) {
  return Boolean(
    task &&
    state.claim &&
    state.claimTaskId === task.taskId &&
    state.claimRunId === task.runId &&
    task.status === 'human'
  )
}

function clearLocalClaim() {
  if (state.pulseTimer) {
    clearInterval(state.pulseTimer)
    state.pulseTimer = null
  }
  state.claim = null
  state.claimTaskId = null
  state.claimRunId = null
  state.claimPageId = null
  state.serial = 0
  state.lastPulseAt = 0
  state.inputChain = Promise.resolve()
}

function updateTelemetry() {
  const el = $('takeover-telemetry')
  if (!el) return
  if (!state.claim) {
    el.textContent = 'serial: 0 · 心跳: 未启动'
    return
  }
  const pulseText = state.lastPulseAt ? formatTime(state.lastPulseAt) : '已激活'
  el.textContent = `serial: ${state.serial} · 心跳: ${pulseText}`
}

function renderHeader() {
  const info = state.serverState
  if (!info) return
  $('brand-meta').textContent = `BotGo v${info.version || '0.3.0'} · ${info.protocol || 'botgo.peer/1'}`

  const dsh = info.dsh || {}
  const dshPill = $('pill-dsh')
  const dshText = $('dsh-text')
  if (dsh.ready) {
    setPillTone(dshPill, 'ok')
    dshText.textContent = `DSH 就绪 (${dsh.pluginCount ?? 0} 插件 · ${dsh.toolCount ?? 0} 工具)`
  } else if (dsh.status === 'starting') {
    setPillTone(dshPill, 'warn')
    dshText.textContent = 'DSH 启动中'
  } else {
    setPillTone(dshPill, 'danger')
    dshText.textContent = `DSH ${dsh.status || '离线'}`
  }

  const cua = info.cua || {}
  const cuaPill = $('pill-cua')
  const cuaText = $('cua-text')
  if (cua.status === 'READY' || cua.status === 'ACTIVE') {
    setPillTone(cuaPill, 'ok')
  } else if (cua.status === 'STOPPED') {
    setPillTone(cuaPill, 'danger')
  } else {
    setPillTone(cuaPill, 'warn')
  }
  cuaText.textContent = `CUA: ${cua.status || 'BLOCKED'}`
}

function renderTaskList() {
  const container = $('task-list')
  if (!container) return
  $('badge-tasks').textContent = String(state.tasks.length)
  $('task-count-label').textContent = `${state.tasks.length} 项`
  container.textContent = ''

  if (state.tasks.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty-state'
    empty.textContent = '暂无任务，点击上方按钮创建'
    container.appendChild(empty)
    return
  }

  for (const task of state.tasks) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'task-item' + (task.taskId === state.selectedTaskId ? ' is-selected' : '')
    btn.dataset.taskId = task.taskId
    btn.dataset.runId = task.runId

    const top = document.createElement('div')
    top.className = 'task-item-top'

    const title = document.createElement('span')
    title.className = 'task-title'
    title.textContent = `${task.title || task.kind}`

    const pill = document.createElement('span')
    pill.className = 'pill'
    if (task.status === 'completed') pill.classList.add('pill-ok')
    else if (task.status === 'human') pill.classList.add('pill-brand')
    else if (task.status === 'waiting_human') pill.classList.add('pill-warn')
    else if (task.status === 'failed' || task.status === 'interrupted' || task.status === 'cancelled') pill.classList.add('pill-danger')
    else pill.classList.add('pill-info')
    pill.textContent = STATUS_LABELS[task.status] || task.status

    top.appendChild(title)
    top.appendChild(pill)

    const meta = document.createElement('div')
    meta.className = 'task-meta'
    meta.textContent = `${task.taskId} · seq ${task.seq ?? 0}`

    btn.appendChild(top)
    btn.appendChild(meta)
    btn.addEventListener('click', () => selectTask(task.taskId, task.runId))
    container.appendChild(btn)
  }
}

function resolveControllerBadge(task) {
  if (!task) return { label: '未选中任务', tone: null }
  if (task.status === 'human' || task.controller === 'human') {
    return { label: '控制权: human', tone: 'brand' }
  }
  if (task.status === 'waiting_human') {
    return { label: '控制权: waiting_human', tone: 'warn' }
  }
  if (task.controller === 'agent' || ['running', 'returning', 'submitting', 'queued'].includes(task.status)) {
    return { label: '控制权: agent', tone: 'info' }
  }
  return { label: `控制权: ${task.controller || 'none'}`, tone: null }
}

function renderSelectedTask() {
  const task = getSelectedTask()
  const controllerBadge = $('controller-badge')
  const controllerText = $('controller-text')
  const statusBadge = $('task-status-badge')
  const statusText = $('task-status-text')
  const hudGoal = $('hud-goal')
  const hudIds = $('hud-ids')
  const sensitiveBanner = $('sensitive-banner')
  const sensitiveText = $('sensitive-text')

  const btnTake = $('btn-take')
  const btnDrop = $('btn-drop')
  const btnReturn = $('btn-return')
  const btnCancel = $('btn-cancel')
  const imeInput = $('ime-input')
  const btnFill = $('btn-fill-text')
  const btnInsert = $('btn-insert-text')
  const btnSelectAll = $('btn-select-all')
  const stageFrame = $('stage-frame')
  const stagePlaceholder = $('stage-placeholder')
  const placeholderTitle = $('placeholder-title')
  const placeholderDesc = $('placeholder-desc')
  const resultBox = $('task-result-box')

  if (!task) {
    setPillTone(controllerBadge, null)
    controllerText.textContent = '未选中任务'
    statusBadge.classList.add('is-hidden')
    hudGoal.textContent = '请选择左侧任务或新建浏览器交接任务'
    hudIds.textContent = ''
    sensitiveBanner.classList.add('is-hidden')
    btnTake.disabled = true
    btnDrop.disabled = true
    btnReturn.disabled = true
    btnCancel.disabled = true
    imeInput.disabled = true
    btnFill.disabled = true
    btnInsert.disabled = true
    btnSelectAll.disabled = true
    stageFrame.classList.add('is-hidden')
    stageFrame.classList.remove('is-human')
    stagePlaceholder.classList.remove('is-hidden')
    placeholderTitle.textContent = '等待浏览器画面'
    placeholderDesc.textContent = '创建「浏览器交接」任务后，可在此实时预览画面、显式接管操作并交还给 Bot 完成单次提交。'
    resultBox.classList.add('is-hidden')
    renderTimeline([])
    updateTelemetry()
    return
  }

  // If server dropped our claim (e.g. lease timeout or external drop), clear local claim
  if (state.claim && state.claimTaskId === task.taskId && task.status !== 'human') {
    clearLocalClaim()
  }

  const ctrl = resolveControllerBadge(task)
  setPillTone(controllerBadge, ctrl.tone)
  controllerText.textContent = ctrl.label

  statusBadge.classList.remove('is-hidden')
  statusText.textContent = STATUS_LABELS[task.status] || task.status
  if (task.status === 'completed') setPillTone(statusBadge, 'ok')
  else if (task.status === 'waiting_human') setPillTone(statusBadge, 'warn')
  else if (task.status === 'human') setPillTone(statusBadge, 'brand')
  else if (FINISHED_STATUSES.has(task.status)) setPillTone(statusBadge, 'danger')
  else setPillTone(statusBadge, 'info')

  const events = loadTaskEventsCache(task.taskId, task.runId)
  const latestEvent = events[events.length - 1]
  hudGoal.textContent = latestEvent?.detail || `${task.title || task.kind} · ${STATUS_LABELS[task.status] || task.status}`
  hudIds.textContent = `task=${task.taskId} · run=${task.runId}${task.pageId ? ` · page=${task.pageId.slice(0, 8)}` : ''}`

  // Sensitive / recording-paused indicator
  if (task.blocked) {
    sensitiveBanner.classList.remove('is-hidden')
    sensitiveBanner.classList.add('is-blocked')
    sensitiveText.textContent = '敏感页面 / 页面已变更：录制与实时预览已自动暂停，请取消本次任务以避免重复提交'
  } else if (task.kind === 'browser' && !FINISHED_STATUSES.has(task.status)) {
    sensitiveBanner.classList.remove('is-hidden', 'is-blocked')
    sensitiveText.textContent = '隐私保护已启用：人工输入内容不写入事件流，检测到敏感字段或页面跳转时自动暂停录制与推流'
  } else {
    sensitiveBanner.classList.add('is-hidden')
    sensitiveBanner.classList.remove('is-blocked')
  }

  const isBrowser = task.kind === 'browser'
  const isFinished = FINISHED_STATUSES.has(task.status)
  const ownsHuman = hasActiveClaimFor(task)

  btnTake.disabled = !(isBrowser && !isFinished && !task.blocked && Boolean(task.pageId) && ['running', 'waiting_human'].includes(task.status) && !ownsHuman)
  btnDrop.disabled = !ownsHuman
  btnReturn.disabled = !(ownsHuman && Boolean(task.pageId) && !task.blocked)
  btnCancel.disabled = isFinished || (task.status === 'submitting' && !task.blocked)

  imeInput.disabled = !ownsHuman
  btnFill.disabled = !ownsHuman
  btnInsert.disabled = !ownsHuman
  btnSelectAll.disabled = !ownsHuman

  if (ownsHuman) stageFrame.classList.add('is-human')
  else stageFrame.classList.remove('is-human')

  const canPreview = (
    isBrowser &&
    PREVIEWABLE_STATUSES.has(task.status) &&
    !task.blocked &&
    Boolean(task.pageId) &&
    !isFrameSuspendedFor(task.taskId, task.runId)
  )
  if (!canPreview) {
    stopFrameLoop()
    stageFrame.classList.add('is-hidden')
    stagePlaceholder.classList.remove('is-hidden')
    if (!isBrowser) {
      placeholderTitle.textContent = `${task.title || task.kind}（非浏览器任务）`
      placeholderDesc.textContent = '该任务由本地 DSH 直接执行，可在下方查看执行回执与事件流。'
    } else if (task.blocked) {
      placeholderTitle.textContent = '录制与画面预览已暂停'
      placeholderDesc.textContent = '原页面已触发敏感保护或不可用，推流已停止。请取消任务。'
    } else if (task.status === 'returning' || task.status === 'submitting') {
      placeholderTitle.textContent = '正在交还并核验单次提交...'
      placeholderDesc.textContent = '已停止实时画面推流，Bot 正在原页面核对草稿并执行单次提交。'
    } else if (isFinished) {
      placeholderTitle.textContent = `任务已结束（${STATUS_LABELS[task.status] || task.status}）`
      placeholderDesc.textContent = task.result?.submissions === 1
        ? '已在原合成页面核实单次提交（submissions = 1）。'
        : '浏览器会话已关闭，可在下方查看完整事件与回执。'
    } else {
      placeholderTitle.textContent = '正在准备隔离浏览器页面...'
      placeholderDesc.textContent = 'Bot 正在加载合成校样页并生成初始草稿。'
    }
  } else {
    startFrameLoop()
  }

  // Result box
  if (task.result || task.receipt) {
    resultBox.classList.remove('is-hidden')
    const lines = []
    if (task.result?.reply) lines.push(`DSH 答复：${task.result.reply}`)
    if (task.result?.submissions != null) {
      lines.push(`提交核验：pageId=${task.result.pageId} · verified=${task.result.verified} · submissions=${task.result.submissions}`)
    }
    if (task.receipt?.receiptId) {
      lines.push(`回执编号：${task.receipt.receiptId} (${task.receipt.status})`)
    }
    resultBox.textContent = lines.join('\n') || JSON.stringify(task.result)
  } else {
    resultBox.classList.add('is-hidden')
  }

  const key = taskCacheKey(task.taskId, task.runId)
  $('event-cursor-label').textContent = `Last-Event-ID: ${state.lastEventIdByTask.get(key) || 0}`
  renderTimeline(events)
  updateTelemetry()
}

function renderTimeline(events) {
  const list = $('event-timeline')
  if (!list) return
  list.textContent = ''
  if (!events || events.length === 0) {
    const li = document.createElement('li')
    li.className = 'empty-state'
    li.textContent = '暂无事件记录'
    list.appendChild(li)
    return
  }

  for (const ev of [...events].reverse()) {
    const li = document.createElement('li')
    li.className = 'timeline-item'

    const seq = document.createElement('span')
    seq.className = 'mono muted'
    seq.textContent = `#${ev.seq ?? '-'}`

    const type = document.createElement('span')
    type.className = 'mono'
    type.textContent = ev.type || 'event'

    const detail = document.createElement('span')
    detail.textContent = ev.detail || ''

    const time = document.createElement('span')
    time.className = 'mono muted'
    time.textContent = formatTime(ev.at)

    li.append(seq, type, detail, time)
    list.appendChild(li)
  }
}

function fetchFrameOnce() {
  const task = getSelectedTask()
  if (
    !task ||
    task.kind !== 'browser' ||
    !task.pageId ||
    task.blocked ||
    !PREVIEWABLE_STATUSES.has(task.status) ||
    isFrameSuspendedFor(task.taskId, task.runId)
  ) {
    return Promise.resolve()
  }
  if (state.frameInflightPromise) return state.frameInflightPromise

  const reqTaskId = task.taskId
  const reqRunId = task.runId
  const reqPageId = task.pageId

  const promise = (async () => {
    try {
      const url = `/api/frame?taskId=${encodeURIComponent(reqTaskId)}&runId=${encodeURIComponent(reqRunId)}&pageId=${encodeURIComponent(reqPageId)}&t=${Date.now()}`
      const res = await fetch(url, {
        method: 'GET',
        headers: { 'x-botgo-view': VIEW_HEADER },
        cache: 'no-store',
      })
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) {
          await refreshState()
        }
        return
      }
      if (isFrameSuspendedFor(reqTaskId, reqRunId)) return
      const current = getSelectedTask()
      if (!current || current.taskId !== reqTaskId || current.runId !== reqRunId || !PREVIEWABLE_STATUSES.has(current.status)) {
        return
      }
      const blob = await res.blob()
      const nextUrl = URL.createObjectURL(blob)
      const img = $('stage-img')
      const prevUrl = state.frameObjectUrl
      state.frameObjectUrl = nextUrl
      img.src = nextUrl
      if (prevUrl) URL.revokeObjectURL(prevUrl)
      $('stage-placeholder').classList.add('is-hidden')
      $('stage-frame').classList.remove('is-hidden')
    } catch {
      // Transient frame capture error; next poll will retry
    } finally {
      if (state.frameInflightPromise === promise) {
        state.frameInflightPromise = null
      }
    }
  })()

  state.frameInflightPromise = promise
  return promise
}

function startFrameLoop() {
  if (state.frameTimer) return
  void fetchFrameOnce()
  state.frameTimer = setInterval(() => {
    if (state.activeTab === 'workbench') void fetchFrameOnce()
  }, 550)
}

function stopFrameLoop() {
  if (state.frameTimer) {
    clearInterval(state.frameTimer)
    state.frameTimer = null
  }
  if (state.frameObjectUrl) {
    URL.revokeObjectURL(state.frameObjectUrl)
    state.frameObjectUrl = null
  }
}

function setZoom(level) {
  const n = Number(level)
  if (!VALID_ZOOMS.has(n)) return
  state.zoom = n
  storageSet('zoom', n)
  const wrap = $('stage-wrap')
  if (wrap) {
    for (const z of VALID_ZOOMS) wrap.classList.remove('zoom-' + z)
    wrap.classList.add('zoom-' + n)
  }
  for (const btn of document.querySelectorAll('.zoom-btn')) {
    btn.classList.toggle('is-active', Number(btn.dataset.zoom) === n)
  }
}

function setActiveTab(tab) {
  state.activeTab = tab === 'team' ? 'team' : 'workbench'
  storageSet('activeTab', state.activeTab)
  $('tab-workbench')?.classList.toggle('is-active', state.activeTab === 'workbench')
  $('tab-team')?.classList.toggle('is-active', state.activeTab === 'team')
  $('view-workbench')?.classList.toggle('is-hidden', state.activeTab !== 'workbench')
  $('view-team')?.classList.toggle('is-hidden', state.activeTab !== 'team')
  if (state.activeTab === 'team') void refreshTeamState()
}

/* ---------- Fetch-based Resumable SSE (supports x-botgo-view + Last-Event-ID) ---------- */

function parseSseBlock(block) {
  let id = null
  let event = 'message'
  const dataLines = []
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue
    const idx = line.indexOf(':')
    const field = idx === -1 ? line : line.slice(0, idx)
    let value = idx === -1 ? '' : line.slice(idx + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'id') id = value
    else if (field === 'event') event = value
    else if (field === 'data') dataLines.push(value)
  }
  if (dataLines.length === 0) return null
  return { id, event, data: dataLines.join('\n') }
}

async function consumeSseStream({ url, getLastEventId, onEvent, onStatus, signal }) {
  let backoff = 600
  while (!signal.aborted) {
    try {
      const lastId = getLastEventId()
      const headers = {
        'x-botgo-view': VIEW_HEADER,
        Accept: 'text/event-stream',
      }
      if (lastId > 0) headers['Last-Event-ID'] = String(lastId)

      const res = await fetch(url, { method: 'GET', headers, signal, cache: 'no-store' })
      if (!res.ok) {
        onStatus('disconnected')
        if (res.status === 404 || res.status === 403) return
        throw new Error(`SSE HTTP ${res.status}`)
      }

      const contentType = res.headers.get('content-type') || ''
      if (!contentType.includes('text/event-stream') || !res.body) {
        // Fallback: server returned JSON (older server or non-SSE response)
        const payload = await res.json().catch(() => null)
        if (payload?.events && Array.isArray(payload.events)) {
          for (const ev of payload.events) onEvent({ id: String(ev.seq ?? ''), event: ev.type || 'message', data: JSON.stringify(ev) })
        }
        onStatus('polling')
        await new Promise(r => setTimeout(r, 1500))
        continue
      }

      onStatus('connected')
      backoff = 600
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (!signal.aborted) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split(/\r?\n\r?\n/)
        buffer = parts.pop() || ''
        for (const block of parts) {
          const parsed = parseSseBlock(block)
          if (parsed) onEvent(parsed)
        }
      }
    } catch (err) {
      if (signal.aborted || err?.name === 'AbortError') return
      onStatus('reconnecting')
    }
    if (signal.aborted) return
    await new Promise(r => setTimeout(r, backoff))
    backoff = Math.min(backoff * 2, 5000)
  }
}

function updateSseBadge(mode) {
  const pill = $('pill-sse')
  const text = $('sse-text')
  if (!pill || !text) return
  if (mode === 'connected') {
    setPillTone(pill, 'ok')
    text.textContent = 'SSE 实时连接'
  } else if (mode === 'polling') {
    setPillTone(pill, 'info')
    text.textContent = '事件轮询同步'
  } else if (mode === 'reconnecting') {
    setPillTone(pill, 'warn')
    text.textContent = 'SSE 重连续传中'
  } else {
    setPillTone(pill, 'danger')
    text.textContent = '事件流已断开'
  }
}

function connectGlobalStream() {
  if (state.globalSseAbort) state.globalSseAbort.abort()
  const ac = new AbortController()
  state.globalSseAbort = ac
  state.globalLastEventId = Number(storageGet('globalLastEventId', 0)) || 0

  void consumeSseStream({
    url: '/api/events?stream=1',
    getLastEventId: () => state.globalLastEventId,
    onStatus: updateSseBadge,
    signal: ac.signal,
    onEvent: ({ id, event, data }) => {
      const numId = Number(id)
      if (Number.isSafeInteger(numId) && numId > state.globalLastEventId) {
        state.globalLastEventId = numId
        storageSet('globalLastEventId', numId)
      }
      if (event.startsWith('team.')) {
        if (!isTakeoverMode) void refreshTeamState()
      } else if (event.startsWith('network.') || event.startsWith('plaza.')) {
        if (!isTakeoverMode) void refreshNetworkState()
      } else {
        try {
          const parsed = JSON.parse(data)
          if (parsed?.taskId && parsed?.runId) {
            appendTaskEvent(parsed.taskId, parsed.runId, parsed)
          }
        } catch {
          // Ignore non-JSON payloads
        }
        void refreshState()
      }
    },
  })
}

function connectTaskStream(taskId, runId) {
  if (state.taskSseAbort) state.taskSseAbort.abort()
  if (!taskId || !runId) return
  const ac = new AbortController()
  state.taskSseAbort = ac
  const key = taskCacheKey(taskId, runId)
  loadTaskEventsCache(taskId, runId)

  const url = `/api/events?taskId=${encodeURIComponent(taskId)}&runId=${encodeURIComponent(runId)}&stream=1`
  void consumeSseStream({
    url,
    getLastEventId: () => state.lastEventIdByTask.get(key) || 0,
    onStatus: () => {},
    signal: ac.signal,
    onEvent: ({ id, data }) => {
      try {
        const ev = JSON.parse(data)
        if (!ev.seq && id) ev.seq = Number(id)
        appendTaskEvent(taskId, runId, ev)
        renderSelectedTask()
        void refreshState()
      } catch {
        // Ignore malformed event data
      }
    },
  })
}

/* ---------- Core Workbench Actions ---------- */

async function selectTask(taskId, runId) {
  if (state.selectedTaskId === taskId && state.selectedRunId === runId) return
  // If holding a claim on another task, drop it first
  if (state.claim && state.claimTaskId && state.claimTaskId !== taskId) {
    await dropControl({ silent: true })
  }
  stopFrameLoop()
  state.selectedTaskId = taskId
  state.selectedRunId = runId
  persistSelection()
  loadTaskEventsCache(taskId, runId)
  renderTaskList()
  renderSelectedTask()
  connectTaskStream(taskId, runId)
}

async function refreshState() {
  try {
    const data = await apiGet('/api/state')
    state.serverState = data
    state.tasks = Array.isArray(data.tasks) ? data.tasks : []

    // Recover deep-linked or persisted taskId/runId on first load or if selection disappeared
    if (!state.selectedTaskId) {
      const deepLinked = urlTaskId
        ? state.tasks.find(t => t.taskId === urlTaskId && (!urlRunId || t.runId === urlRunId))
        : null
      const saved = storageGet('selectedTask', null)
      const matched = saved && state.tasks.find(t => t.taskId === saved.taskId && t.runId === saved.runId)
      const fallback = deepLinked || matched || state.tasks.find(t => !FINISHED_STATUSES.has(t.status)) || state.tasks[0]
      if (fallback) {
        state.selectedTaskId = fallback.taskId
        state.selectedRunId = fallback.runId
        persistSelection()
        loadTaskEventsCache(fallback.taskId, fallback.runId)
        connectTaskStream(fallback.taskId, fallback.runId)
      }
    } else {
      const stillThere = state.tasks.find(t => t.taskId === state.selectedTaskId && t.runId === state.selectedRunId)
      if (!stillThere && state.tasks.length > 0) {
        state.selectedTaskId = state.tasks[0].taskId
        state.selectedRunId = state.tasks[0].runId
        persistSelection()
        connectTaskStream(state.selectedTaskId, state.selectedRunId)
      }
    }

    renderHeader()
    renderTaskList()
    renderSelectedTask()
  } catch (err) {
    showNotice(`状态同步失败：${err.message}`, 'danger')
  }
}

async function createTask() {
  const kind = $('new-task-kind')?.value || 'browser'
  const btn = $('btn-create-task')
  if (btn) btn.disabled = true
  try {
    const res = await apiPost('/api/new', { kind })
    const task = res.task
    await refreshState()
    if (task) {
      await selectTask(task.taskId, task.runId)
      showNotice(`已创建任务：${task.title || task.kind} (${task.taskId})`, 'ok')
    }
  } catch (err) {
    showNotice(`创建任务失败：${err.message}`, 'danger')
  } finally {
    if (btn) btn.disabled = false
  }
}

async function openPanel(panel) {
  try {
    await apiPost('/api/open', { panel })
    showNotice(`已请求打开面板：${panel}`, 'ok')
  } catch (err) {
    showNotice(`打开面板 ${panel} 失败：${err.message}`, 'warn')
  }
}

async function emergencyStop() {
  try {
    const cua = await apiPost('/api/emergency-stop', {})
    if (state.serverState) state.serverState.cua = cua
    renderHeader()
    showNotice(`已触发 CUA 急停：${cua.reason || cua.status}`, 'danger')
  } catch (err) {
    showNotice(`急停调用失败：${err.message}`, 'danger')
  }
}

/* ---------- Human Takeover & Input Forwarding ---------- */

function startPulseLoop() {
  if (state.pulseTimer) clearInterval(state.pulseTimer)
  state.pulseTimer = setInterval(async () => {
    if (!state.claim || !state.claimTaskId || !state.claimRunId) return
    try {
      await apiPost('/api/pulse', {
        taskId: state.claimTaskId,
        runId: state.claimRunId,
        claim: state.claim,
      })
      state.lastPulseAt = Date.now()
      updateTelemetry()
    } catch {
      clearLocalClaim()
      await refreshState()
      showNotice('接管心跳已断开，控制权已回退至 waiting_human', 'warn')
    }
  }, 4000)
}

async function takeControl() {
  const task = getSelectedTask()
  if (!task || !task.pageId) return
  try {
    const res = await apiPost('/api/take', {
      taskId: task.taskId,
      runId: task.runId,
      pageId: task.pageId,
    })
    state.claim = res.claim
    state.claimTaskId = task.taskId
    state.claimRunId = task.runId
    state.claimPageId = task.pageId
    state.serial = 0
    state.lastPulseAt = Date.now()
    state.inputChain = Promise.resolve()
    startPulseLoop()
    await refreshState()
    $('ime-input')?.focus()
    showNotice('已取得人工操作权，现在可点击画面或输入中文/文本修改草稿', 'ok')
  } catch (err) {
    showNotice(`接管失败：${err.message}`, 'danger')
    await refreshState()
  }
}

function sendInputAction(action) {
  const task = getSelectedTask()
  if (!hasActiveClaimFor(task)) return Promise.resolve(false)
  const taskId = state.claimTaskId
  const runId = state.claimRunId
  const pageId = state.claimPageId
  const claim = state.claim

  state.serial += 1
  const serial = state.serial
  updateTelemetry()

  const run = state.inputChain.then(async () => {
    if (state.claim !== claim) return false
    try {
      await apiPost('/api/input', { taskId, runId, pageId, claim, serial, action })
      if (!isFrameSuspendedFor(taskId, runId)) void fetchFrameOnce()
      return true
    } catch (err) {
      clearLocalClaim()
      await refreshState()
      showNotice(`输入未确认：${err.message}`, 'warn')
      return false
    }
  })
  state.inputChain = run.catch(() => false)
  return run
}

async function dropControl({ silent = false } = {}) {
  if (!state.claim || !state.claimTaskId || !state.claimRunId) return
  const payload = {
    taskId: state.claimTaskId,
    runId: state.claimRunId,
    claim: state.claim,
  }
  clearLocalClaim()
  try {
    await apiPost('/api/drop', payload)
    await refreshState()
    if (!silent) showNotice('已断开接管，任务状态已回到 waiting_human', 'warn')
  } catch (err) {
    if (!silent) showNotice(`断开接管失败：${err.message}`, 'danger')
    await refreshState()
  }
}

async function returnToAgent() {
  const task = getSelectedTask()
  if (!hasActiveClaimFor(task)) return
  const payload = {
    taskId: state.claimTaskId,
    runId: state.claimRunId,
    claim: state.claim,
    pageId: state.claimPageId,
  }
  const suspendKey = taskCacheKey(payload.taskId, payload.runId)
  state.frameSuspendedKey = suspendKey
  stopFrameLoop()
  if (state.pulseTimer) {
    clearInterval(state.pulseTimer)
    state.pulseTimer = null
  }
  try {
    await state.inputChain
    if (state.frameInflightPromise) {
      await state.frameInflightPromise
    }
    await apiPost('/api/return', payload)
    clearLocalClaim()
    await refreshState()
    showNotice('已交还给 Bot，正在重新识别并执行单次提交', 'ok')
  } catch (err) {
    if (state.claim === payload.claim) startPulseLoop()
    showNotice(`交还失败：${err.message}`, 'danger')
    await refreshState()
  } finally {
    if (state.frameSuspendedKey === suspendKey) {
      state.frameSuspendedKey = null
    }
  }
}

async function cancelTask() {
  const task = getSelectedTask()
  if (!task) return
  const suspendKey = taskCacheKey(task.taskId, task.runId)
  state.frameSuspendedKey = suspendKey
  stopFrameLoop()
  try {
    if (hasActiveClaimFor(task)) clearLocalClaim()
    if (state.frameInflightPromise) {
      await state.frameInflightPromise
    }
    await apiPost('/api/cancel', { taskId: task.taskId, runId: task.runId })
    await refreshState()
    showNotice('任务已取消，后续回调将被忽略', 'warn')
  } catch (err) {
    showNotice(`取消失败：${err.message}`, 'danger')
    await refreshState()
  } finally {
    if (state.frameSuspendedKey === suspendKey) {
      state.frameSuspendedKey = null
    }
  }
}

/* ---------- Compact Bot Node & PeerNode Plaza Panel ---------- */

async function refreshNetworkState() {
  if (isTakeoverMode) return
  try {
    const data = await apiGet('/api/network/state')
    state.networkState = {
      available: Boolean(data?.available),
      bots: Array.isArray(data?.bots) ? data.bots : [],
      edges: Array.isArray(data?.edges) ? data.edges : [],
      memories: Array.isArray(data?.memories) ? data.memories : [],
      stats: data?.stats && typeof data.stats === 'object' ? data.stats : null,
    }
    renderNetworkPanel()
  } catch {
    // Gracefully hide panel if network endpoint is unavailable
    $('network-plaza-card')?.classList.add('is-hidden')
    $('pill-network')?.classList.add('is-hidden')
  }
}

function renderNetworkPanel() {
  const card = $('network-plaza-card')
  const pill = $('pill-network')
  const pillText = $('network-pill-text')
  if (!card || isTakeoverMode) return

  const { available, bots, edges, stats } = state.networkState
  if (!available || (bots.length === 0 && edges.length === 0)) {
    card.classList.add('is-hidden')
    pill?.classList.add('is-hidden')
    return
  }

  card.classList.remove('is-hidden')
  if (pill && pillText) {
    pill.classList.remove('is-hidden')
    pillText.textContent = `专家节点: ${bots.length} · 突触: ${edges.length}`
  }

  const statsEl = $('network-stats-row')
  if (statsEl) {
    const reuseText = stats?.expertReuseRate != null
      ? `复用率 ${Math.round(Number(stats.expertReuseRate) * 100)}%`
      : `专家复用 ${stats?.reuseCount ?? 0} 次`
    const avgHops = stats?.avgHops != null ? Number(stats.avgHops).toFixed(1) : '-'
    const routeText = stats?.totalRoutes != null ? ` · 路由 ${stats.foundRoutes ?? 0}/${stats.totalRoutes}` : ''
    statsEl.textContent = `${reuseText} · 平均跳数 ${avgHops}${routeText} · 共享记忆 ${stats?.sharedMemoryCount ?? 0}`
  }

  const botsEl = $('network-bots-list')
  if (botsEl) {
    botsEl.textContent = ''
    for (const bot of bots.slice(0, 4)) {
      const row = document.createElement('div')
      row.className = 'network-row'
      const name = document.createElement('span')
      name.textContent = bot.displayName || bot.botId
      const tag = document.createElement('span')
      tag.className = 'network-tag'
      const domains = Array.isArray(bot.domains) && bot.domains.length > 0 ? bot.domains.slice(0, 2).join(', ') : (bot.status || 'idle')
      tag.textContent = domains
      row.append(name, tag)
      botsEl.appendChild(row)
    }
  }

  const edgesEl = $('network-edges-list')
  if (edgesEl) {
    edgesEl.textContent = ''
    const topEdges = [...edges].sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0)).slice(0, 4)
    for (const edge of topEdges) {
      const row = document.createElement('div')
      row.className = 'network-row'
      const route = document.createElement('span')
      route.className = 'mono'
      route.textContent = `${edge.fromBot} → ${edge.toBot}`
      const tag = document.createElement('span')
      tag.className = 'network-tag'
      tag.textContent = `${edge.domain || '*'} · ${Number(edge.weight || 0).toFixed(2)}`
      row.append(route, tag)
      edgesEl.appendChild(row)
    }
  }
}

/* ---------- Multi-Agent Team Board ---------- */

async function refreshTeamState() {
  try {
    const data = await apiGet('/api/team/state')
    state.teamState = {
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      mailbox: Array.isArray(data.mailbox) ? data.mailbox : [],
      stats: data.stats || null,
    }
    renderTeamBoard()
  } catch (err) {
    // If team endpoints are not mounted yet, keep UI graceful
    if (err.status !== 404) {
      showNotice(`团队看板同步失败：${err.message}`, 'warn')
    }
  }
}

function renderTeamBoard() {
  const { tasks, mailbox, stats } = state.teamState
  $('badge-team').textContent = String(tasks.length)
  $('mailbox-count-label').textContent = `${mailbox.length} 条`

  const statsEl = $('team-stats-summary')
  if (statsEl && stats) {
    statsEl.textContent = `总计 ${stats.total ?? tasks.length} · 运行 ${stats.running ?? 0} · 待验收 ${stats.awaiting_acceptance ?? 0} · 已验收 ${stats.accepted ?? 0}`
  }

  // Render DAG Tasks
  const dagEl = $('team-dag-list')
  dagEl.textContent = ''
  if (tasks.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty-state'
    empty.textContent = '暂无团队 DAG 任务，可在下方创建'
    dagEl.appendChild(empty)
  } else {
    for (const task of tasks) {
      const node = document.createElement('div')
      node.className = 'dag-node'

      const head = document.createElement('div')
      head.className = 'dag-node-head'

      const left = document.createElement('div')
      const strong = document.createElement('strong')
      strong.textContent = task.title || task.taskId
      const idSpan = document.createElement('span')
      idSpan.className = 'small mono muted'
      idSpan.textContent = ` (${task.taskId} · v${task.version ?? 1})`
      left.append(strong, idSpan)

      const badge = document.createElement('span')
      badge.className = 'pill'
      if (task.status === 'accepted') badge.classList.add('pill-ok')
      else if (task.status === 'awaiting_acceptance') badge.classList.add('pill-warn')
      else if (task.status === 'failed') badge.classList.add('pill-danger')
      else if (task.status === 'running' || task.status === 'ready') badge.classList.add('pill-info')
      badge.textContent = TEAM_STATUS_LABELS[task.status] || task.status

      head.append(left, badge)
      node.appendChild(head)

      const meta = document.createElement('div')
      meta.className = 'small muted'
      meta.textContent = `执行者: ${task.executorId || task.assignee || '-'} · 验收者: ${task.acceptorId || task.acceptor || '待定'} · 重试: ${task.attempts ?? 0}/${task.maxRetries ?? 2}`
      node.appendChild(meta)

      if (Array.isArray(task.deps) && task.deps.length > 0) {
        const depsRow = document.createElement('div')
        depsRow.className = 'dag-deps'
        const lbl = document.createElement('span')
        lbl.className = 'muted'
        lbl.textContent = '依赖:'
        depsRow.appendChild(lbl)
        for (const dep of task.deps) {
          const chip = document.createElement('span')
          chip.className = 'dep-chip'
          chip.textContent = dep
          depsRow.appendChild(chip)
        }
        node.appendChild(depsRow)
      }

      if (task.acceptanceNote || task.error) {
        const note = document.createElement('div')
        note.className = 'small muted'
        note.textContent = task.error ? `错误: ${task.error}` : `验收备注: ${task.acceptanceNote}`
        node.appendChild(note)
      }

      const actions = document.createElement('div')
      actions.className = 'dag-actions'

      if (task.status === 'ready' || task.status === 'running') {
        const completeBtn = document.createElement('button')
        completeBtn.type = 'button'
        completeBtn.className = 'btn btn-sm'
        completeBtn.textContent = '提交执行结果'
        completeBtn.addEventListener('click', () => completeTeamTask(task))
        actions.appendChild(completeBtn)
      }

      if (task.status === 'awaiting_acceptance') {
        const acceptBtn = document.createElement('button')
        acceptBtn.type = 'button'
        acceptBtn.className = 'btn btn-primary btn-sm'
        acceptBtn.textContent = '验收通过'
        acceptBtn.addEventListener('click', () => acceptTeamTask(task))

        const rejectBtn = document.createElement('button')
        rejectBtn.type = 'button'
        rejectBtn.className = 'btn btn-danger-outline btn-sm'
        rejectBtn.textContent = '驳回重做'
        rejectBtn.addEventListener('click', () => rejectTeamTask(task))

        actions.append(acceptBtn, rejectBtn)
      }

      if (actions.childNodes.length > 0) node.appendChild(actions)
      dagEl.appendChild(node)
    }
  }

  // Render Mailbox
  const mailEl = $('team-mailbox-list')
  mailEl.textContent = ''
  if (mailbox.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty-state'
    empty.textContent = '暂无团队信箱消息'
    mailEl.appendChild(empty)
  } else {
    for (const msg of mailbox) {
      const card = document.createElement('div')
      card.className = 'mailbox-item'

      const head = document.createElement('div')
      head.className = 'mailbox-head'

      const route = document.createElement('span')
      route.className = 'mono'
      route.textContent = `${msg.from} → ${msg.to}`

      const badge = document.createElement('span')
      badge.className = 'pill'
      if (msg.state === 'acked') badge.classList.add('pill-ok')
      else if (msg.state === 'delivered') badge.classList.add('pill-info')
      else badge.classList.add('pill-warn')
      badge.textContent = MAILBOX_STATE_LABELS[msg.state] || msg.state

      head.append(route, badge)
      card.appendChild(head)

      const body = document.createElement('div')
      body.textContent = typeof msg.payload === 'string' ? msg.payload : JSON.stringify(msg.payload ?? '')
      card.appendChild(body)

      const meta = document.createElement('div')
      meta.className = 'mono muted'
      meta.textContent = `key=${msg.deliveryKey} · ${formatTime(msg.updatedAt || msg.createdAt)}`
      card.appendChild(meta)

      const row = document.createElement('div')
      row.className = 'btn-group'
      if (msg.state === 'queued') {
        const deliverBtn = document.createElement('button')
        deliverBtn.type = 'button'
        deliverBtn.className = 'btn btn-sm'
        deliverBtn.textContent = '标记送达'
        deliverBtn.addEventListener('click', () => deliverMailboxMessage(msg))
        row.appendChild(deliverBtn)
      } else if (msg.state === 'delivered') {
        const ackBtn = document.createElement('button')
        ackBtn.type = 'button'
        ackBtn.className = 'btn btn-primary btn-sm'
        ackBtn.textContent = '确认回执 (Ack)'
        ackBtn.addEventListener('click', () => ackMailboxMessage(msg))
        row.appendChild(ackBtn)
      }
      if (row.childNodes.length > 0) card.appendChild(row)
      mailEl.appendChild(card)
    }
  }
}

async function createTeamTask() {
  const title = $('team-task-title')?.value.trim()
  const assignee = $('team-task-assignee')?.value.trim() || 'agent-worker'
  const depsRaw = $('team-task-deps')?.value.trim() || ''
  if (!title) {
    showNotice('请输入 DAG 任务名称', 'warn')
    return
  }
  const deps = depsRaw ? depsRaw.split(',').map(s => s.trim()).filter(Boolean) : []
  try {
    await apiPost('/api/team/tasks', { title, assignee, deps })
    $('team-task-title').value = ''
    $('team-task-deps').value = ''
    await refreshTeamState()
    showNotice(`已添加 DAG 任务：${title}`, 'ok')
  } catch (err) {
    showNotice(`添加 DAG 任务失败：${err.message}`, 'danger')
  }
}

async function completeTeamTask(task) {
  try {
    await apiPost('/api/team/tasks/complete', {
      taskId: task.taskId,
      executorId: task.executorId || task.assignee || 'agent-worker',
      result: { summary: '工作台提交完成' },
    })
    await refreshTeamState()
    showNotice(`任务 ${task.taskId} 已提交，等待独立验收`, 'ok')
  } catch (err) {
    showNotice(`提交失败：${err.message}`, 'danger')
  }
}

async function acceptTeamTask(task) {
  const acceptorId = $('team-acceptor-id')?.value.trim() || 'reviewer-human'
  try {
    await apiPost('/api/team/tasks/accept', {
      taskId: task.taskId,
      acceptorId,
      expectedVersion: task.version,
      note: '工作台核验通过',
    })
    await refreshTeamState()
    showNotice(`任务 ${task.taskId} 验收通过`, 'ok')
  } catch (err) {
    showNotice(`验收被拒绝：${err.message}`, 'danger')
    await refreshTeamState()
  }
}

async function rejectTeamTask(task) {
  const acceptorId = $('team-acceptor-id')?.value.trim() || 'reviewer-human'
  try {
    await apiPost('/api/team/tasks/reject', {
      taskId: task.taskId,
      acceptorId,
      expectedVersion: task.version,
      reason: '需补充核对后重新提交',
    })
    await refreshTeamState()
    showNotice(`任务 ${task.taskId} 已驳回`, 'warn')
  } catch (err) {
    showNotice(`驳回失败：${err.message}`, 'danger')
    await refreshTeamState()
  }
}

async function sendMailboxMessage() {
  const to = $('mailbox-to')?.value.trim()
  const body = $('mailbox-body')?.value.trim()
  if (!to || !body) {
    showNotice('请填写接收者与消息内容', 'warn')
    return
  }
  const from = $('team-acceptor-id')?.value.trim() || 'workspace-user'
  const deliveryKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  try {
    await apiPost('/api/team/mailbox/send', {
      from,
      to,
      topic: 'workspace.note',
      payload: { text: body },
      deliveryKey,
    })
    $('mailbox-body').value = ''
    await refreshTeamState()
    showNotice(`消息已入队发送至 ${to}`, 'ok')
  } catch (err) {
    showNotice(`发送失败：${err.message}`, 'danger')
  }
}

async function deliverMailboxMessage(msg) {
  try {
    await apiPost('/api/team/mailbox/deliver', {
      id: msg.id,
      deliveryKey: msg.deliveryKey,
      recipient: msg.to,
    })
    await refreshTeamState()
  } catch (err) {
    showNotice(`标记送达失败：${err.message}`, 'danger')
  }
}

async function ackMailboxMessage(msg) {
  try {
    await apiPost('/api/team/mailbox/ack', {
      id: msg.id,
      deliveryKey: msg.deliveryKey,
      recipient: msg.to,
      note: '工作台已确认回执',
    })
    await refreshTeamState()
  } catch (err) {
    showNotice(`确认回执失败：${err.message}`, 'danger')
  }
}

/* ---------- Event Wiring ---------- */

function bindEvents() {
  $('btn-notice-close')?.addEventListener('click', hideNotice)
  $('btn-emergency-stop')?.addEventListener('click', emergencyStop)
  $('btn-refresh-state')?.addEventListener('click', refreshState)
  $('btn-create-task')?.addEventListener('click', createTask)

  for (const tabBtn of document.querySelectorAll('.nav-tab')) {
    tabBtn.addEventListener('click', () => setActiveTab(tabBtn.dataset.tab))
  }

  for (const panelBtn of document.querySelectorAll('.panel-btn')) {
    panelBtn.addEventListener('click', () => openPanel(panelBtn.dataset.panel))
  }

  for (const zoomBtn of document.querySelectorAll('.zoom-btn')) {
    zoomBtn.addEventListener('click', () => setZoom(zoomBtn.dataset.zoom))
  }

  $('btn-take')?.addEventListener('click', takeControl)
  $('btn-drop')?.addEventListener('click', () => dropControl())
  $('btn-return')?.addEventListener('click', returnToAgent)
  $('btn-cancel')?.addEventListener('click', cancelTask)

  // Stage pointer click forwarding (normalized [0, 1] coordinates)
  $('stage-img')?.addEventListener('click', e => {
    const task = getSelectedTask()
    if (!hasActiveClaimFor(task)) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    $('stage-frame')?.focus()
    void sendInputAction({ type: 'click', x, y })
  })

  // Stage keyboard / paste / compositionend forwarding
  const stageFrame = $('stage-frame')
  stageFrame?.addEventListener('keydown', e => {
    const task = getSelectedTask()
    if (!hasActiveClaimFor(task) || e.isComposing) return
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      void sendInputAction({ type: 'selectAll' })
      return
    }
    if (SPECIAL_KEYS.has(e.key)) {
      e.preventDefault()
      void sendInputAction({ type: 'key', key: e.key })
      return
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
      const clean = sanitizeText(e.key)
      if (clean) {
        e.preventDefault()
        void sendInputAction({ type: 'insert', text: clean })
      }
    }
  })

  stageFrame?.addEventListener('paste', e => {
    const task = getSelectedTask()
    if (!hasActiveClaimFor(task)) return
    const text = sanitizeText(e.clipboardData?.getData('text') || '')
    if (!text) return
    e.preventDefault()
    void sendInputAction({ type: 'insert', text })
  })

  stageFrame?.addEventListener('compositionend', e => {
    const task = getSelectedTask()
    if (!hasActiveClaimFor(task)) return
    const text = sanitizeText(e.data || '')
    if (text) void sendInputAction({ type: 'insert', text })
  })

  // Dedicated Chinese IME / text / paste bar
  const imeInput = $('ime-input')
  imeInput?.addEventListener('compositionstart', () => {
    state.imeComposing = true
  })
  imeInput?.addEventListener('compositionend', e => {
    state.imeComposing = false
    const task = getSelectedTask()
    if (!hasActiveClaimFor(task)) return
    const text = sanitizeText(e.data || '')
    if (text) {
      void sendInputAction({ type: 'insert', text })
    }
  })
  imeInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !state.imeComposing && !e.isComposing) {
      e.preventDefault()
      const clean = sanitizeText(imeInput.value)
      if (clean) void sendInputAction({ type: 'fill', text: clean })
      else void sendInputAction({ type: 'key', key: 'Enter' })
    }
  })

  $('btn-fill-text')?.addEventListener('click', () => {
    const clean = sanitizeText($('ime-input')?.value || '')
    if (!clean) {
      showNotice('请输入要覆盖写入的文本', 'warn')
      return
    }
    void sendInputAction({ type: 'fill', text: clean })
  })

  $('btn-insert-text')?.addEventListener('click', () => {
    const clean = sanitizeText($('ime-input')?.value || '')
    if (!clean) {
      showNotice('请输入要追加的文本', 'warn')
      return
    }
    void sendInputAction({ type: 'insert', text: clean })
  })

  $('btn-select-all')?.addEventListener('click', () => {
    void sendInputAction({ type: 'selectAll' })
  })

  // Team Board controls
  $('btn-team-refresh')?.addEventListener('click', refreshTeamState)
  $('btn-team-create')?.addEventListener('click', createTeamTask)
  $('btn-mailbox-send')?.addEventListener('click', sendMailboxMessage)

  // Clean lease release when tab closes or reloads
  window.addEventListener('pagehide', () => {
    if (state.claim && state.claimTaskId && state.claimRunId) {
      try {
        fetch('/api/drop', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            'x-botgo-view': VIEW_HEADER,
          },
          body: JSON.stringify({
            taskId: state.claimTaskId,
            runId: state.claimRunId,
            claim: state.claim,
          }),
        })
      } catch {
        // Ignore unload network errors
      }
    }
  })
}

function applyMode() {
  document.body.classList.toggle('mode-takeover', isTakeoverMode)
  $('pill-takeover-mode')?.classList.toggle('is-hidden', !isTakeoverMode)
  $('link-full-workbench')?.classList.toggle('is-hidden', !isTakeoverMode)
  if (isTakeoverMode) {
    document.title = 'BotGo · 人工接管'
  }
}

async function init() {
  applyMode()
  bindEvents()
  setZoom(storageGet('zoom', 100))
  setActiveTab(isTakeoverMode ? 'workbench' : storageGet('activeTab', 'workbench'))
  if (isTakeoverMode) {
    await refreshState()
  } else {
    await Promise.all([refreshState(), refreshTeamState(), refreshNetworkState()])
  }
  connectGlobalStream()

  // Background safety poll in case SSE is unavailable
  state.pollTimer = setInterval(() => {
    void refreshState()
    if (!isTakeoverMode) {
      if (state.activeTab === 'team') void refreshTeamState()
      void refreshNetworkState()
    }
  }, 5000)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void init(), { once: true })
} else {
  void init()
}
