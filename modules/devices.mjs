/** Offline HarmonyOS display, control inspection and deterministic event replay. */
const devices = {
  tablet: { title: '平板', icon: 'monitor', size: '2560 × 1600' },
  phone: { title: '手机', icon: 'phone', size: '1080 × 2400' },
}
const modes = { duplicate: '重报与漏报', order: '顺序颠倒', window: '缺采集窗口', match: '逐项匹配' }
const tabs = { replay: '打点回放', tree: '控件树', history: '执行记录' }
const outcomes = { ALERT: '序列告警', MATCH: '样例匹配', UNVERIFIED: '无法核验' }
const historyLimit = 24

// Each control identifies its screen anchor and the first associated step.
const controls = {
  game:     ['PG-251', 2, '首发卡片', 'GameCard', 'game.featured'],
  reserve:  ['PG-251', 5, '立即预约', 'Button', 'game.reserve'],
  service:  ['PG-252', 1, '通勤助手', 'ServiceCard', 'transit.entry'],
  retry:    ['PG-252', 5, '失败重试', 'Button', 'transit.retry'],
  'slot-a': ['PG-253', 2, '资讯卡位 A', 'NewsCard', 'news.slotA'],
  'slot-b': ['PG-253', 3, '资讯卡位 B', 'NewsCard', 'news.slotB'],
}
const plans = {
  'PG-251': {
    title: '游戏推荐', mode: 'match', step: 2,
    note: '从首发卡片预约游戏，返回后核对卡片状态。',
    steps: [
      ['进入推荐页', 'home', 'game'], ['首发卡曝光', 'show_card', 'game'],
      ['点击首发卡', 'tap_card', 'game'], ['进入详情页', 'detail', 'game'],
      ['点击预约', 'reserve', 'reserve'], ['预约成功', 'booked', 'reserve'],
      ['返回推荐页', 'back', 'game'], ['卡片已预约', 'reserved', 'reserve'],
    ],
  },
  'PG-252': {
    title: '元服务', mode: 'order', step: 5,
    note: '首次请求超时，点击重试后核对兜底页和原任务。',
    steps: [
      ['打开元服务', 'open', 'service'], ['发起请求', 'request', 'service'],
      ['请求超时', 'timeout', 'service'], ['显示兜底页', 'fallback', 'retry'],
      ['点击重试', 'retry', 'retry'], ['重试成功', 'success', 'retry'],
      ['收起兜底页', 'close', 'retry'], ['恢复原任务', 'resume', 'service'],
    ],
  },
  'PG-253': {
    title: '内容分发', mode: 'duplicate', step: 3,
    note: '同一内容分放 A、B 两个卡位。按卡位和可见区间分别计数。',
    steps: [
      ['进入推荐页', 'home', 'slot-a'], ['曝光 A · 区间 1', 'show_A1', 'slot-a'],
      ['曝光 B · 区间 1', 'show_B1', 'slot-b'], ['点击卡片 A', 'tap_A', 'slot-a'],
      ['进入详情页', 'detail', 'slot-a'], ['返回推荐页', 'back', 'slot-a'],
      ['曝光 A · 区间 2', 'show_A2', 'slot-a'], ['退出推荐页', 'exit', 'slot-a'],
    ],
  },
}

// The reports are authored separately from the operation plans, in collection order.
const reports = {
  'PG-251': {
    duplicate: 'home show_card show_card detail reserve booked back reserved',
    order: 'home show_card tap_card detail reserve booked reserved back',
    match: 'home show_card tap_card detail reserve booked back reserved',
  },
  'PG-252': {
    duplicate: 'open request request fallback retry success close resume',
    order: 'open request timeout fallback retry success resume close',
    match: 'open request timeout fallback retry success close resume',
  },
  'PG-253': {
    duplicate: 'home show_A1 show_A1 tap_A detail back show_A2 exit',
    order: 'home show_A1 show_B1 tap_A detail back exit show_A2',
    match: 'home show_A1 show_B1 tap_A detail back show_A2 exit',
  },
}

/**
 * Resolve the event and control for each planned operation, independent of reports.
 * @param {string} issueId Sample requirement.
 * @returns {Array<{action:string,event:string,control:string}>} Ordered prediction.
 */
export function predictDeviceSteps(issueId) {
  if (!Object.hasOwn(plans, issueId)) throw new RangeError('此需求没有离线设备样例')
  return plans[issueId].steps.map(([action, event, control]) => ({ action, event, control }))
}

/**
 * Compare an ordered capture against the prediction without sorting either input.
 * @param {string[]} expected Expected event IDs, including occurrence identity.
 * @param {{complete:boolean,ordered:boolean,events:string[]}|null} capture Independent synthetic report.
 * @returns {object} Verdict, one-based first difference and any count differences.
 */
export function compareDeviceEvents(expected, capture) {
  if (!expected.length || !capture || capture.complete !== true || capture.ordered !== true ||
      !Array.isArray(capture.events) || !capture.events.every(id => typeof id === 'string' && id.length)) {
    return { code: 'UNVERIFIED', first: null }
  }
  const actual = capture.events
  const differences = new Map()
  for (const id of expected) differences.set(id, (differences.get(id) ?? 0) + 1)
  for (const id of actual) differences.set(id, (differences.get(id) ?? 0) - 1)
  const missing = [], duplicate = [], extra = []
  for (const [id, count] of differences) {
    const dest = count > 0 ? missing : expected.includes(id) ? duplicate : extra
    for (let n = 0; n < Math.abs(count); n++) dest.push(id)
  }
  const mismatch = expected.findIndex((event, index) => event !== actual[index])
  const first = mismatch !== -1 ? mismatch + 1 : actual.length === expected.length ? null : expected.length + 1
  return { code: first === null ? 'MATCH' : 'ALERT', first, missing, duplicate, extra }
}

function verdict(run) {
  return compareDeviceEvents(run.steps.map(step => step.event), run.capture)
}

/**
 * Create an immutable history update. Only a deliberate local replay creates a record.
 * @param {object|undefined} data Previous offline records.
 * @param {{issueId:string,device:string,mode:string}} choice Selected synthetic fixture.
 * @param {string} at Local replay timestamp in ISO format.
 * @returns {object} Next bounded history with the newest snapshot first.
 */
export function recordDeviceReplay(data, { issueId, device, mode }, at) {
  if (!Object.hasOwn(devices, device) || !Object.hasOwn(modes, mode)) throw new RangeError('未知的合成设备或场景')
  const steps = predictDeviceSteps(issueId)
  const capture = mode === 'window' ? null : {
    ordered: true, complete: true, events: reports[issueId][mode].split(' '),
  }
  const serial = (data?.serial ?? 0) + 1
  const run = { id: 'SIM-' + String(serial).padStart(4, '0'), synthetic: true, at, device, issueId, mode, steps, capture }
  return { serial, runs: [run, ...(data?.runs ?? [])].slice(0, historyLimit) }
}

// Local vector illustrations keep the synthetic display independent of device screenshots.
function artwork(scene) {
  const game = scene === 'game'
  return `<svg class="pgd-art" viewBox="0 0 180 94" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="180" height="94" fill="${game ? '#244b75' : '#efcfa9'}"/>
    <circle cx="${game ? 127 : 108}" cy="34" r="${game ? 21 : 14}" fill="${game ? '#fbe0aa' : '#ed8359'}"/>
    ${game ? `<g stroke="#d0e7ee" fill="none"><ellipse cx="127" cy="34" rx="37" ry="6" transform="rotate(-24 127 34)"/>
      <path d="M80 9v9m-4.5-4.5h9M86 35v6m-3-3h6M159 8v6m-3-3h6"/></g>
      <path fill="#477ba0" d="M0 49 26 24 64 56 86 45 129 72 180 30V94H0Z"/>
      <path fill="#76aeab" d="M0 71 50 57 95 76 122 59 180 48V94H0Z"/>
      <path fill="#163453" d="M0 45 32 66 60 68 93 86 156 70 180 61V94H0Z"/> `
    : `<path fill="#457c89" d="M0 53Q46 48 83 54T180 50V94H0Z"/>
      <path fill="#234157" d="M0 76 37 66 68 58 102 73 128 86 180 80V94H0Z"/>
      <g transform="translate(8 0)"><path fill="#fff1df" d="M55 62 62 25H73L79 62Z"/><path fill="#b44940" d="M56 24 67 14 80 24ZM58 43 76 37 77 46 57 52Z"/></g>
      <path stroke="#c8dfde" stroke-width="2" d="M121 65h33m-16 6h28"/> `}
  </svg>`
}

function screen(view) {
  const { icon, device, selected } = view
  const deviceInfo = devices[device]
  const hit = (id, body) => `<button type="button" data-dev-hit="${id}" aria-pressed="${selected.control === id}"
    aria-label="定位控件 · ${controls[id][2]}" title="查看控件 · ${controls[id][2]}">${body}</button>`
  return `<section class="pgd-canvas" aria-label="负一屏合成画面">
    <div class="pgd-between pgd-hint"><span>${icon('layers', 14)} 合成画面</span><span>${deviceInfo.title}样例　${deviceInfo.size}</span></div>
    <div class="pgd-stage">
      <div class="pgd-frame" data-dev-screen="${device}">
        <div class="pgd-glass">
          <div class="pgd-mast"><strong>负一屏</strong><span>今日推荐</span></div>
          <div class="pgd-feed">
            <div class="pgd-game">
              ${hit('game', artwork('game') + '<span>新游首发</span><b>逐星山谷</b>')}
              ${hit('reserve', '立即预约')}
            </div>
            <div class="pgd-transit">
              ${hit('service', icon('pin', 17) + '<b>通勤助手</b><small>元服务暂不可用</small>')}
              ${hit('retry', '重试')}
            </div>
            ${['a', 'b'].map(letter => hit('slot-' + letter, `${artwork('news')}<span>资讯 · ${letter.toUpperCase()} 位</span><b>海边的灯塔</b>`)).join('')}
          </div>
          <i class="pgd-gesture" aria-hidden="true"></i>
        </div>
      </div>
    </div>
    <div class="pgd-between pgd-current">
      <span>${icon('focus', 15)} ${controls[selected.control][2]}</span>
      <code data-dev-locator>${controls[selected.control][4]}</code>
    </div>
  </section>`
}

function chooseLabel(id, items) {
  return items.find(item => item.id === id)?.title || plans[id].title
}

function toolbar(view) {
  const { icon, device, issueId, esc, items } = view
  return `<header class="pgd-bar">
    <div class="pg-seg" role="group" aria-label="合成设备类型">
      ${Object.entries(devices).map(([key, option]) => `<button type="button" data-dev-device="${key}" aria-pressed="${device === key}">
        ${icon(option.icon, 15)}${option.title}</button>`).join('')}
    </div>
    <select class="pg-input" data-dev-issue aria-label="回放需求">
      ${Object.keys(plans).map(id => `<option value="${id}" ${id === issueId ? 'selected' : ''}>${id}　${esc(chooseLabel(id, items))}</option>`).join('')}
    </select>
    <span class="pg-grow"></span>
    <button type="button" class="pg-btn" data-dev-action="evidence">${icon('checklist', 15)}需求验收</button>
    <button type="button" class="pg-btn" data-dev-action="hilog" title="打开独立日志工作台，不导入合成记录">${icon('log', 15)}HiLog 工作台</button>
  </header>`
}

function verdictLabel(code, icon) {
  const shape = code === 'ALERT' ? 'alert' : code === 'MATCH' ? 'check' : 'clock'
  return `<strong class="pgd-verdict" data-dev-verdict="${code}">${icon(shape, 15)}${outcomes[code]}</strong>`
}

function finding(view) {
  const { run, issueId, icon, esc, steps } = view
  if (!run) return `<div class="pgd-note" data-dev-verdict="READY"><b>预期 ${steps.length} 条</b>　${plans[issueId].note}</div>`
  const result = verdict(run)
  const lead = `${verdictLabel(result.code, icon)}<span>预期 ${steps.length}　实报 ${run.capture?.events.length ?? '未知'}</span>`
  let text
  if (result.code === 'MATCH') text = '事件与顺序均匹配。真机表现和实际入库情况仍待核对。'
  else if (result.code === 'UNVERIFIED') text = '缺少采集窗口，无法判断是否漏报或错序。'
  else {
    const parts = [['重报', result.duplicate], ['漏报', result.missing], ['额外', result.extra]]
      .filter(([, ids]) => ids.length).map(([label, ids]) => label + ' ' + ids.join('、'))
    text = '第 ' + result.first + ' 条出现差异，' + (parts.length ? parts.join('，') : '事件顺序颠倒') + '。'
  }
  return `<div class="pgd-note" role="status"><div class="pgd-between">${lead}<code>${esc(run.id)}</code></div>${esc(text)}</div>`
}

function replay(view) {
  const { run, steps, mode, step, icon, esc } = view
  const actual = run?.capture?.events
  return `<section>
    <div class="pgd-play">
      <select class="pg-input" data-dev-mode aria-label="合成实报场景">
        ${Object.entries(modes).map(([key, name]) => `<option value="${key}" ${key === mode ? 'selected' : ''}>${name}</option>`).join('')}
      </select>
      <button type="button" class="pg-btn primary" data-dev-action="replay">${icon('play', 14)}回放样例</button>
    </div>
    ${finding(view)}
    <div class="pgd-events" aria-label="操作预期与独立合成实报">
      <div class="pgd-line pgd-legend"><span>序</span><span>操作</span><span>预期事件</span><span>合成实报</span></div>
      ${steps.map((row, i) => {
        const difference = actual && actual[i] !== row.event
        return `<button type="button" class="pgd-line" data-dev-step="${i + 1}" aria-pressed="${step === i + 1}"
          ${difference ? 'data-dev-mismatch' : ''} title="定位画面中的${controls[row.control][2]}">
          <span>${i + 1}</span><span>${esc(row.action)}</span><code>${esc(row.event)}</code>
          <code>${difference ? icon('alert', 12) : ''}${actual ? esc(actual[i]) : run ? '未知' : '—'}</code>
        </button>`
      }).join('')}
    </div>
  </section>`
}

function tree(view) {
  const { icon, selected, esc, step } = view
  const [, , name, type, selector] = controls[selected.control]
  return `<section class="pgd-tree">
    <div class="pgd-branch">${icon('branch', 15)}<b>负一屏</b><small>合成控件树</small></div>
    ${Object.entries(plans).map(([id, plan]) => `
      <div class="pgd-group"><div>${plan.title}<small>${id}</small></div>
      ${Object.entries(controls).filter(([, control]) => control[0] === id).map(([key, control]) => `
        <button type="button" data-dev-node="${key}" aria-pressed="${key === selected.control}">
          <span>${control[2]}</span><code>${control[4]}</code>
        </button>`).join('')}</div>`).join('')}
    <div class="pgd-detail">
      <div class="pgd-between"><b>${name}</b><code>${type} · ${selector}</code></div>
      <button type="button" class="pg-btn quiet" data-dev-action="locate">查看第 ${step} 步的预期事件 ${esc(selected.event)}${icon('right', 13)}</button>
    </div>
  </section>`
}

function history(view) {
  const { runs, run, icon, esc } = view
  if (!runs.length) return `<div class="pgd-empty">
    ${icon('clock', 26)}<b>还没有本地回放记录</b>
    <p>回放样例后，可在这里重新查看当时的设备、预期和实报。</p>
    <button type="button" class="pg-btn" data-dev-action="locate">查看打点预期</button>
  </div>`
  return `<section class="pgd-history"><p>仅保留最近 ${historyLimit} 次合成回放。选中记录可查看当次比对。</p>
    <div class="pgd-runs">${runs.map(row => {
      const date = new Date(row.at)
      return `<button type="button" data-dev-run="${esc(row.id)}" aria-pressed="${run?.id === row.id}">
        <div class="pgd-between"><b>${esc(row.issueId)}　${devices[row.device].title} · ${modes[row.mode]}</b>
          ${verdictLabel(verdict(row).code, icon)}</div>
        <div class="pgd-between"><code>${esc(row.id)}</code><time datetime="${esc(row.at)}">${esc(date.toLocaleString('zh-CN', { hour12: false }))}</time></div>
      </button>`
    }).join('')}</div>
  </section>`
}

function validHistory(data) {
  if (!data) return true
  return Number.isSafeInteger(data.serial) && data.serial >= 0 && Array.isArray(data.runs) &&
    data.runs.length <= historyLimit && data.runs.every(row =>
      row?.synthetic === true && typeof row.id === 'string' && /^SIM-\d+$/.test(row.id) &&
      Number.isFinite(Date.parse(row.at)) && Object.hasOwn(devices, row.device) &&
      Object.hasOwn(plans, row.issueId) && Object.hasOwn(modes, row.mode) &&
      Array.isArray(row.steps) && row.steps.length && row.steps.every(step =>
        typeof step?.action === 'string' && typeof step.event === 'string' &&
        Object.hasOwn(controls, step.control) && controls[step.control][0] === row.issueId) &&
      (row.mode === 'window' ? row.capture === null :
        row.capture?.ordered === true && row.capture.complete === true && Array.isArray(row.capture.events) &&
        row.capture.events.length === row.steps.length && row.capture.events.every(event => typeof event === 'string' && event)))
}

function inspect(ctx, ui) {
  const { items, devices: saved } = ctx.state
  const device = Object.hasOwn(devices, ui.device) ? ui.device : 'tablet'
  const issueId = Object.hasOwn(plans, ui.issueId) ? ui.issueId : 'PG-253'
  const mode = Object.hasOwn(modes, ui.mode) ? ui.mode : plans[issueId].mode
  const panel = Object.hasOwn(tabs, ui.panel) ? ui.panel : 'replay'
  const runs = saved?.runs ?? []
  const run = runs.find(row => row.id === ui.runId && row.device === device && row.issueId === issueId && row.mode === mode)
  const steps = run?.steps ?? predictDeviceSteps(issueId)
  const step = Number.isInteger(ui.step) && steps[ui.step - 1] ? ui.step : plans[issueId].step
  return { device, issueId, mode, panel, run, runs, steps, step, selected: steps[step - 1], items, esc: ctx.esc, icon: ctx.icon }
}

/**
 * Mount the local device inspector inside the shortcut portal.
 * @param {HTMLElement} host Container supplied by the portal.
 * @param {object} ctx PaymentGo view state and navigation callbacks.
 */
export function renderDevices(host, ctx) {
  const ui = ctx.ui.devices ??= {}
  if (!validHistory(ctx.state.devices)) {
    host.innerHTML = '<p class="pgd-warning" role="alert">本地合成记录格式异常，已暂停回放并保留原始记录。请重新载入工作台。</p>'
    return
  }
  const view = inspect(ctx, ui)
  const { issueId, mode, device, panel, runs, steps, icon } = view
  host.innerHTML = `<div class="pgd-root" role="region" aria-label="鸿蒙设备与自动化">
    ${toolbar(view)}
    <div class="pgd-split">
      ${screen(view)}
      <section class="pgd-inspector" aria-label="合成设备调试">
        <nav class="pgd-tabs" aria-label="设备调试视图">${Object.entries(tabs).map(([key, label]) =>
          `<button type="button" data-dev-tab="${key}" aria-pressed="${panel === key}">${label}${key === 'history' && runs.length ? ' (' + runs.length + ')' : ''}</button>`
        ).join('')}</nav>
        ${panel === 'tree' ? tree(view) : panel === 'history' ? history(view) : replay(view)}
      </section>
    </div>
    <div class="pgd-footer">${icon('shield', 15)}<span>离线演练。HDC、Hypium 和投屏均未接入。回放只比对合成事件，不操作真机或写入验收结果。</span></div>
  </div>`
  const root = host.firstElementChild
  const active = () => root === host.firstElementChild && ctx.ui.devices === ui
  function show(next, focus) {
    Object.assign(ui, next)
    renderDevices(host, ctx)
    host.querySelector(focus)?.focus({ preventScroll: true })
  }
  function switchIssue(id, focus, extras = {}) {
    if (!Object.hasOwn(plans, id)) return
    const selection = issueId === id ? {} : { issueId: id, mode: plans[id].mode, step: plans[id].step, runId: null }
    show({ ...selection, ...extras }, focus)
  }
  function restore(run) {
    const step = verdict(run).first ?? plans[run.issueId].step
    show({ device: run.device, issueId: run.issueId, mode: run.mode, runId: run.id, step, panel: 'replay' },
      `[data-dev-step="${step}"]`)
  }
  root.onchange = event => {
    if (!active()) return
    const { target } = event
    if (target.hasAttribute('data-dev-issue')) {
      return switchIssue(target.value, '[data-dev-issue]', { panel: 'replay' })
    }
    if (target.hasAttribute('data-dev-mode') && Object.hasOwn(modes, target.value)) {
      show({ mode: target.value, runId: null }, '[data-dev-mode]')
    }
  }
  root.onclick = event => {
    const button = event.target.closest('button')
    if (!active() || !button || !root.contains(button)) return
    const { devDevice, devTab, devStep, devHit, devNode, devRun, devAction } = button.dataset
    if (Object.hasOwn(devices, devDevice)) {
      if (devDevice === device) return
      return show({ device: devDevice, runId: null, panel: panel === 'history' ? 'replay' : panel }, `[data-dev-device="${devDevice}"]`)
    }
    if (Object.hasOwn(tabs, devTab)) return show({ panel: devTab }, `[data-dev-tab="${devTab}"]`)
    if (devStep && steps[Number(devStep) - 1]) return show({ step: Number(devStep) }, `[data-dev-step="${Number(devStep)}"]`)
    const node = devHit || devNode
    if (Object.hasOwn(controls, node)) {
      const [id, step] = controls[node]
      return switchIssue(id, `[data-dev-${devHit ? 'hit' : 'node'}="${node}"]`, { step, panel: 'tree' })
    }
    if (devRun) {
      const row = runs.find(entry => entry.id === devRun)
      if (row) restore(row)
      return
    }
    switch (devAction) {
      case 'locate': return show({ panel: 'replay' }, `[data-dev-step="${view.step}"]`)
      case 'evidence': return ctx.issue(issueId, 'evidence', mode)
      case 'hilog': return ctx.go('hilog')
      case 'replay': {
        const updated = recordDeviceReplay(ctx.state.devices, view, new Date().toISOString())
        ctx.state.devices = updated
        ctx.save()
        return restore(updated.runs[0])
      }
    }
  }
}
