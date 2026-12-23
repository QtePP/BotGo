/** Local portal simulations. Addresses are display text only. */
const entries = [
  ['issues', 'DevOps', 'checklist', 'jade', '项目协作', '需求管理与评审'],
  ['repo', '代码仓', 'branch', 'indigo', '项目协作', '分支与合并请求'],
  ['bot', 'Bot 助手', 'bot', 'violet', '项目协作', '协作与交接'],
  ['cases', 'API 测试', 'book', 'blue', '质量验证', '测试用例与验收标准'],
  ['devices', '鸿蒙设备', 'phone', 'jade', '质量验证', '设备与系统版本'],
  ['events', '埋点分析', 'chart', 'ochre', '质量验证', '打点与事件序列'],
  ['logs', '日志查询', 'log', 'indigo', '运行观测', 'HiLog 日志检索'],
  ['cloud', '云服务', 'layers', 'blue', '运行观测', '环境与部署记录'],
  ['db', '数据库', 'server', 'violet', '运行观测', '数据库工单与记录'],
  ['google', 'Google', 'search', 'blue', '外部网站', '外部搜索 · 离线示例'],
  ['bilibili', 'Bilibili', 'play', 'violet', '外部网站', '视频站点 · 离线示例'],
].map(([id, name, icon, tone, type, hint]) => ({
  id, name, icon, tone, type, hint, address: `https://${id}.example.invalid/`,
}))

const stages = { discover: '需求梳理', design: '方案设计', build: '开发中', verify: '测试验证', release: '发布' }
const fields = ['title', 'stage', 'note']

function newTab(data, business = '') {
  const tab = {
    id: String(++data.next), portal: '', business, search: '', type: '', grouped: true,
    favoritesOnly: false, query: '', selected: '', drafts: {}, history: [], revision: 0,
    manual: false, paused: false, offline: false, proposal: null,
  }
  data.tabs.push(tab)
  data.active = tab.id
  return tab
}

function initialData() {
  const data = { next: 0, tabs: [], active: '', favorites: ['issues', 'repo', 'logs'], custom: [], records: {} }
  newTab(data)
  return data
}

function matches(values, query) {
  return values.join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

function log(tab, action) {
  const time = new Date().toTimeString().slice(0, 8)
  tab.history.unshift({ time, action })
  tab.history.length = Math.min(40, tab.history.length)
}

function invalidate(tab) {
  tab.revision++
  delete tab.audit
  if (tab.proposal) log(tab, '已取消旧建议，草稿未变')
  tab.proposal = null
}

function takeover(tab, action) {
  invalidate(tab)
  if (!tab.manual) log(tab, action)
  tab.manual = true
}

function dirty(draft) {
  return fields.some(key => draft[key] !== draft.base[key])
}

function snapshot(portal, item) {
  switch (portal.id) {
    case 'repo': return ['开发分支', `feature/${item.id.toLowerCase()}`, '合并请求等待评审', '确认分支关联的需求与回归用例。']
    case 'bot': return ['交接事项', item.owner, item.next, '补充验收范围和下一位跟进人。']
    case 'cases': return ['验收用例', `${item.criteria.length} 条标准`, item.criteria.join(' · ') || item.next, '逐项记录验收结果和未覆盖场景。']
    case 'devices': return ['演练设备', 'HarmonyOS · 模拟手机', '合成设备 PG-DEV-03', '记录系统版本与设备日志的采集时段。']
    case 'events': return ['预期事件', '曝光 → 点击 → 结果', '尚未接入实际事件流', '核对实际事件顺序及缺失项。']
    case 'logs': return ['样例日志', 'INFO  page_ready', `trace · demo-${item.id}`, '标记页面出现异常的时间点与操作步骤。']
    case 'cloud': return ['部署环境', '预演环境', `${item.version} · 等待验证`, '确认发布范围和回滚条件。']
    case 'db': return ['样例数据表', 'demo_issues', `${item.id} · ${item.version}`, '核对需求编号与版本字段。']
    default: return ['关联需求', item.title, item.next, '补充本轮验证结论和待办。']
  }
}

/**
 * Mount the portal library or the selected tab without leaving the local workspace.
 * @param {HTMLElement} host Mounted work area.
 * @param {object} ctx Shared desktop services and local state.
 */
export function renderPortals(host, ctx) {
  const { state, ui, icon, esc } = ctx
  const data = state.portals ??= initialData()
  const view = ui.portals ??= { empty: {}, focus: {} }
  const all = [...entries, ...data.custom]
  const active = data.tabs.find(row => row.id === data.active)
  const focusKey = active?.id || 'empty'
  const panels = view.panels ??= {}
  const panel = panels[focusKey] ??= {}
  const tab = active || view.empty
  const portal = all.find(row => row.id === tab.portal)
  const businesses = [...new Set(state.items.map(item => item.business))]
  const items = state.items.filter(item => !tab.business || tab.business === item.business)
  const item = items.find(row => row.id === tab.selected) || items[0]
  if (portal && item) tab.selected = item.id
  const recordKey = portal && item ? `${portal.id}/${item.id}` : ''
  const record = data.records[recordKey] || (recordKey && {
    version: 0, title: item.title, stage: item.stage, note: portal.id === 'issues' ? item.summary : '',
  })
  const prior = recordKey && tab.drafts[recordKey]
  if (prior && prior.version !== record.version && !dirty(prior)) {
    invalidate(tab)
    delete tab.drafts[recordKey]
    log(tab, `已同步 ${item.id} 的本地副本`)
  }
  const draft = recordKey && (tab.drafts[recordKey] ??= { ...record, base: { ...record } })
  const conflict = draft && draft.version !== record.version
  const picker = (value, label, current) => `<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(label)}</option>`
  const businessOptions = current => [picker('', '全部业务线', current), ...businesses.map(b => picker(b, b, current))].join('')
  const favorite = id => data.favorites.includes(id)
  const address = row => row ? row.address : 'local://portals'
  const symbol = (row, size = 20) => `<span class="ptl-symbol ptl-${esc(row?.tone || 'jade')}">${icon(row?.icon || 'grid', size)}</span>`
  const tool = (action, glyph, title, id = '', pressed) => `<button type="button" class="ptl-tool" data-ptl="${action}" data-id="${esc(id)}"
    title="${esc(title)}" aria-label="${esc(title)}"${pressed == null ? '' : ` aria-pressed="${pressed}"`}>${icon(glyph, 15)}</button>`
  const star = row => tool('favorite', 'star', `${favorite(row.id) ? '取消收藏' : '收藏'}${row.name}`, row.id, favorite(row.id))
  const button = (action, glyph, title, style = '', disabled = false) =>
    `<button type="button" class="pg-btn ${style}" data-ptl="${action}"${disabled ? ' disabled' : ''}>${glyph ? icon(glyph, 14) : ''}${title}</button>`
  const businessSelect = `<select class="pg-input" data-ptl-field="business" aria-label="业务线"${portal?.business ? ' disabled' : ''}>${businessOptions(tab.business)}</select>`
  const search = (field, label, value) => `<label class="ptl-search">${icon('search', 15)}
    <input type="search" data-ptl-field="${field}" class="pg-input" aria-label="${label}" placeholder="${label}" maxlength="100" autocomplete="off" value="${esc(value || '')}"></label>`

  function tabs() {
    return `<div class="ptl-strip">
      <div class="ptl-tabs" aria-label="工作台标签">${data.tabs.map(row => {
        const site = all.find(p => p.id === row.portal)
        const name = site?.name || '门户库'
        const unsaved = Object.values(row.drafts).some(dirty)
        return `<div class="ptl-tab${row === active ? ' ptl-current' : ''}">
          <button type="button" data-ptl="switch" data-id="${esc(row.id)}" aria-pressed="${row === active}" title="${esc(name)}${unsaved ? ' · 有未保存草稿' : ''}">
            ${symbol(site, 14)}<span class="ptl-truncate">${esc(name)}</span>${unsaved ? '<i class="ptl-dot"></i>' : ''}</button>
          ${tool('close', 'close', `关闭${name}标签`, row.id)}</div>`
      }).join('') || '<span class="ptl-no-tabs">没有打开的标签</span>'}</div>
      ${tool('new', 'plus', '新建标签')}
      <span class="ptl-spacer"></span>${portal?button('library', 'grid', '门户库', 'quiet'):'<span class="ptl-small">'+data.tabs.length+' 个标签</span>'}
    </div>
    <div class="ptl-address">
      ${icon('shield', 15)}<span class="ptl-truncate" title="${esc(address(portal))}">${esc(address(portal))}</span>
      ${portal ? star(portal) : ''}
      <span class="ptl-local">本地演练</span>
    </div>`
  }

  function editor() {
    if (!panel.editor) return ''
    const row = panel.editor
    return `<form class="ptl-editor" data-ptl-form="portal" autocomplete="off">
      <div class="ptl-row"><strong>${row.id ? '编辑' : '添加'}门户</strong><span class="ptl-spacer"></span>${tool('cancel', 'close', '取消编辑')}</div>
      <div class="ptl-edit-fields">
        <label>名称<input required maxlength="32" name="name" class="pg-input" placeholder="门户名称" value="${esc(row.name)}"></label>
        <label>展示地址<input required maxlength="200" name="address" class="pg-input" placeholder="https://demo.example.invalid/" value="${esc(row.address)}"></label>
        <label>可见范围<select name="business" class="pg-input">${businessOptions(row.business)}</select></label>
      </div>
      <div class="ptl-row"><span class="ptl-small">地址仅在本地显示。请勿填写凭据、参数或敏感信息。</span>
        <span class="ptl-spacer"></span>${row.id ? button('remove', 'trash', '删除门户', 'quiet') : ''}
        <button type="submit" class="pg-btn primary" data-ptl-submit="portal">保存门户</button>
      </div><div class="ptl-error" role="alert"></div>
    </form>`
  }

  function cards() {
    const visible = all.filter(row => (!tab.type || tab.type === row.type) &&
      (!tab.favoritesOnly || favorite(row.id)) && (!tab.business || !row.business || row.business === tab.business) &&
      matches([row.name, row.hint, row.type, row.address, row.business || ''], tab.search || ''))
    if (!visible.length) return `<div class="ptl-blank">没有符合条件的门户${button('reset', 'refresh', '清空筛选')}</div>`
    const groups = tab.grouped === false ? [''] : [...new Set(visible.map(row => row.type))]
    return groups.map(group => {
      const rows = visible.filter(row => !group || row.type === group)
      return `<section class="ptl-group"><h4>${esc(group || '全部入口')} <span>${rows.length}</span></h4>
        <div class="ptl-grid">${rows.map(row => `<div class="ptl-entry">
          <button type="button" data-ptl="open" data-id="${esc(row.id)}" title="${esc(row.address)}">${symbol(row)}
            <span class="ptl-desc"><strong class="ptl-truncate">${esc(row.name)}</strong>
            <small class="ptl-truncate">${esc(row.business || row.hint)}</small></span></button>
          ${row.custom ? tool('edit', 'settings', `编辑${row.name}`, row.id) : ''}${star(row)}
        </div>`).join('')}</div></section>`
    }).join('')
  }

  function library() {
    return `<div class="ptl-library">
      <div class="ptl-row ptl-title"><h3>常用站点</h3>${businessSelect}<span class="ptl-spacer"></span>
        ${button('add', 'plus', '添加门户', 'primary')}</div>
      ${editor()}
      <div class="ptl-row ptl-filters">
        ${search('search', '搜索门户', tab.search)}
        <select class="pg-input" data-ptl-field="type" aria-label="门户类型">
          ${picker('', '全部类型', tab.type)}${[...new Set(all.map(p => p.type))].map(type => picker(type, type, tab.type)).join('')}
        </select><span class="ptl-spacer"></span>
        <button type="button" class="pg-btn" data-ptl="favorites" aria-pressed="${!!tab.favoritesOnly}">${icon('star', 14)}仅看收藏</button>
        <button type="button" class="pg-btn" data-ptl="group" aria-pressed="${tab.grouped !== false}">${icon('folder', 14)}分组</button>
      </div><div data-ptl-results>${cards()}</div>
      <div class="ptl-note">${icon('shield', 14)}所有入口均为合成页面，仅演练本地操作，不连接真实站点或设备。</div>
    </div>`
  }

  function controls() {
    const owner = tab.manual ? '你正在操作' : tab.paused ? 'Agent 已暂停' : tab.offline ? 'Agent 等待恢复' : 'Agent 可操作'
    return `<div class="ptl-row ptl-control-row">
      <span class="ptl-owner" data-ptl-owner="${tab.manual ? 'human' : 'agent'}" role="status">${icon(tab.manual ? 'user' : 'bot', 16)}${owner}</span>
      ${tab.manual ? button('return', 'bot', '交还给 Agent', 'primary') : button('takeover', 'user', '我来接管', 'primary')}
      ${tab.paused ? button('resume', 'play', '继续', '', tab.manual || tab.offline) : button('pause', 'pause', '暂停', '', tab.manual || tab.offline)}
      <span class="ptl-spacer"></span>
      ${button('offline', 'monitor', tab.offline ? '恢复在线' : '模拟离线', 'quiet')}
    </div>
    ${tab.offline ? '<div class="ptl-warn">模拟离线中，可编辑本地草稿。恢复在线后再保存或使用 Agent。</div>' : ''}
    ${conflict ? `<div class="ptl-warn ptl-row">另一个标签已保存新版。当前草稿已保留，不能覆盖新版。
      ${button('reload', 'refresh', '放弃草稿并载入新版')}</div>` : ''}`
  }

  function choices() {
    const title = row => data.records[`${portal.id}/${row.id}`]?.title || row.title
    const rows = items.filter(row => matches([row.id, title(row), row.owner, row.version], tab.query))
    return rows.map(row => `<button type="button" data-ptl="select" data-id="${esc(row.id)}" aria-pressed="${item === row}">
      <span class="ptl-issue-id">${esc(row.id)}</span><span class="ptl-truncate">${esc(title(row))}</span>
    </button>`).join('') || '<p class="ptl-small">没有匹配的需求</p>'
  }

  function agent() {
    const unavailable = tab.manual || tab.paused || tab.offline || conflict || !draft
    const connected=!!draft&&!portal.custom&&!['google','bilibili'].includes(portal.id)
    const hint = tab.manual ? 'Agent 已让出控制权，交还后可继续。'
      : tab.paused ? '已暂停，继续后可生成新建议。' : '按当前草稿生成建议，确认后追加到备注。'
    return `<div class="ptl-assist">
      <div class="ptl-row">${icon('bot', 17)}<strong>Agent 演练</strong></div>
      <p>${tab.proposal ? esc(tab.proposal.text) : hint}</p>
      <div class="ptl-actions">${tab.proposal ? button('apply', 'check', '追加到备注', '', unavailable)
        : button('suggest', 'spark', '本地建议', '', unavailable)}
      ${connected&&!tab.proposal?button(tab.audit?'receive-audit':'audit','agent',tab.audit?'取回 DSH 回执':'DSH 核对','primary',unavailable):''}
      ${connected&&tab.audit?button('audit','refresh','重新拟稿','quiet',unavailable):''}</div>
      ${tab.audit?'<p>请先在 SuperAgent 确认发送，再回到同一标签取回结果。接管、暂停或修改会使旧回执失效。</p>':''}
    </div>
    <div class="ptl-history"><strong>操作记录</strong>
      <ol>${tab.history.map(row => `<li><time>${esc(row.time)}</time><span>${esc(row.action)}</span></li>`).join('')}</ol>
    </div>`
  }

  function status() {
    return `<span class="ptl-small" data-ptl-save-state>${dirty(draft) ? '草稿未保存' : draft.version ? `本地版本 ${draft.version}` : '合成样例'}</span>
      <span class="ptl-spacer"></span>${button('save', 'check', '保存到本地', 'primary', !dirty(draft) || tab.offline || conflict)}`
  }

  function workForm() {
    if (!draft) return '<div class="ptl-blank">所选业务线没有需求</div>'
    const [label, headline, summary] = snapshot(portal, item)
    return `<div class="ptl-form">
      <div class="ptl-row ptl-item">${esc(item.id)} · ${esc(item.owner)} · ${esc(item.version)}
        <span class="ptl-spacer"></span>${button('issue', 'file', '需求详情', 'quiet')}</div>
      ${portal.id === 'issues' ? `
        <label>需求标题<input class="pg-input" data-ptl-field="title" maxlength="120" autocomplete="off" value="${esc(draft.title)}"></label>
        <label>当前阶段<select class="pg-input" data-ptl-field="stage">
          ${Object.entries(stages).map(([id, title]) => picker(id, title, draft.stage)).join('')}</select></label>`
        : `<div class="ptl-snapshot"><span>${label}</span><strong>${esc(headline)}</strong><p>${esc(summary)}</p></div>`}
      <label>${portal.id === 'issues' ? '需求备注' : '工作备注'}
        <textarea class="pg-input" data-ptl-field="note" maxlength="1600" rows="6" placeholder="输入时自动接管当前标签"></textarea></label>
      <div class="ptl-row" data-ptl-status>${status()}</div>
    </div>`
  }

  function workspace() {
    return `<div class="ptl-row ptl-site">${symbol(portal)}<h3>${esc(portal.name)}</h3>${businessSelect}
      <span class="ptl-spacer"></span>${['logs', 'devices'].includes(portal.id) ? button('hilog', 'log', '打开 HiLog') : ''}
      ${portal.id==='devices'?button('device-view','phone','打开设备演练'):''}
      ${['events','cases'].includes(portal.id)&&item?button('proof','checklist','核对证据'):''}
      ${portal.id==='bot'?button('bots','bot','打开 Bot 平台'):''}
      ${item?button('conversation','chat',item.sessionId?'回到原会话':'需求会话'):''}</div>
      <div data-ptl-controls>${controls()}</div>
      <div class="ptl-main">
        <div class="ptl-sidebar">${search('query', '筛选需求', tab.query)}<div data-ptl-choices>${choices()}</div></div>
        ${workForm()}
        <div class="ptl-aside" data-ptl-agent>${agent()}</div>
      </div>
      <div class="ptl-note">${icon('shield', 14)}输入时自动接管。保存仅更新此门户的本地副本，演练不调用真实模型或服务。</div>`
  }

  function confirmation() {
    if (!view.confirm) return ''
    const removing = view.confirm.action === 'remove'
    return `<div class="ptl-row ptl-warn" role="alert">
      ${removing ? '删除该门户将同时关闭关联标签并清除本地副本。' : '关闭此标签将清除其中未保存的草稿。'}
      <span class="ptl-spacer"></span>${button('dismiss', '', '取消')}${button('confirm', 'trash', removing ? '确认删除' : '关闭并清除草稿')}
    </div>`
  }

  host.innerHTML = `<section class="ptl-desk pg-card" aria-label="本地浏览器工作台">
    ${tabs()}${confirmation()}${portal ? workspace() : library()}
  </section>`
  const root = host.firstElementChild
  const find = selector => root.querySelector(selector)
  const fieldName = field => `[data-ptl-field="${field}"]`
  if (draft) find(fieldName('note')).value = draft.note
  const live = () => root.isConnected && root.parentNode === host && state.portals === data && tab === (data.tabs.find(row => row.id === data.active) || view.empty)
  const redraw = () => {
    ctx.save()
    ctx.render()
  }
  const setActive = id => {
    if (!active) {
      delete panels.empty
      delete view.focus.empty
    }
    view.confirm = null
    data.active = id
  }
  const close = id => {
    const index = data.tabs.findIndex(row => row.id === id)
    if (index === -1) return
    data.tabs.splice(index, 1)
    delete view.focus[id]
    delete panels[id]
    if (id === data.active) setActive((data.tabs[index] || data.tabs[index - 1])?.id || '')
    if (!data.tabs.length) view.empty = {}
  }
  const remember = field => {
    const key = field.dataset.ptlField
    if (key && ['query', 'search', 'note', 'title'].includes(key)) {
      view.focus[focusKey] = { key, start: field.selectionStart, end: field.selectionEnd }
    }
  }
  const restore = view.focus[focusKey]
  const focused = restore && ['query', 'search', 'note', 'title'].includes(restore.key) && find(fieldName(restore.key))
  if (focused && !view.confirm && !panel.editor) {
    focused.focus({ preventScroll: true })
    focused.setSelectionRange(restore.start, restore.end)
  }
  const strip = find('.ptl-tabs')
  const current = find('.ptl-current')
  if (current && current.offsetLeft + current.offsetWidth > strip.clientWidth) {
    strip.scrollLeft = current.offsetLeft + current.offsetWidth - strip.clientWidth
  }

  function refreshControls() {
    find('[data-ptl-controls]').innerHTML = controls()
    find('[data-ptl-agent]').innerHTML = agent()
    const footer = find('[data-ptl-status]')
    if (footer) footer.innerHTML = status()
    const tabButton = find('.ptl-current [data-ptl="switch"]')
    if (tabButton) {
      const unsaved = Object.values(tab.drafts).some(dirty)
      tabButton.title = portal.name + (unsaved ? ' · 有未保存草稿' : '')
      if (unsaved && !find('.ptl-current .ptl-dot')) tabButton.insertAdjacentHTML('beforeend', '<i class="ptl-dot"></i>')
      if (!unsaved) find('.ptl-current .ptl-dot')?.remove()
    }
  }

  root.onkeyup = root.onmouseup = event => {
    if (live()) remember(event.target)
  }
  root.oninput = event => {
    if (!live()) return
    const field = event.target
    const key = field.dataset.ptlField
    if (field.form?.dataset.ptlForm === 'portal' && panel.editor && ['name', 'address', 'business'].includes(field.name)) {
      panel.editor[field.name] = field.value
      find('.ptl-error').textContent = ''
      return
    }
    if (!['query', 'search', 'title', 'note'].includes(key)) return
    remember(field)
    if (key === 'search') {
      tab.search = field.value
      find('[data-ptl-results]').innerHTML = cards()
    } else {
      takeover(tab, '你输入了内容，自动接管')
      if (key === 'query') {
        tab.query = field.value
        find('[data-ptl-choices]').innerHTML = choices()
      } else {
        draft[key] = field.value
      }
      refreshControls()
    }
    ctx.save()
  }
  root.onchange = event => {
    if (!live()) return
    const { value, dataset } = event.target
    switch (dataset.ptlField) {
      case 'business':
        if (portal?.business) return
        tab.business = value
        if (portal) {
          if (!state.items.some(row => row.id === tab.selected && (!value || row.business === value))) tab.selected = ''
          invalidate(tab)
          log(tab, `切换至${value || '全部业务线'}`)
        }
        break
      case 'type': tab.type = value; break
      case 'stage':
        takeover(tab, '你切换了阶段，自动接管')
        draft.stage = value
        refreshControls()
        ctx.save()
        return
      default: return
    }
    delete view.focus[focusKey]
    redraw()
  }

  root.onsubmit = event => {
    event.preventDefault()
    if (!live() || !panel.editor || event.target.dataset.ptlForm !== 'portal') return
    const { elements } = event.target
    const name = elements.namedItem('name').value.trim()
    const raw = elements.namedItem('address').value.trim()
    const business = elements.namedItem('business').value
    const error = find('.ptl-error')
    if (!name) {
      error.textContent = '请输入门户名称。'
      return
    }
    if (!/^https?:\/\/[^/\s]+/i.test(raw) || /[?#@\s\\]/.test(raw) || !URL.canParse(raw)) {
      error.textContent = '请填写 HTTP 或 HTTPS 展示地址，移除凭据、参数和片段。'
      return
    }
    const previous = data.custom.find(row => row.id === panel.editor.id)
    if (panel.editor.id && (!previous || previous.revision !== panel.editor.revision)) {
      error.textContent = '其他标签已更新此门户。请取消后重新编辑。'
      return
    }
    const row = previous || { id: `local-${++data.next}`, type: '自定义', icon: 'link', custom: true, tone: 'blue' }
    Object.assign(row, { name, address: raw, business, hint: raw, revision: (row.revision || 0) + 1 })
    if (!previous) data.custom.push(row)
    for (const page of data.tabs.filter(p => p.portal === row.id)) {
      invalidate(page)
      if (business) page.business = business
      log(page, '门户信息已更新')
    }
    panel.editor = view.confirm = null
    Object.assign(tab, { business, search: '', type: '', favoritesOnly: false })
    redraw()
  }

  root.onclick = async event => {
    const target = event.target.closest('[data-ptl]')
    if (!live() || !target || target.disabled) return
    const { ptl: action, id } = target.dataset
    const selected = all.find(row => row.id === id)
    if (action === 'switch' && active?.id === id) return
    if (action !== 'confirm') view.confirm = null
    switch (action) {
      case 'new':
        setActive(newTab(data).id)
        break
      case 'library':
        setActive(data.tabs.find(row => !row.portal)?.id || newTab(data, tab.business).id)
        break
      case 'switch':
        setActive(id)
        break
      case 'close': {
        const page = data.tabs.find(row => row.id === id)
        if (!page) return
        if (Object.values(page.drafts).some(dirty) || panels[id]?.editor) view.confirm = { action, id }
        else close(id)
        break
      }
      case 'confirm': {
        if (!view.confirm) return
        const request = view.confirm
        if (request.action === 'remove') {
          for (const page of data.tabs.filter(row => row.portal === request.id)) close(page.id)
          data.custom = data.custom.filter(row => row.id !== request.id)
          data.favorites = data.favorites.filter(key => key !== request.id)
          for (const key of Object.keys(data.records)) if (key.startsWith(request.id + '/')) delete data.records[key]
          if (!data.custom.length) {
            for (const page of [...data.tabs, view.empty]) if (page.type === '自定义') page.type = ''
          }
          for (const pane of Object.values(panels)) if (pane.editor?.id === request.id) pane.editor = null
        } else close(request.id)
        view.confirm = null
        break
      }
      case 'dismiss': break
      case 'open': {
        if (!selected) return
        const page = active || newTab(data, tab.business)
        page.portal = id
        page.business = selected.business || page.business
        page.selected = state.items.find(row => !page.business || page.business === row.business)?.id || ''
        log(page, `打开${selected.name}演练`)
        delete view.focus[focusKey]
        panel.editor = null
        setActive(page.id)
        break
      }
      case 'favorites': tab.favoritesOnly = !tab.favoritesOnly; break
      case 'group': tab.grouped = tab.grouped === false; break
      case 'favorite':
        data.favorites = favorite(id) ? data.favorites.filter(key => key !== id) : [...data.favorites, id]
        break
      case 'reset': Object.assign(tab, { type: '', business: '', search: '', favoritesOnly: false }); break
      case 'add': panel.editor = { name: '', address: '', business: tab.business || '' }; break
      case 'edit':
        if (!selected?.custom) return
        panel.editor = { ...selected }
        break
      case 'remove':
        if (!panel.editor?.id) return
        if (data.custom.find(row => row.id === panel.editor.id)?.revision !== panel.editor.revision) {
          find('.ptl-error').textContent = '其他标签已更新此门户。请取消后重新编辑。'
          return
        }
        view.confirm = { action, id: panel.editor.id }
        break
      case 'cancel': panel.editor = null; break
      case 'select':
        if (!items.some(row => row.id === id) || item?.id === id) return
        invalidate(tab)
        tab.selected = id
        delete view.focus[focusKey]
        log(tab, `查看 ${id}`)
        break
      case 'takeover': takeover(tab, '你主动接管了标签'); break
      case 'return':
        invalidate(tab)
        tab.manual = false
        log(tab, '你已交还给 Agent')
        break
      case 'pause':
      case 'resume':
        if (tab.manual || tab.offline) return
        invalidate(tab)
        tab.paused = action === 'pause'
        log(tab, tab.paused ? '暂停 Agent' : '继续 Agent 演练')
        break
      case 'offline':
        invalidate(tab)
        tab.offline = !tab.offline
        log(tab, tab.offline ? '模拟离线，保留本地草稿' : '已恢复演练连接')
        break
      case 'audit': {
        if(!item||portal.custom||['google','bilibili'].includes(portal.id)||tab.manual||tab.paused||tab.offline||conflict)return
        invalidate(tab)
        const rev=tab.revision
        tab.audit={revision:rev,item:item.id}
        log(tab,'等待在 DSH 中确认只读核对')
        refreshControls()
        if(!await ctx.save())return ctx.toast('本地状态未保存，未发起核对')
        if(!live()||!tab.audit||tab.revision!==rev)return
        return ctx.chat(item.id,'核对门户 '+item.id)
      }
      case 'receive-audit': {
        if(!tab.audit||tab.manual||tab.paused||tab.offline||conflict)return
        if(!item?.sessionId)return ctx.toast('尚未发送核对任务，请先查看会话')
        const revision=tab.revision
        let rows
        try{rows=(await ctx.getTrace(item.sessionId)).trace}
        catch(error){return ctx.toast('未能读取回执，当前草稿未改变')}
        if(!live()||!tab.audit||tab.revision!==revision||tab.audit.item!==item.id)return
        const receipt=matchPortal(rows,item.sessionId,tab,item.id)
        if(!receipt)return ctx.toast('没有匹配本标签和版本的回执，请核对原会话')
        tab.proposal={key:recordKey,revision,text:`${item.id} · DSH 已核对当前标签。${snapshot(portal,item)[3]}`}
        delete tab.audit
        log(tab,'已匹配工具回执 #'+receipt.id+'，待本人追加')
        break
      }
      case 'suggest':
      case 'apply': {
        if (!draft || tab.manual || tab.paused || tab.offline || conflict) return
        if ((data.records[recordKey]?.version || 0) !== draft.version) {
          invalidate(tab)
          log(tab, '发现新版本，停止演练')
        } else if (action === 'suggest') {
          const suggestion = snapshot(portal, item)[3]
          tab.proposal = { key: recordKey, revision: tab.revision, text: `${item.id} · ${stages[draft.stage]}：${suggestion}` }
          log(tab, 'Agent 已生成本地建议')
        } else if (tab.proposal?.revision === tab.revision && tab.proposal.key === recordKey) {
          const note = [draft.note, tab.proposal.text].filter(Boolean).join('\n')
          if (note.length > 1600) return ctx.toast('备注过长，请先精简内容。')
          draft.note = note
          tab.proposal = null
          tab.revision++
          log(tab, 'Agent 已将建议追加到备注')
        }
        break
      }
      case 'save':
        if (!draft || tab.offline || !dirty(draft)) return
        if (!draft.title.trim()) {
          find(fieldName('title'))?.focus()
          return ctx.toast('需求标题不能为空。')
        }
        invalidate(tab)
        if ((data.records[recordKey]?.version || 0) !== draft.version) {
          log(tab, '检测到版本冲突，保留草稿')
          break
        }
        draft.version++
        draft.base = { version: draft.version, title: draft.title, stage: draft.stage, note: draft.note }
        data.records[recordKey] = { ...draft.base }
        log(tab, `你保存了 ${item.id} 的本地副本`)
        break
      case 'reload':
        invalidate(tab)
        delete tab.drafts[recordKey]
        log(tab, '你已载入最新的本地副本')
        break
      case 'issue': return ctx.issue(item.id)
      case 'hilog': return ctx.go('hilog')
      case 'device-view': ui.portalSection='devices';return ctx.render()
      case 'proof': return item&&ctx.issue(item.id,'evidence')
      case 'bots': return ctx.go('ops',{tab:'bots'})
      case 'conversation': return item&&ctx.chat(item.id)
      default: return
    }
    redraw()
  }
}

/** Only a successful result associated with this exact tab revision and conversation is reusable. */
export function matchPortal(events,sid,tab,id){
  if(!sid||tab.manual||tab.paused||tab.offline||tab.selected!==id||tab.audit?.revision!==tab.revision||tab.audit.item!==id)return
  const calls=events.filter(r=>r.session===sid&&r.tool==='paymentgo_portal'&&r.type==='tool/call'&&r.correlation)
  const last=calls.sort((a,b)=>b.seq-a.seq)[0]
  if(!last)return
  const matching=events.filter(e=>e.type==='tool/result'&&e.session===sid&&e.correlation===last.correlation&&e.seq>last.seq)
  if(matching.length!==1)return
  const result=matching[0]
  if(result.status==='returned'&&result.tool===last.tool&&result.issueId===id&&result.portalId===tab.portal&&
     result.revision===tab.revision&&result.tabId===tab.id)return result
}
