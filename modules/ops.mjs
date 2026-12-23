import { listCases } from './cases.mjs'
import { renderTeam } from './team.mjs'

const tabs = { sessions: '会话轨迹', team: '智能体编队', bots: 'Bot 平台', models: '模型用量' }
const locations = { local: '本机', server: '服务器' }
const notices = {
  self: '只向我汇报，保留在本机',
  ask: '结果留本机，需要协助时私聊负责人',
  both: '结果和协助请求都私聊负责人',
}
const statuses = { active: '已启用', paused: '已暂停', stopped: '已停用' }
const outcomes = { ok: '已完成', tested: '试跑通过', blocked: '未执行', pending: '待人工确认', replied: '已模拟回复' }
const panes = { runs: '运行记录', chat: '与 Bot 对话', versions: '版本记录' }
const skills = ['核对验收条件', '汇总需求进度', '整理回归结果', '检查埋点顺序']
const triggers = ['手动触发', '每个工作日 09:30', '需求阶段变更时', '回归结束后']
const models = [
  { id: 'quick', title: '快速问答', count: 184, success: 182, latency: 380, tokens: 95840 },
  { id: 'reason', title: '复杂推理', count: 62, success: 61, latency: 1430, tokens: 82110 },
  { id: 'code', title: '代码分析', count: 34, success: 34, latency: 920, tokens: 42600 },
]
const fields = ['name', 'location', 'skill', 'trigger', 'notice', 'caseId']
const questions = [
  '给这个 Bot 起个名字吧。', '让它在哪里运行？', '它要完成什么任务？',
  '什么时候触发？', '结果和协助请求怎么处理？', '它应当参考哪个 Case？',
]

function initialState() {
  const templates = [
    ['local-check', '验收检查', 'local', 0, 2, 'self', '251', 'active'],
    ['local-logs', '埋点复核', 'local', 3, 0, 'ask', '253', 'paused'],
    ['server-review', '回归跟进', 'server', 2, 3, 'ask', '252', 'active'],
    ['server-digest', '进度简报', 'server', 1, 1, 'both', '251', 'active'],
  ]
  return {
    preferred: 'quick',
    bots: templates.map(([id, name, location, task, timer, notice, key, status]) => ({
      id, name, location, skill: skills[task], trigger: triggers[timer],
      notice, caseId: 'CASE-' + key, status, version: 1,
      runs: [], versions: [], messages: [],
    })),
  }
}

function definition(bot) {
  return Object.fromEntries([...fields, 'version'].map(key => [key, bot[key]]))
}

function formatTime() {
  const time = new Date()
  const pad = n => String(n).padStart(2, '0')
  return `${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`
}

function findCase(cases, bot) {
  return cases.find(item => item.id === bot.caseId)
}

function problem(bot, cases, offline) {
  if (offline && bot.location === 'local') return 'PC 正在模拟离线。恢复在线后再试，或选择服务器 Bot。'
  if (!findCase(cases, bot)) return '关联的 Case 已不可用，请重新关联。'
  if (fields.some(key => !bot[key]?.trim()) || !Object.hasOwn(locations, bot.location) || !Object.hasOwn(notices, bot.notice)) {
    return '请补全名称、运行位置、技能、触发条件和通知规则。'
  }
  return ''
}

// The exercise only creates a local record. No scheduler or delivery client is involved.
function simulate(bot, mode, cases, ctx) {
  const { ops } = ctx.state
  const offline = ctx.ui.ops.offline
  const entry = findCase(cases, bot)
  const issue = ctx.state.items.find(item => item.id === entry?.issueId)
  const failure = problem(bot, cases, offline)
  const ask = mode === 'ask'
  const test = mode === 'test'
  const outcome = failure ? 'blocked' : test ? 'tested' : ask ? 'pending' : 'ok'
  const owner = issue?.owner?.trim()
  const privatePreview = !failure && !test && owner && !['我', '本人', '自己'].includes(owner) &&
    (bot.notice === 'both' || (bot.notice === 'ask' && ask))
  const content = failure || (test
    ? `已检查技能「${bot.skill}」、触发条件和通知规则，已找到 ${bot.caseId}。`
    : ask
      ? `${entry.title} 需要确认范围。是否把「${issue?.criteria?.[0] || '首条验收条件'}」纳入本次检查？`
      : `「${bot.skill}」已完成演练。参考「${entry.title}」的做法，${entry.method || issue?.next || '复核验收条件。'}`)
  return {
    outcome, content, time: formatTime(), location: bot.location, version: bot.version,
    pcOffline: !!offline, caseId: bot.caseId, caseVersion: entry?.version,
    model: models.find(model => model.id === ops.preferred)?.title,
    route: privatePreview ? '模拟私聊预览' : '本机记录',
    recipient: privatePreview ? owner : '我',
  }
}

function reply(bot, query, cases, offline) {
  if (/谁|通知|私聊|汇报/u.test(query)) return notices[bot.notice] + '。这里只生成预览，没有发出消息。'
  if (/触发|定时|频率|时间/u.test(query)) return `触发规则为「${bot.trigger}」。本次演练只响应手动操作。`
  if (/技能|能做|任务|负责/u.test(query)) return `我负责${bot.skill}。可以试跑，或演练向真人请示。`
  if (/case|案例|参考/iu.test(query)) return findCase(cases, bot)?.title || '请重新关联 Case。'
  if (/状态|位置|在线|离线/u.test(query)) return `${locations[bot.location]} · ${statuses[bot.status]}。${problem(bot, cases, offline) || '可以试运行。'}`
  if (/结果|运行|最近|进度/u.test(query)) return bot.runs[0]?.content || '尚无记录，点击「试运行」检查配置。'
  return '我能在本机回答关于运行状态、最近结果、技能、触发条件、通知规则和 Case 的问题。'
}

function button(action, label, { icon, type = '', value = '', disabled = false } = {}, ctx) {
  return `<button type="button" class="pg-btn ${type}" data-ops-action="${action}" data-ops-value="${ctx.esc(value)}" ${disabled ? 'disabled' : ''}>${icon ? ctx.icon(icon, 15) : ''}${ctx.esc(label)}</button>`
}

function status(text, tone = '') {
  return `<span class="ops-status ${tone}">${text}</span>`
}

function roster(ops, selected, ui, ctx) {
  return Object.entries(locations).map(([location, label]) => {
    const bots = ops.bots.filter(bot => bot.location === location)
    const local = location === 'local'
    return `<section class="ops-group">
      <h3>${ctx.icon(local ? 'monitor' : 'server')}${label} <span>${bots.length}</span>
        ${local && ui.offline ? status('离线', 'ops-warn') : status('在线', 'ops-good')}</h3>
      ${bots.map(bot => `<button type="button" class="ops-bot" data-ops-bot="${ctx.esc(bot.id)}" aria-pressed="${bot.id === selected.id}">
        <span class="ops-stamp">${ctx.icon('bot', 18)}</span>
        <span class="ops-bot-info"><strong>${ctx.esc(bot.name)}</strong><small>${ctx.esc(bot.trigger)}</small></span>
        <span class="ops-dot ops-${bot.status === 'active' ? 'active' : 'idle'}" title="${statuses[bot.status]}" aria-label="${statuses[bot.status]}"></span>
      </button>`).join('')}
    </section>`
  }).join('')
}

function records(bot, ctx, ui) {
  const { esc, icon } = ctx
  if (!bot.runs.length) return `<div class="ops-empty">${icon('clock', 21)}<strong>暂无运行记录</strong>试运行后，可以在这里查看结果与通知去向。</div>`
  return `<ol class="ops-runs">${bot.runs.map((run, index) => {
    const pending = run.outcome === 'pending'
    const number = bot.runs.length - index
    const tone = pending || run.outcome === 'blocked' ? 'ops-warn' : 'ops-good'
    return `<li data-ops-outcome="${esc(run.outcome)}"><details ${index === 0 ? 'open' : ''}>
      <summary>${status(outcomes[run.outcome], tone)}<time>${esc(run.time)}</time><span>v${esc(String(run.version))} · ${locations[run.location]}</span>
        <span class="ops-run-route">${esc(run.route)}</span>${icon('down', 14)}</summary>
      <div class="ops-record">
        <div class="ops-run-meta">${esc(run.caseId)}${run.caseVersion ? ' v' + esc(String(run.caseVersion)) : ''} · PC ${run.pcOffline ? '离线' : '在线'} · 演练模型「${esc(run.model)}」</div>
        <div class="ops-preview">
          <div>${icon(run.recipient === '我' ? 'monitor' : 'chat', 14)}${esc(run.route)} · ${esc(run.recipient)} · 未发送</div>
          <p>${esc(run.content)}</p>
          ${run.response ? `<p>模拟回复 · ${esc(run.response)}</p>` : ''}
          ${pending ? `<form data-ops-form="reply" data-ops-number="${number}" class="ops-compose">
            <input class="pg-input" name="answer" required maxlength="160" autocomplete="off" aria-label="模拟真人回复" placeholder="填写模拟真人回复，仅保存在本机" value="${esc(ui.answers?.[bot.id + ':' + number] || '')}">
            <button class="pg-btn" type="submit">模拟回复</button></form>` : ''}
        </div>
      </div>
    </details></li>`
  }).join('')}</ol>`
}

function conversation(bot, ctx, ui) {
  const { esc, icon } = ctx
  return `<div class="ops-chat">
    <p class="ops-note">${icon('shield', 15)}本机规则问答，只保留最近 20 轮。不调用模型或发送私聊。</p>
    <div class="ops-turns" aria-live="polite">
      ${bot.messages.map(({ ask, answer }) => `<div class="ops-say ops-mine">${esc(ask)}</div><div class="ops-say">${esc(answer)}</div>`).join('')}
    </div>
    <div class="ops-actions">${['最近的结果', '怎么触发', '谁会收到通知', '查看状态'].map(label =>
      button('ask', label, { value: label }, ctx)).join('')}</div>
    <form class="ops-compose" data-ops-form="chat">
      <input class="pg-input" name="question" required maxlength="200" autocomplete="off" placeholder="询问技能、触发条件或运行结果" aria-label="向 Bot 提问" value="${esc(ui.questions?.[bot.id] || '')}">
      <button class="pg-btn primary" type="submit">${icon('chat', 15)}提问</button>
    </form>
  </div>`
}

function history(bot, ctx) {
  return `<ol class="ops-history">${[bot, ...bot.versions].map((item, i) => `<li>
    <span class="ops-version">v${ctx.esc(String(item.version))}</span>
    <div><strong>${ctx.esc(item.name)}</strong> · ${locations[item.location]} · ${ctx.esc(item.caseId)}
      <p>${ctx.esc(item.skill)} · ${ctx.esc(item.trigger)}</p>
      <small>${notices[item.notice]}</small></div>
    ${i === 0 ? status('当前', 'ops-good') : button('revise', '基于此版改造', { value: String(i) }, ctx)}
  </li>`).join('')}</ol>`
}

function detail(bot, cases, ui, ctx) {
  const { esc, icon } = ctx
  const pane = ui.pane || 'runs'
  const active = bot.status === 'active'
  const stopped = bot.status === 'stopped'
  const entry = findCase(cases, bot)
  const warning = problem(bot, cases, ui.offline)
  const action = (key, text, options) => button(key, text, options, ctx)
  return `<section class="ops-detail" data-ops-detail="${esc(bot.id)}">
    <div class="ops-summary">
      <div class="ops-bot-head">
        <h3>${esc(bot.name)} <span class="ops-version">v${esc(String(bot.version))}</span></h3>
        ${status(statuses[bot.status], active ? 'ops-good' : '')}
        ${action('revise', '改造版本', { icon: 'branch', type: 'quiet' })}
      </div>
      <dl class="ops-config">
        <dt>技能</dt><dd>${esc(bot.skill)}</dd>
        <dt>触发</dt><dd>${esc(bot.trigger)}</dd>
        <dt>通知</dt><dd>${notices[bot.notice]}</dd>
        <dt>关联 Case</dt><dd>${entry ? `<button type="button" data-ops-action="case" class="ops-text">${esc(entry.id)} · ${esc(entry.title)} ${icon('right', 13)}</button>` : '已失效'}</dd>
      </dl>
      ${warning ? `<p class="ops-note ops-warn">${icon('alert', 15)}${esc(warning)}</p>` : ''}
      <div class="ops-actions">
        ${action('test', '试运行', { icon: 'play', type: active ? '' : 'primary' })}
        ${active ? action('run', '立即执行', { type: 'primary' }) + action('request', '演练请示', { icon: 'chat' }) : ''}
        ${active ? action('pause', '暂停', { icon: 'pause', type: 'quiet' }) :
          action('resume', stopped ? '重新启用' : '恢复', { disabled: !!warning || (stopped && !bot.retested) })}
        ${stopped ? '' : action('stop', '停用', { type: 'quiet' })}
      </div>
      ${stopped && !bot.retested ? '<p class="ops-note">已停用，重新试跑通过后才能启用。</p>' : ''}
    </div>
    <div class="ops-panes">${Object.entries(panes).map(([key, title]) =>
      `<button type="button" data-ops-pane="${key}" aria-pressed="${pane === key}">${title}${key === 'runs' ? ' <span>' + bot.runs.length + '</span>' : ''}</button>`).join('')}
    </div>
    ${pane === 'chat' ? conversation(bot, ctx, ui) : pane === 'versions' ? history(bot, ctx) : records(bot, ctx, ui)}
  </section>`
}

function options(field, cases) {
  switch (field) {
    case 'location': return Object.entries(locations)
    case 'notice': return Object.entries(notices)
    case 'caseId': return cases.map(item => [item.id, item.id + ' · ' + item.title])
    case 'name': return [['发布检查', '发布检查'], ['异常跟进', '异常跟进']]
    case 'skill': return skills.map(text => [text, text])
    case 'trigger': return triggers.map(text => [text, text])
    default: return []
  }
}

function wizard(draft, cases, ctx) {
  const { esc, icon } = ctx
  const { bot, step, result } = draft
  const field = fields[step]
  const passed = result?.outcome === 'tested'
  const changing = Boolean(bot.id)
  const choices = options(field, cases)
  const editable = ['name', 'skill', 'trigger'].includes(field)
  const action = (key, label, opts) => button(key, label, opts, ctx)
  return `<section class="ops-builder pg-card">
    <div class="ops-builder-head">
      <h3>${icon('bot', 18)}${changing ? '改造 Bot' : '新建 Bot'} <span class="ops-version">v${esc(String(bot.version))}</span></h3>
      <small>${field ? `第 ${step + 1} 步，共 ${fields.length} 步` : '配置确认'}</small>
      ${action('cancel', '取消', { type: 'quiet' })}
    </div>
    <div class="ops-dialog">
      <div class="ops-say">${changing ? '点选要调整的回答，原版本会保留到新版本启用。' : '我会帮你设置运行位置、技能、触发条件、通知规则和参考 Case。'}</div>
      ${fields.map((key, index) => {
        if (!bot[key] || key === field) return ''
        const text = options(key, cases).find(([value]) => bot[key] === value)?.[1] || bot[key]
        return `<div class="ops-answer"><span>${questions[index]}</span>
          <button type="button" data-ops-action="edit" data-ops-value="${index}" title="修改回答">${esc(text)} ${icon('settings', 13)}</button></div>`
      }).join('')}
      ${field ? `<div class="ops-say">${questions[step]}</div>
        <div class="ops-actions">${choices.map(([value, title]) =>
          action('choose', title, { type: 'ops-choice', value })).join('')}</div>
        ${editable ? `<form class="ops-compose" data-ops-form="builder">
          <input class="pg-input" autocomplete="off" required maxlength="${field === 'name' ? '36' : '120'}" aria-label="${questions[step]}"
            name="value" value="${esc(draft.input ?? bot[field] ?? '')}" placeholder="${field === 'name' ? '输入名称' : '也可以自定义一句话规则'}">
          <button type="submit" class="pg-btn primary">下一步 ${icon('arrow', 14)}</button></form>` : ''}
        ${field === 'caseId' && !choices.length ? '<p class="ops-note">暂无可用 Case。请先在 Case 库创建案例。</p>' : ''}
        ${field === 'location' ? '<p class="ops-note">在离线演练中，PC 断开后只有服务器 Bot 可以执行。</p>' : ''}
      ` : `<div class="ops-say" aria-live="polite">${result ? status(outcomes[result.outcome], passed ? 'ops-good' : 'ops-warn') + ' ' + esc(result.content) : '配置齐了。试运行会检查配置和 Case 关联，确认后才能启用。'}</div>
        <div class="ops-actions">
          ${action('trial', '试运行', { type: passed ? '' : 'primary', icon: 'play' })}
          ${action('enable', changing ? '启用新版本' : '启用 Bot', { type: 'primary', disabled: !passed, icon: 'check' })}
        </div>`}
    </div>
  </section>`
}

function botsPage(ctx, cases, selected) {
  const ui = ctx.ui.ops
  return `<div class="ops-tools">
    <div class="ops-mode">${ctx.icon('shield', 16)}<strong>离线演练</strong><span>只写本机记录，不自动调度或发送消息。</span></div>
    ${button('offline', ui.offline ? '恢复 PC 在线' : '模拟 PC 离线', { icon: 'monitor' }, ctx)}
    ${ui.draft ? '' : button('create', '新建 Bot', { icon: 'plus', type: 'primary' }, ctx)}
  </div>
  ${ui.offline ? `<p class="ops-disconnected">${ctx.icon('alert', 16)}已模拟 PC 离线，本机暂停执行。服务器 Bot 仍可执行演练。</p>` : ''}
  ${ui.draft ? wizard(ui.draft, cases, ctx) : `<div class="ops-work pg-card">
    <aside class="ops-roster">${roster(ctx.state.ops, selected, ui, ctx)}</aside>
    ${detail(selected, cases, ui, ctx)}
  </div>`}`
}

function modelPage(ctx) {
  const { esc, icon } = ctx
  const live = ctx.live()
  const preferred = ctx.state.ops.preferred
  const number = n => n.toLocaleString('zh-CN')
  const total = models.reduce((sum, model) => sum + model.count, 0)
  const liveModel = live.model || '未采集'
  return `<section class="ops-models pg-card">
    <header class="ops-model-head">
      <h3>${icon('monitor', 17)}本地 DSH</h3>
      ${live.connected ? status('已连接', 'ops-good') : status('未连接')}
    </header>
    <div class="ops-table-wrap"><table class="ops-table">
      <thead><tr><th scope="col">合成模型</th><th scope="col">请求量</th><th scope="col">成功率</th><th scope="col">延迟</th><th scope="col">Token 用量</th></tr></thead>
      <tbody><tr><th scope="row">${esc(liveModel)}</th>${'<td>未采集</td>'.repeat(4)}</tr></tbody>
    </table></div>
    <p class="ops-note">${icon('log', 15)}${live.connected ? '连接状态来自当前 DSH。' : '连接断开，当前模型可用性未知。'}请求与用量指标尚未接入。</p>
  </section>
  <section class="ops-models pg-card">
    <header class="ops-model-head">
      <h3>${icon('chart', 17)}可用模型演练</h3>${status('示例统计', 'ops-warn')}
    </header>
    <div class="ops-table-wrap"><table class="ops-table">
      <thead><tr><th scope="col">示例模型</th><th scope="col">请求量</th><th scope="col">成功率</th><th scope="col">平均延迟</th><th scope="col">Token 用量</th><th scope="col">演练默认模型</th></tr></thead>
      <tbody>${models.map(model => `<tr data-ops-model="${model.id}">
        <th scope="row">${model.title}</th>
        <td><div class="ops-count"><meter min="0" max="${total}" value="${model.count}" aria-label="请求量占比"></meter>${number(model.count)}</div></td>
        <td>${(model.success / model.count * 100).toFixed(1)}%</td>
        <td>${number(model.latency)} ms</td>
        <td>${number(model.tokens)}</td>
        <td>${preferred === model.id ? status('演练默认', 'ops-good') : button('model', '设为演练默认', { value: model.id, type: 'quiet' }, ctx)}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <p class="ops-note">${icon('shield', 15)}固定样例，仅更改后续 Bot 演练记录中的模型标注。DSH 配置、实际调用和计费均不受影响。</p>
  </section>`
}

/** Mount the selected operations tab. All bot activity and model choices stay local. */
export function renderOps(host, ctx) {
  if (!ctx.state.ops?.bots) ctx.state.ops = initialState()
  const ops = ctx.state.ops
  const ui = ctx.ui.ops ??= {}
  const tab = Object.hasOwn(tabs, ui.tab) ? ui.tab : 'sessions'
  const bot = ops.bots.find(item => item.id === ui.botId) || ops.bots[0]
  const cases = tab === 'bots' ? listCases(ctx.state) : []
  const { icon } = ctx
  host.innerHTML = `<div class="ops-root">
    <div class="ops-nav">
      ${Object.entries(tabs).map(([key, title]) => `<button type="button" data-ops-tab="${key}" aria-pressed="${key === tab}">${title}</button>`).join('')}
      <button type="button" data-ops-action="dsh" class="pg-btn quiet">${icon('chat', 15)}打开本地 DSH</button>
    </div>
    ${tab === 'sessions' ? '<div class="ops-live"></div>' : tab === 'team' ? '<div class="ops-team"></div>' : tab === 'bots' ? botsPage(ctx, cases, bot) : modelPage(ctx)}
  </div>`
  const root = host.querySelector('.ops-root')
  if (tab === 'sessions') ctx.renderLive(root.querySelector('.ops-live'))
  if (tab === 'team') renderTeam(root.querySelector('.ops-team'), ctx)
  const turns = root.querySelector('.ops-turns')
  if (turns) turns.scrollTop = turns.scrollHeight

  function refresh(message, save = false) {
    if (save) ctx.save()
    ctx.render()
    if (message) ctx.toast(message)
  }
  function updateDraft(value) {
    const draft = ui.draft
    const key = fields[draft.step]
    if (!value.trim()) return ctx.toast('请先填写回答')
    draft.bot[key] = value.trim()
    draft.result = null
    draft.input = undefined
    const next = fields.findIndex(field => !draft.bot[field])
    draft.step = next < 0 ? fields.length : next
    refresh()
  }
  function ask(question) {
    if (!question.trim()) return ctx.toast('请输入问题')
    bot.messages.push({ ask: question.trim(), answer: reply(bot, question, cases, ui.offline) })
    bot.messages = bot.messages.slice(-20)
    if (ui.questions) delete ui.questions[bot.id]
    refresh('', true)
    host.querySelector('[data-ops-form="chat"] input')?.focus({ preventScroll: true })
  }
  function enable() {
    const draft = ui.draft
    if (draft.result?.outcome !== 'tested') return ctx.toast('请先试运行')
    const warning = problem(draft.bot, cases, ui.offline)
    if (warning) return ctx.toast(warning)
    const old = ops.bots.find(item => item.id === draft.bot.id)
    const current = {
      ...draft.bot, status: 'active', id: old?.id || 'bot-' + (ops.bots.length + 1),
      runs: [draft.result, ...(old?.runs || [])], messages: old?.messages || [],
      versions: old ? [definition(old), ...old.versions] : [],
    }
    if (old) ops.bots[ops.bots.indexOf(old)] = current
    else ops.bots.push(current)
    Object.assign(ui, { botId: current.id, pane: 'runs', draft: null })
    refresh('已启用演练版本 v' + current.version, true)
  }

  root.onclick = event => {
    const target = event.target.closest('button')
    if (!target || target.disabled || target.closest('.ops-live,.ops-team')) return
    const { opsAction: action, opsTab, opsBot, opsPane, opsValue: value } = target.dataset
    if (opsTab) {
      ui.tab = opsTab
      return refresh()
    }
    if (opsBot) {
      Object.assign(ui, { botId: opsBot, pane: 'runs' })
      return refresh()
    }
    if (opsPane) {
      ui.pane = opsPane
      return refresh()
    }
    switch (action) {
      case 'dsh': return ctx.openDsh()
      case 'model':
        if (!models.some(model => model.id === value)) return
        ops.preferred = value
        return refresh('已更改演练默认模型，DSH 配置保持不变', true)
      case 'case': return ctx.go('cases', { tab: 'library', id: bot.caseId })
      case 'offline':
        ui.offline = !ui.offline
        if (ui.draft?.bot.location === 'local') ui.draft.result = null
        return refresh()
      case 'create':
        ui.draft = { bot: { version: 1 }, step: 0 }
        return refresh()
      case 'revise': {
        const base = [bot, ...bot.versions][Number(value || 0)]
        ui.draft = { bot: { ...definition(base), id: bot.id, version: bot.version + 1 }, step: fields.length }
        return refresh()
      }
      case 'cancel':
        ui.draft = null
        return refresh()
      case 'edit':
        Object.assign(ui.draft, { step: Number(value), input: undefined, result: null })
        return refresh()
      case 'choose': return updateDraft(value)
      case 'trial':
        ui.draft.result = simulate(ui.draft.bot, 'test', cases, ctx)
        return refresh()
      case 'enable': return enable()
      case 'test':
      case 'run':
      case 'request': {
        if (action !== 'test' && bot.status !== 'active') return
        const result = simulate(bot, action === 'request' ? 'ask' : action, cases, ctx)
        bot.runs.unshift(result)
        if (bot.status === 'stopped') bot.retested = result.outcome === 'tested'
        ui.pane = 'runs'
        return refresh(outcomes[result.outcome] + ' · 仅本机演练', true)
      }
      case 'pause':
        bot.status = 'paused'
        return refresh('已暂停演练', true)
      case 'stop':
        bot.status = 'stopped'
        bot.retested = false
        return refresh('已停用演练，历史记录保留', true)
      case 'resume':
        if ((bot.status === 'stopped' && !bot.retested) || problem(bot, cases, ui.offline)) return
        bot.status = 'active'
        return refresh('已恢复演练', true)
      case 'ask': return ask(value)
    }
  }
  root.oninput = event => {
    const form = event.target.form
    const value = event.target.value
    if (form?.dataset.opsForm === 'builder') ui.draft.input = value
    if (form?.dataset.opsForm === 'chat') (ui.questions ??= {})[bot.id] = value
    if (form?.dataset.opsForm === 'reply') (ui.answers ??= {})[bot.id + ':' + form.dataset.opsNumber] = value
  }
  root.onsubmit = event => {
    const { opsForm, opsNumber } = event.target.dataset
    if (!opsForm) return
    event.preventDefault()
    const text = event.target.querySelector('input').value.trim()
    if (!text) return ctx.toast('请先填写内容')
    if (opsForm === 'builder') return updateDraft(text)
    if (opsForm === 'chat') return ask(text)
    if (opsForm === 'reply') {
      const run = bot.runs[bot.runs.length - Number(opsNumber)]
      if (run?.outcome !== 'pending') return
      run.outcome = 'replied'
      run.response = text
      if (ui.answers) delete ui.answers[bot.id + ':' + opsNumber]
      refresh('回复已留在本机，没有发送消息', true)
    }
  }
}
