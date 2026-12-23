/** Local role assignments and manually recorded evidence for one requirement at a time. */
import { owners } from '../ui/data.mjs'

const people = [...owners, '陈屿', '沈青', '周岚', '陆遥']
const roles = [
  ['product', '产品', '明确需求', '整理用户场景、边界和可验收的预期。'],
  ['se', 'SE', '拆解方案', '核对方案和接口，拆分端侧与云侧的交付项。'],
  ['device', '端侧', '核对交互', '核对页面、交互和上报顺序，列出差异。'],
  ['cloud', '云侧', '核对回执', '核对接口回执、重试和幂等约束，列出差异。'],
  ['qa', '测试', '复核证据', '对照验收口径复核端云证据，标明缺口和待确认项。'],
]
const labels = { ready: '待补证', waiting: '等前置', unbound: '待绑定', stale: '待复核', recorded: '已补证', blocked: '有阻塞' }
const eventLabels = {
  'user/message': '用户消息', 'assistant/message': '助手回复', 'tool/result': '工具回执',
  'turn/start': '回合开始', 'turn/end': '回合结束', 'agent/error': '运行异常',
  'approval/asked': '等待审批', 'approval/decided': '审批决定', 'tool/call': '工具请求',
  'agent/inbox/spliced': '输入已接收', 'context/input': '上下文注入',
}
const clean = value => String(value ?? '').trim()
const person = value => {
  const name = clean(value).split(' · ')[0]
  return people.includes(name) ? name : ''
}
const assignments = (state, item) => (state.studio?.cards || []).filter(card =>
  card.issueId === item.id && card.kind === 'delegate' && card.status === 'accepted')
const info = (state, item) => state.team?.[item.id] || {}
const indexOf = (state, item) => {
  const suffix = /^PG-(\d+)$/i.exec(item.id)?.[1]
  return info(state, item).aliases ?? (suffix ? ['AR-' + suffix, 'SR-' + suffix] : [])
}
const normalize = raw => clean(raw).toUpperCase().replace(/^(PG|AR|SR)[-_]?(\d+)$/, '$1-$2')
const references = raw => clean(raw).toUpperCase().match(/\b(?:PG|AR|SR)(?:[-_][A-Z\d]+(?:[-_][A-Z\d]+)*|\d+)\b/g) || []

/** Resolve unambiguous PG numbers or local AR/SR aliases in a request. */
export function resolveTeamAlias(state, text) {
  const refs = references(text).map(normalize)
  if (!refs.length) return ''
  const matches = new Set()
  for (const ref of refs) {
    const hits = state.items.filter(item => [item.id, ...indexOf(state, item)].includes(ref))
    if (hits.length !== 1) return ''
    matches.add(hits[0].id)
  }
  return matches.size === 1 ? [...matches][0] : ''
}

function validateAliases(state, item, ar, sr) {
  const keys = []
  for (const [prefix, input] of [['AR', ar], ['SR', sr]]) {
    for (const part of clean(input).split(/[\s,，、;；]+/u).filter(Boolean)) {
      const key = normalize(part)
      if (!/^(AR|SR)-[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/.test(key) || !key.startsWith(prefix + '-')) {
        return { error: '请使用 ' + prefix + '-编号，多个别名用空格分开。' }
      }
      const other = state.items.find(row => row.id !== item.id && indexOf(state, row).includes(key))
      if (other) return { error: key + ' 已属于 ' + other.id + '，请换一个别名。' }
      if (!keys.includes(key)) keys.push(key)
    }
  }
  return { keys }
}

function bindings(state, item) {
  const handoff = assignments(state, item).at(-1)
  const defaults = [person(handoff?.from) || person(item.owner), person(handoff?.to) || owners[1], owners[2], owners[3], owners[4]]
  const team = info(state, item)
  return roles.map(([key, role, title, description], i) => ({
    key, role, title, member: person(team.members?.[key] ?? defaults[i]),
    task: clean(team.tasks?.[key]) || description,
  }))
}

/** Recompute the dependency graph from the latest local evidence, never from a session event. */
export function teamPlan(state, item) {
  const team = info(state, item)
  const serial = team.mode === 'serial'
  const needs = { product: [], se: ['product'], device: ['se'], cloud: [serial ? 'device' : 'se'], qa: ['device', 'cloud'] }
  const plan = []
  for (const node of bindings(state, item)) {
    const before = plan.filter(previous => needs[node.key].includes(previous.key))
    const waiting = before.filter(previous => previous.status !== 'recorded')
    const history = (team.records || []).filter(record => record.key === node.key)
    const last = history.at(-1)
    const stamp = JSON.stringify([item.version, item.title, item.summary, item.criteria, node.member, node.task,
      before.map(previous => [previous.key, previous.last?.number])])
    const status = !node.member ? 'unbound' : waiting.length ? 'waiting' : !last ? 'ready'
      : last.stamp !== stamp ? 'stale' : last.blocked ? 'blocked' : 'recorded'
    plan.push({ ...node, before, waiting, history, last, stamp, status, available: !!node.member && !waiting.length })
  }
  return plan
}

// An exact relationship is required. An unrelated title or another issue's session cannot identify this team.
function linkedSessions(state, item, live) {
  const ids = new Map()
  if (item.sessionId) ids.set(item.sessionId, '需求会话')
  for (const card of assignments(state, item)) {
    if (card.receiverSessionId && !ids.has(card.receiverSessionId)) ids.set(card.receiverSessionId, '接收方 · ' + (person(card.to) || '委托'))
  }
  for (const session of live.sessions || []) {
    if (session.bound !== item.id || ids.has(session.id)) continue
    const card = state.studio?.cards?.find(row => row.receiverSessionId === session.id)
    if (card && (card.status !== 'accepted' || card.kind !== 'delegate')) continue
    ids.set(session.id, session.receiver ? '接收方' : '需求会话')
  }
  return [...ids].map(([sid, label]) => {
    const conflict = sid === state.personal || state.items.some(row => row.id !== item.id && row.sessionId === sid)
      || state.studio?.cards?.some(card => card.issueId !== item.id && card.receiverSessionId === sid)
    const session = !conflict && live.sessions?.find(row => row.id === sid && (!row.bound || row.bound === item.id))
    const events = session ? (live.trace || []).filter(row => row.session === sid)
      .sort((a, b) => b.id - a.id) : []
    return { sid, label, session, events }
  })
}

function draftFor(item, aliases, selected, includeCriteria) {
  return [
    '本机编队演练 · ' + item.id + ' ' + item.version + '「' + item.title + '」',
    aliases.length ? '需求别名　' + aliases.join('、') : '',
    '仅处理以下分工。人员为合成示例，请勿外发或联系任何人。',
    ...selected.map(row => '• ' + row.role + '（' + row.member + '）　' + row.task +
      (row.before.length ? ' 前置记录 ' + row.before.map(prev => '#' + prev.last.number).join('、') + '，内容待人工核对。' : '')),
    includeCriteria && item.criteria?.length ? '验收口径\n' + item.criteria.map(text => '· ' + text).join('\n') : '',
    '请逐项说明实际依据、产出和阻塞。没有证据的地方标为未验证，不能据此宣称已经验收。',
  ].filter(Boolean).join('\n')
}

function editor(view) {
  const { edit } = view.local
  if (!edit) return ''
  const { esc, plan } = view
  return `<section class="team-editor">
    <div class="team-aliases">${['ar', 'sr'].map(key => `<label>${key.toUpperCase()} 别名
      <input class="pg-input" data-team-index="${key}" autocomplete="off" maxlength="180" value="${esc(edit[key])}" placeholder="多个别名以空格分开"></label>`).join('')}
    </div>
    <p>仅在本机建立索引。每个角色可独立绑定，同一名合成成员可同时承担多个角色。</p>
    <div class="team-bindings">${plan.map(row => `<div>
      <b>${row.role}</b><select data-team-member="${row.key}" class="pg-input" aria-label="${row.role}成员">
        <option value="">暂不绑定</option>
        ${people.map(name => `<option value="${esc(name)}" ${edit.members[row.key] === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
      </select>
      <input class="pg-input" data-team-task="${row.key}" aria-label="${row.role}任务" maxlength="180" value="${esc(edit.tasks[row.key])}">
    </div>`).join('')}</div>
    <div class="pg-row pg-wrap">${edit.error ? `<span class="pg-bad" role="alert">${esc(edit.error)}</span>` :
      '<span>更改分工后，对应证据和后续步骤需要复核。</span>'}
      <span class="pg-grow"></span><button type="button" class="pg-btn quiet" data-team-action="cancel">取消</button>
      <button type="button" class="pg-btn primary" data-team-action="bind">保存编队</button>
    </div>
  </section>`
}

function roster(view) {
  const { state, item, icon, esc, aliases, local, team } = view
  const card = assignments(state, item).at(-1)
  return `<section class="pg-card team-roster">
    <div class="team-line">
      <select class="pg-input" data-team-issue aria-label="切换需求">
        ${state.items.map(entry => `<option value="${esc(entry.id)}" ${entry.id === item.id ? 'selected' : ''}>${esc(entry.id + ' · ' + entry.title)}</option>`).join('')}
      </select>
      <form class="team-lookup" data-team-lookup>
        <input class="pg-input" data-team-query value="${esc(local.query)}" aria-label="按 PG、AR 或 SR 编号定位" placeholder="PG / AR / SR 编号" autocomplete="off" maxlength="100">
        <button type="submit" class="pg-btn" aria-label="定位需求">${icon('search', 15)}定位</button>
      </form>
      <button class="pg-btn" type="button" data-team-action="edit" aria-expanded="${!!local.edit}">${icon('settings', 15)}成员与别名</button>
    </div>
    <div class="team-meta">
      <button type="button" data-team-action="issue">${icon('file', 14)} ${esc(item.version)} 需求详情</button>
      <span>负责人　${esc(person(item.owner) || '未绑定演练成员')}</span>
      ${card ? `<span>工坊交接　${esc(person(card.from) || '发起人')} → ${esc(person(card.to) || '接收方')}</span>` : ''}
      ${item.se?.id ? `<span>${esc(item.se.id)} · ${item.stories?.length || 0} 条 Story</span>` : ''}
      ${aliases.map(alias => `<code>${esc(alias)}</code>`).join('')}
      ${!team.aliases && aliases.length ? '<small>演练别名</small>' : ''}
    </div>
    ${editor(view)}
  </section>`
}

function graph(view) {
  const { plan, local, team, selected, aliases, item, esc, icon, focus } = view
  const serial = team.mode === 'serial'
  const node = row => `<button type="button" class="team-node" data-team-action="focus" data-team-key="${row.key}"
    data-team-status="${row.status}" aria-pressed="${row === focus}">
    <span class="team-node-head">${row.role}<small>${labels[row.status]}</small></span>
    <b>${row.title}</b><span class="team-person">${icon('user', 13)}${esc(row.member || '未指定')}</span>
  </button>`
  const groups = serial ? plan.map(row => [row]) : [[plan[0]], [plan[1]], [plan[2], plan[3]], [plan[4]]]
  const prompt = draftFor(item, aliases, selected, local.criteria)
  return `<section class="pg-card team-flow">
    <header class="pg-row pg-wrap">
      <h3>${icon('branch', 17)}本机小队</h3>
      <span>${team.members ? '已绑定分工' : '建议分工'} · 合成人员</span>
      <span class="pg-grow"></span>
      <div class="pg-seg" aria-label="任务顺序" role="group">
        <button type="button" data-team-action="parallel" aria-pressed="${!serial}">端云并行</button>
        <button type="button" data-team-action="serial" aria-pressed="${serial}">依次串行</button>
      </div>
    </header>
    <div class="team-graph ${serial ? 'team-series' : ''}">
      ${groups.map(group => `<div class="team-stage ${group.length > 1 ? 'team-fork' : ''}">${group.map(node).join('')}</div>`).join('')}
    </div>
    <div class="team-selection">
      <b>拟稿范围</b>
      ${plan.map(row => `<label class="pg-check" title="${row.available ? row.title : '请先绑定成员并补齐前置证据'}">
        <input type="checkbox" data-team-pick="${row.key}" ${selected.includes(row) ? 'checked' : ''} ${row.available ? '' : 'disabled'}>${row.role}
      </label>`).join('')}
      <label class="pg-check"><input type="checkbox" data-team-criteria ${local.criteria ? 'checked' : ''}>附验收口径</label>
      <span class="pg-grow"></span>
      <button type="button" class="pg-btn primary" data-team-action="draft" ${selected.length && !local.edit ? '' : 'disabled'}>
        ${icon('chat', 15)}打开待审草稿${selected.length ? ' (' + selected.length + ')' : ''}
      </button>
    </div>
    <div class="team-disclosure">${selected.length ? `<details><summary>核对草稿</summary><pre>${esc(prompt)}</pre></details>` : ''}
      <span>本地演练，仅拟稿，不调用模型或通知成员。</span>
    </div>
    ${local.replace ? `<div class="team-warning" role="alert">SuperAgent 已有未发送的草稿。
      <button type="button" class="pg-btn" data-team-action="keep">保留原稿</button>
      <button type="button" class="pg-btn" data-team-action="replace">替换原稿</button>
    </div>` : ''}
  </section>`
}

function time(value) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN', { hour12: false }) : ''
}

function evidence(view) {
  const { focus, local, esc, icon, plan, sessions } = view
  const form = local.notes?.[focus.key] || {}
  const blocked = focus.waiting.length ? '请先补齐' + focus.waiting.map(prev => prev.role).join('、') + '证据。'
    : '请先到「成员与别名」绑定此角色。'
  const linked = sessions.filter(row => row.session)
  return `<section class="team-evidence">
    <header class="pg-row pg-wrap">
      <h3>${icon('checklist', 17)}${focus.role} · ${focus.title}</h3>
      <span class="pg-grow"></span><span>已补证 ${plan.filter(row => row.status === 'recorded').length} / ${plan.length}</span>
    </header>
    <p>${esc(focus.task)}</p>
    <div class="team-deps">前置任务
      ${focus.before.map(prev => `<button type="button" data-team-action="focus" data-team-key="${prev.key}">
        ${prev.role} · ${labels[prev.status]} ${icon('right', 12)}</button>`).join('') || '<span>无，可从这里开始</span>'}
    </div>
    ${focus.status === 'stale' ? '<p class="team-warn">当前版本、分工或前置记录有变化，请核对后重新补证。</p>' : ''}
    ${focus.available ? `<textarea class="pg-input" data-team-note rows="2" maxlength="600" aria-label="手工证据或阻塞说明"
      placeholder="填入证据摘要、产物编号或阻塞原因，仅留在本机。">${esc(form.text)}</textarea>
      <div class="pg-row pg-wrap">
        ${linked.length ? `<select class="pg-input" data-team-ref aria-label="可选的会话引用">
          <option value="">不附会话</option>${linked.map(row => `<option value="${esc(row.sid)}" ${row.sid === form.sid ? 'selected' : ''}>${esc(row.label)}</option>`).join('')}
        </select>` : ''}
        <span class="pg-grow"></span>
        <button type="button" class="pg-btn" data-team-action="block" ${local.edit ? 'disabled' : ''}>记录阻塞</button>
        <button type="button" class="pg-btn" data-team-action="record" ${local.edit ? 'disabled' : ''}>手工补证</button>
      </div>` : `<p class="team-warn">${esc(blocked)}</p>`}
    <p class="team-sub">手工记录仅用于推进分工。验收结果仍需人工核对。</p>
    ${focus.history.length ? `<div class="team-history">${[...focus.history].reverse().map((entry, i) =>
      `<details ${i === 0 ? 'open' : ''}>
        <summary>#${esc(entry.number)}　${entry.blocked ? '阻塞' : '手工证据'} · ${esc(entry.member)} · ${esc(entry.version)}　${esc(time(entry.at))}</summary>
        <p class="team-sub">${esc(entry.task)}${entry.requires?.length ? '　前置 ' + esc(entry.requires.map(number => '#' + number).join('、')) : ''}</p>
        <p class="team-result">${esc(entry.text)}</p>
        ${entry.sid ? linked.some(row => row.sid === entry.sid) ? `<button type="button" class="pg-btn quiet" data-team-action="session" data-team-sid="${esc(entry.sid)}">回看引用会话</button>` : '<small>引用的会话已不可用</small>' : ''}
      </details>`).join('')}</div>` : ''}
  </section>`
}

function feedback(view) {
  const { icon, esc, sessions, live } = view
  return `<section class="team-feedback">
    <header class="pg-row pg-wrap"><h3>${icon('chat', 17)}会话反馈</h3>
      <span class="pg-grow"></span>
      <button type="button" class="pg-btn quiet" data-team-action="refresh">${icon('refresh', 14)}刷新</button>
    </header>
    ${live.connected ? '' : '<p class="team-warn">本机连接未确认，以下为最近可见的会话信息。</p>'}
    ${sessions.length ? sessions.map(({ sid, session, label, events }) => {
      if (!session) return `<div class="team-session"><b>${esc(label)}</b><p>已有关联，当前目录不可用或归属有冲突。</p></div>`
      const last = events[0]
      const count = events.filter(event => event.type === 'assistant/message').length
      return `<div class="team-session">
        <div class="pg-row pg-wrap"><b>${esc(label)}</b><span class="team-sub">${session.running ? '正在运行' : session.running === false ? '空闲' : '状态未采集'}</span>
          <span class="pg-grow"></span>
          <button type="button" data-team-action="session" data-team-sid="${esc(sid)}" class="pg-btn quiet">回看会话 ${icon('right', 13)}</button>
        </div>
        <p>${esc(session.title || '未命名会话')}</p>
        ${last ? `<div class="team-sub">近期回执中有 ${count} 条助手回复<br>最近事件　${esc(eventLabels[last.type] || last.type)}
          ${esc(last.status || '')}　${esc(last.at ? time(last.at) : '')}</div>` : '<p class="team-sub">暂未收到这条会话的事件。</p>'}
      </div>`
    }).join('') : '<div class="team-session"><b>尚未绑定会话</b><p>打开待审草稿，在 SuperAgent 手动发送后，需求会关联本机 DSH 会话。</p></div>'}
    <p class="team-sub">仅显示本需求会话的元数据，回复和工具回执不会自动计入证据。</p>
  </section>`
}

function snapshot(ctx) {
  const { state, esc, icon } = ctx
  const ui = ctx.ui.team ??= {}
  const item = state.items.find(row => row.id === ui.id) || state.items.find(row => row.id === 'PG-251') || state.items[0]
  if (!item) return null
  ui.id = item.id
  const map = ui.groups ??= {}
  const local = map[item.id] ??= {}
  const aliases = indexOf(state, item)
  const plan = teamPlan(state, item)
  const team = info(state, item)
  const live = ctx.live()
  const sessions = linkedSessions(state, item, live)
  const ready = plan.filter(row => row.available && row.status !== 'recorded')
  const focus = plan.find(row => row.key === local.focus) || ready[0] || plan.at(-1)
  const selected = local.picks ? plan.filter(row => row.available && local.picks.includes(row.key)) : ready
  return { state, ui, item, local, team, aliases, plan, live, sessions, focus, selected, esc, icon }
}

function freshEditor({ plan, aliases }) {
  return {
    ar: aliases.filter(key => key.startsWith('AR-')).join(' '),
    sr: aliases.filter(key => key.startsWith('SR-')).join(' '),
    tasks: Object.fromEntries(plan.map(row => [row.key, row.task])),
    members: Object.fromEntries(plan.map(row => [row.key, row.member])),
  }
}

function record(view, ctx, blocked, save) {
  const { focus, item, local, team, state } = view
  const note = local.notes?.[focus.key]
  if (!focus.available || local.edit) return
  if (!clean(note?.text)) return ctx.toast('请先填写证据或阻塞说明')
  if (note.stamp !== focus.stamp) return ctx.toast('分工已有变化，请核对后编辑这条说明再补证')
  if (note.sid && !linkedSessions(state, item, ctx.live()).some(row => row.session && row.sid === note.sid)) {
    return ctx.toast('会话引用已失效，请刷新后核对')
  }
  const records = team.records || []
  const entry = {
    number: records.length + 1, key: focus.key, member: focus.member, task: focus.task, stamp: focus.stamp,
    version: item.version, text: clean(note.text), sid: note.sid || '', blocked, at: Date.now(),
    requires: focus.before.map(previous => previous.last.number),
  }
  delete local.notes[focus.key]
  delete local.picks
  local.focus = focus.key
  save({ records: [...records, entry] })
}

/** Mount inside the operations page. Drafts require separate review in SuperAgent. */
export function renderTeam(host, ctx) {
  const view = snapshot(ctx)
  if (!view) {
    host.innerHTML = '<div class="pg-card pg-empty">暂无可编队的需求。</div>'
    return
  }
  const { state, item, ui, aliases, focus, plan, local, selected, team, esc } = view
  host.innerHTML = `<div class="team-root" data-team-for="${esc(item.id)}">
    ${roster(view)}
    ${graph(view)}
    <div class="pg-card team-bottom">${evidence(view)}${feedback(view)}</div>
  </div>`
  function render() {
    delete local.replace
    ctx.render()
  }
  function save(change) {
    const all = state.team ??= {}
    all[item.id] = { ...team, ...change }
    ctx.save()
    render()
  }
  function switchTo(id) {
    if (!state.items.some(entry => entry.id === id)) return
    ui.id = id
    render()
  }
  function note() {
    const notes = local.notes ??= {}
    return notes[focus.key] ??= {}
  }
  function bind() {
    const edit = local.edit
    if (!edit) return
    const { keys, error } = validateAliases(state, item, edit.ar, edit.sr)
    edit.error = error || (plan.some(row => !clean(edit.tasks[row.key])) && '请填完整各角色的任务。')
    if (edit.error) return render()
    const members = Object.fromEntries(plan.map(row => [row.key, person(edit.members[row.key])]))
    const tasks = Object.fromEntries(plan.map(row => [row.key, clean(edit.tasks[row.key])]))
    delete local.edit
    delete local.picks
    save({ members, tasks, aliases: keys })
  }
  function draft(replace) {
    if (!selected.length || local.edit) return
    const prompt = draftFor(item, aliases, selected, local.criteria)
    const existing = ctx.ui.agent?.draft
    if (clean(existing) && existing !== prompt && (!replace || local.replace !== existing)) {
      local.replace = existing
      return ctx.render()
    }
    delete local.replace
    return ctx.chat(item.id, prompt)
  }
  host.onsubmit = event => {
    event.preventDefault()
    const id = resolveTeamAlias(state, local.query)
    if (!id) return ctx.toast('编号不存在或不唯一，请核对需求与别名')
    local.query = ''
    switchTo(id)
  }
  host.oninput = event => {
    const { dataset, value } = event.target
    if ('teamQuery' in dataset) local.query = value
    if ('teamNote' in dataset) Object.assign(note(), { text: value, stamp: focus.stamp })
    if (dataset.teamIndex && local.edit) local.edit[dataset.teamIndex] = value
    if (dataset.teamTask && local.edit) local.edit.tasks[dataset.teamTask] = value
  }
  host.onchange = event => {
    const { dataset, value, checked } = event.target
    if ('teamIssue' in dataset) return switchTo(value)
    if ('teamRef' in dataset) note().sid = value
    if (dataset.teamMember && local.edit) local.edit.members[dataset.teamMember] = value
    if ('teamCriteria' in dataset) {
      local.criteria = checked
      render()
    }
    if (dataset.teamPick) {
      const keys = new Set(selected.map(row => row.key))
      if (checked) keys.add(dataset.teamPick)
      else keys.delete(dataset.teamPick)
      local.picks = [...keys]
      render()
    }
  }
  host.onclick = event => {
    const target = event.target.closest('[data-team-action]')
    if (!target || target.disabled) return
    const { teamAction: action, teamKey: key, teamSid: sid } = target.dataset
    switch (action) {
      case 'issue': return ctx.issue(item.id)
      case 'focus':
        local.focus = key
        return render()
      case 'edit':
        local.edit ??= freshEditor(view)
        return render()
      case 'cancel':
        delete local.edit
        return render()
      case 'bind': return bind()
      case 'serial':
      case 'parallel':
        delete local.picks
        return save({ mode: action })
      case 'draft': return draft(false)
      case 'keep': return render()
      case 'replace': return draft(true)
      case 'record': return record(view, ctx, false, save)
      case 'block': return record(view, ctx, true, save)
      case 'session':
        if (!linkedSessions(state, item, ctx.live()).some(row => row.session && row.sid === sid)) {
          return ctx.toast('原会话已不可用，请刷新后核对')
        }
        return ctx.openDsh(sid)
      case 'refresh': return render()
    }
  }
}
