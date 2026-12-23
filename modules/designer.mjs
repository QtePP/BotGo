/** A flat, local card format. Only the built-in illustrations and interactions can be selected. */
const presets = {
  'PG-251': {
    template: 'game', name: '游戏推荐', badge: '12 月 28 日 10:00 首发', title: '逐星山谷',
    subtitle: '穿越星环，开启首发之旅', button: '预约首发',
    layout: 'cover', palette: 'indigo', motion: 'rise',
    example: '标题改成「星海奇旅」',
    states: [
      { name: '预告', next: 1 },
      { name: '已预约', button: '取消预约', subtitle: '开服时将提醒你', next: 0 },
      { name: '已开服', badge: '新游首发', button: '进入游戏', subtitle: '首发已开放，准备出发', next: 3 },
      { name: '已到达', badge: '新游首发', button: '返回卡片', subtitle: '已模拟进入游戏', next: 2 },
    ],
  },
  'PG-252': {
    template: 'service', name: '元服务', badge: '免安装直达', title: '滨河骑行',
    subtitle: '沿江公园站，步行约三分钟', button: '查看站点',
    layout: 'split', palette: 'pine', motion: 'zoom',
    example: '按钮改成「打开骑行」',
    states: [
      { name: '待打开', next: 1 },
      { name: '已到达', button: '返回入口', subtitle: '已模拟到达站点详情', next: 0 },
      { name: '加载失败', button: '重新尝试', subtitle: '连接中断，可以重新尝试', next: 1 },
    ],
  },
  'PG-253': {
    template: 'article', name: '内容分发', badge: '自然志', title: '白鹭回到芦苇湾',
    subtitle: '一份湿地观鸟手记，约五分钟', button: '开始阅读',
    layout: 'cover', palette: 'clay', motion: 'fade',
    example: '副标题改成「听见河岸的春天」',
    states: [
      { name: '未读', next: 1 },
      { name: '阅读中', button: '读完返回', subtitle: '晨雾散去，第一只白鹭落在岸边', next: 2 },
      { name: '已读', button: '再次阅读', subtitle: '已读完本篇手记', next: 1 },
    ],
  },
}

const labels = {
  layout: { cover: '大图', split: '左右图文', compact: '紧凑' },
  palette: { indigo: '靛蓝', pine: '松绿', clay: '陶红' },
  motion: { rise: '上浮', fade: '渐显', zoom: '缩放', none: '无动效' },
  radius: { 12: '12 px', 20: '20 px', 28: '28 px' },
  duration: { 200: '200 ms', 400: '400 ms', 650: '650 ms' },
}
const fieldNames = {
  title: '标题', subtitle: '副标题', button: '按钮', layout: '布局', palette: '配色',
  motion: '动效', radius: '圆角', duration: '时长',
}
const maxText = { title: 16, subtitle: 30, button: 8 }
const fields = Object.keys(fieldNames)
const required = ['schema', 'template', ...fields]
const ids = Object.keys(presets)
const maxJson = 4096

function presetFor(id) {
  if (!Object.hasOwn(presets, id)) throw new Error('请选择支持卡片设计的需求。')
  return presets[id]
}

/** Return a new editable template for a supported requirement. */
export function initialCard(id) {
  const { template, title, subtitle, button, layout, palette, motion } = presetFor(id)
  return { schema: 1, template, title, subtitle, button, layout, palette, motion, radius: 20, duration: 400 }
}

function plainText(key, value) {
  const name = fieldNames[key]
  if (typeof value !== 'string' || !value.trim() || value.length > maxText[key]) {
    throw new Error(`${name}需要 1 到 ${maxText[key]} 个字符。`)
  }
  const text = value.trim()
  // Keep all executable syntax, addresses, markup, controls and invisible formatting out of the DSL.
  if (/[^\p{Script=Han}a-zA-Z0-9 ，。！？、·「」《》—-]/u.test(value) ||
      /(?:script|on(?:load|error|click|focus|input)|eval|fetch|websocket|xmlhttprequest|https?|www|。(?=[a-z0-9]))/i.test(text.replaceAll(' ', ''))) {
    throw new Error(`${name}只允许中英文、数字和常用中文标点，不能包含代码或地址。`)
  }
  return text
}

function validateCard(id, card) {
  const preset = presetFor(id)
  if (!card || typeof card !== 'object' || Array.isArray(card) ||
      Object.keys(card).length !== required.length || !required.every(key => Object.hasOwn(card, key))) {
    throw new Error('字段必须与模板一致，不支持新增、缺失或嵌套字段。')
  }
  if (card.schema !== 1 || card.template !== preset.template) {
    throw new Error(`此需求只能使用 schema 1 的 ${preset.template} 模板。`)
  }
  const clean = { schema: 1, template: preset.template }
  for (const key of fields) {
    const value = card[key]
    if (Object.hasOwn(maxText, key)) {
      clean[key] = plainText(key, value)
      continue
    }
    const numeric = key === 'radius' || key === 'duration'
    if (typeof value !== (numeric ? 'number' : 'string') || !Object.hasOwn(labels[key], value)) {
      throw new Error(`${fieldNames[key]}只支持 ${Object.keys(labels[key]).join('、')}${numeric ? '，请使用数字' : ''}。`)
    }
    clean[key] = value
  }
  return clean
}

/** Parse the entire JSON document and validate the fixed, requirement-specific field set. */
export function parseCardDsl(id, source) {
  if (typeof source !== 'string' || source.length > maxJson) throw new Error('请提供 4096 字符以内的 JSON。')
  let data
  try {
    data = JSON.parse(source)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    throw new Error('JSON 格式有误，请检查引号、逗号和括号。')
  }
  const card = validateCard(id, data)
  // JSON.parse keeps the last duplicate. Count quoted keys in this flat record before accepting it.
  const keyCount = [...source.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?/g)].filter(match => match[0].endsWith(':')).length
  if (keyCount !== required.length) throw new Error('字段名不能重复。')
  return card
}

/** Resolve one explicit local edit. No model inference or generated code is involved. */
export function editCard(id, input, command) {
  const current = validateCard(id, input)
  const edit = /^(?:请)?(?:帮我)?(?:把|将)?\s*(副标题|标题|按钮|描述|文案|布局|配色|动效|圆角|时长)\s*(?:文字|文案)?\s*(?:改成|改为|设为|换成|切换为|切换到|[：:])\s*(.+)$/.exec(command.trim())
  if (!edit) throw new Error('请按“标题改成…”或“动效改成渐显”的格式输入一条指令。')
  const key = ['描述', '文案'].includes(edit[1]) ? 'subtitle' : fields.find(field => fieldNames[field] === edit[1])
  let value = (/^[「“"](.+)[」”"][。！]?$/.exec(edit[2])?.[1] ?? edit[2]).trim()
  if (Object.hasOwn(labels, key)) {
    const options = labels[key]
    const unit = key === 'radius' ? /\s*(?:px|像素)$/i : /\s*(?:ms|毫秒)$/i
    const choice = Object.keys(options).find(entry => [entry, options[entry]].includes(value))
    if (key === 'radius' || key === 'duration') {
      const digits = choice ?? value.replace(unit, '')
      value = /^\d+$/.test(digits) ? Number(digits) : NaN
    } else value = choice ?? value
  }
  return validateCard(id, { ...current, [key]: value })
}

/** Return a new history without modifying the existing version objects or the current draft. */
export function appendCardVersion(id, versions, input) {
  const dsl = validateCard(id, input)
  const previous = versions.at(-1)
  if (previous && JSON.stringify(validateCard(id, previous.dsl)) === JSON.stringify(dsl)) return versions
  return [...versions, { version: (previous?.version ?? 0) + 1, dsl }]
}

/** Build the preview for one of the fixed local interaction states. */
export function cardFrame(id, input, index) {
  const card = validateCard(id, input)
  const states = presetFor(id).states
  if (!Number.isInteger(index) || index < 0 || index >= states.length) throw new Error('卡片状态不受支持。')
  const state = states[index]
  return { ...card, badge: state.badge ?? presets[id].badge, button: state.button ?? card.button, subtitle: state.subtitle ?? card.subtitle, next: state.next, name: state.name }
}

// Each drawing has a central subject so narrow, square and landscape crops remain legible.
const illustrations = {
  game: `<path fill="var(--dc-deep)" d="M0 0h360v180H0z"/>
    <path fill="var(--dc-base)" opacity=".42" d="M0 0h360v16Q195 13 0 153z"/>
    <g fill="none" stroke="var(--dc-lite)" stroke-width=".6" opacity=".44">
      <path d="M-20 151Q103 10 398 12M-20 160Q81 41 320-2M22 195Q202 58 375 67"/>
      <ellipse cx="184" cy="87" rx="171" ry="41" transform="rotate(-20 184 87)"/>
    </g>
    <g fill="#fff5d5">
      ${Array.from({ length: 50 }, (_, i) => `<circle cx="${(31 + i * 67) % 359}" cy="${(12 + i * 43 + i * i * 3) % 173}" r="${i % 8 === 0 ? 1.8 : .85}" opacity="${i % 4 === 0 ? .6 : 1}"/>`).join('')}
      <path d="M97 22l2 8 8 2-8 2-2 8-2-8-8-2 8-2zm173 94 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM41 69l1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>
    </g>
    <g transform="rotate(-20 180 90)">
      <ellipse cx="180" cy="90" rx="106" ry="19" fill="none" stroke="#ffb885" stroke-width="7"/>
      <circle cx="180" cy="90" r="59" fill="var(--dc-lite)"/>
      <path fill="var(--dc-base)" d="M138 49c11 8 42 16 89 5a59 59 0 0 1-103 54c-8-23-1-45 14-59Z"/>
      <path fill="var(--dc-deep)" opacity=".55" d="M130 75c17-9 36 4 60 3 29-1 29-14 43-14a59 59 0 0 1-101 60c65 9 50-14 21-16-17-1-23-15 9-16s57-4 62-13c-17 8-57 6-94-4Z"/>
      <path fill="var(--dc-lite)" opacity=".72" d="M127 64c39 22 76-4 105-1-45-12-61 12-104-1zM148 118c15-5 58 2 82-11-9 11-63 13-82 11Z"/>
      <path d="M74 90c0 25 212 25 212 0" fill="none" stroke="#ffb885" stroke-width="7"/>
      <path d="M71 89c0 32 218 32 218 0" fill="none" stroke="#ffefd3" stroke-width="1.3"/>
      <circle cx="85" cy="99" r="6" fill="#fff6d6"/>
    </g>
    <circle cx="293" cy="41" r="11" fill="#ffba8c"/><path d="M288 31a11 11 0 0 1 9 20c4-9-1-17-9-20" fill="#e78663"/>
    <path d="M270 102l31-16-22 18-3 8-3-7-8-2z" fill="#fff4db"/>`,
  service: `<path fill="var(--dc-lite)" d="M0 0h360v180H0z"/>
    <path d="M0 2h67l23 49-38 7 7 31-59 9zm140-2h91l-16 42-43 8-3 20-49 12zm127 28 77-4 16 42-55 7zM14 133l53-15 29 62H32zm256-15 71-14 19 66-46 10z" fill="var(--dc-base)" opacity=".21"/>
    <path d="M-8 148Q48 107 89 130t99 9c55-14 64-146 183-110" fill="none" stroke="#91cddc" stroke-width="27"/>
    <g stroke="#fffcf2" fill="none" stroke-linejoin="round">
      <path d="M20-8l46 120 23 82M-5 56l171-31 70 24 139-17M83-8l21 59 34 150M208-5 173 84l-3 108M242-8l-16 73 42 130M282-5l43 130 29 61M-4 170l113-36 121-9 145-47" stroke-width="5"/>
      <path d="M-7 108l74-16 73-20 98 13 142-26M136-6l16 51 6 53 61 7 17 79" stroke-width="9"/>
    </g>
    <path d="M55 126l28-9 20-36 44-12 39 8 29 54 59-21 24-46" fill="none" stroke="var(--dc-base)" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>
    <g stroke="var(--dc-base)" fill="white" stroke-width="3"><circle cx="55" cy="126" r="6"/><circle cx="298" cy="64" r="6"/></g>
    <ellipse cx="180" cy="130" rx="22" ry="6" fill="var(--dc-deep)" opacity=".2"/>
    <path d="M180 132c-2-6-41-34-41-66a41 41 0 1 1 82 0c0 32-39 60-41 66Z" fill="var(--dc-base)" stroke="#fffdf5" stroke-width="4"/>
    <g stroke="#fffdf5" stroke-width="3.2" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="163" cy="72" r="10"/><circle cx="197" cy="72" r="10"/>
      <path d="M163 72l9-15h18l-9 15h-18zm18 0-12-21h-4m3 0h7m22 21-11-26h8v4"/>
    </g>
    <g fill="#ffaf5d" stroke="#fff" stroke-width="1.5"><circle cx="97" cy="44" r="5"/><circle cx="235" cy="108" r="5"/><circle cx="245" cy="77" r="4"/></g>`,
  article: `<path fill="var(--dc-lite)" d="M0 0h360v180H0z"/>
    <circle cx="205" cy="66" r="45" fill="#f69b61"/>
    <path d="M0 95Q46 65 88 77t80 9 110-18q44-16 82-3v65H0Z" fill="var(--dc-base)" opacity=".32"/>
    <path d="M0 79Q26 94 49 89t69 8 89 2q48-12 86-13t67 7v44H0Z" fill="var(--dc-base)" opacity=".64"/>
    <path fill="#487a74" d="M0 102h360v78H0z"/>
    <path fill="#85a699" d="M0 107h182l-96 4 49 3 104-2-61 4 88 3-78 7 38 4-81 1 61 6-101 2 69 6-174 6z"/>
    <path fill="#ebbe85" d="M175 103h73l-59 3 69 3-76 3 47 2-38 5 33 1-44 4 50 3-38 3 23 4-46 2 29 5-59 2 51-13 16-13-39-2 33-6z"/>
    <path stroke="#293f41" stroke-width="2.4" fill="none" d="M182 103l-1 27 9 18m-20-45 1 24-7 17"/>
    <path fill="#fff9e9" d="M123 110c19-8 23-24 52-23 7 0 17-3 19-11 4-11-11-15-9-30 1-10 12-15 22-8 6 5 2 12-3 12s-10-4-12 0c-2 5 19 15 17 35-4 30-30 33-53 26z"/>
    <path fill="#dbe3cf" d="M120 112q29-23 64-22-18 13-64 22m14-1 53-14q-22 20-53 14"/>
    <path fill="#e4a449" d="M208 42l35 4-35 2z"/><circle cx="204" cy="42" r="1.9" fill="#223b40"/>
    <path fill="none" stroke="#344f4a" stroke-width="1.7" d="M78 36q6-4 14 3 2-8 11-10m-45 21q3-3 9 0 4-8 14-7m180-7q8-5 14 3 3-9 14-9"/>
    <path fill="#214d49" d="M0 123q52 3 85 36l-2-36 9 35 19-29-7 32 31-16-17 20 73 15H0zm360-4q-39-3-71 24l-5-34-4 35-9-18-2 21-31-14 18 18-50 20-14 9h168z"/>
    <g stroke="#214d49" stroke-width="2" fill="none"><path d="M45 149 29 86m22 60-1-51m247 54 15-70m-9 69 28-47"/></g>
    <path d="M28 85l-3-11m24 21-1-10m264-6 4-13m15 35 6-12" stroke="#79553c" stroke-width="5" stroke-linecap="round"/>`,
}

function artwork(template) {
  return `<svg class="dsn-art" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${illustrations[template]}</svg>`
}

function pretty(card) {
  return JSON.stringify(card, null, 2)
}

function control(action, html, attrs = '', classes = '') {
  return `<button type="button" data-des="${action}" class="${classes}" ${attrs}>${html}</button>`
}

function samples(id) {
  return `<div class="dsn-samples" role="group" aria-label="选择业务卡片">${ids.map(key => {
    const preset = presets[key]
    return control('sample', `<span class="dsn-mini" data-palette="${preset.palette}">${artwork(preset.template)}</span>
      <span>${preset.name}<small>${key}</small></span>`, `aria-pressed="${key === id}" data-value="${key}"`)
  }).join('')}</div>`
}

function livePreview(id, card, phase, esc, icon, animate = true) {
  const preset = presetFor(id)
  const frame = cardFrame(id, card, phase)
  const stateButtons = preset.states.map((state, index) =>
    control('state', state.name, `data-value="${index}" aria-pressed="${phase === index}"`)).join('')
  return `<div class="dsn-preview-bar"><div class="pg-seg" role="group" aria-label="预览状态">${stateButtons}</div>
      ${control('replay', icon('refresh', 15), 'aria-label="重播动效" title="重播动效"', 'pg-btn pg-ico')}
    </div>
    <div class="dsn-stage">
      <article class="dsn-card" data-template="${frame.template}" data-layout="${frame.layout}" data-palette="${frame.palette}" data-motion="${animate ? frame.motion : 'none'}" data-radius="${frame.radius}" data-duration="${frame.duration}">
        <div class="dsn-image">${artwork(frame.template)}</div>
        <div class="dsn-copy">
          <div class="dsn-caption">${esc(frame.badge)}</div>
          <h3>${esc(frame.title)}</h3><p>${esc(frame.subtitle)}</p>
          ${control('tap', esc(frame.button) + icon('chevron', 14), '', 'dsn-cta')}
        </div>
      </article>
    </div>
    <p class="dsn-hint">${icon('phone', 14)} 负一屏预览 · 点按按钮模拟「${preset.states[frame.next].name}」</p>`
}

function selection(key, card) {
  return `<label class="dsn-field">${fieldNames[key]}
    <select class="pg-input" data-des="${key}">${Object.entries(labels[key]).map(([value, label]) =>
      `<option value="${value}" ${String(card[key]) === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`
}

function propertyControls(view) {
  const { id, doc, card, historical, esc, icon } = view
  const template = presetFor(id)
  const request = editCard(id, card, template.example)
  const suggestion = pretty(request) === pretty(card) ? '配色改成' + (card.palette === 'pine' ? '靛蓝' : '松绿') : template.example
  return `<fieldset class="dsn-fields" ${historical ? 'disabled' : ''}>
    <div class="dsn-line"><span>布局</span>
      <div class="pg-seg" role="group" aria-label="卡片布局">
        ${Object.entries(labels.layout).map(([value, label]) =>
          control('layout', label, `data-value="${value}" aria-pressed="${card.layout === value}"`)).join('')}
      </div>
    </div>
    <div class="dsn-line"><span>配色</span>
      <div class="dsn-swatches" role="group" aria-label="卡片配色">
        ${Object.entries(labels.palette).map(([value, label]) =>
          control('palette', `<i data-palette="${value}"></i>${label}`, `data-value="${value}" aria-pressed="${card.palette === value}"`)).join('')}
      </div>
    </div>
    ${Object.keys(maxText).map(key => `<label class="dsn-line">
      <span>${fieldNames[key]}</span><input class="pg-input" data-des="${key}" autocomplete="off" maxlength="${maxText[key]}" value="${esc((!historical && doc.invalidText?.[key] !== undefined) ? doc.invalidText[key] : card[key])}">
    </label>`).join('')}
    <div class="dsn-grid">${selection('radius', card)}${selection('motion', card)}${selection('duration', card)}</div>
  </fieldset>
  ${historical ? '' : `<form class="dsn-command" data-des-form="instruction">
    <div class="dsn-label">${icon('spark', 15)}<strong>本地指令</strong><span>按规则替换，未调用 AI 模型</span></div>
    <div class="dsn-command-row"><input class="pg-input" data-des="prompt" name="prompt" required maxlength="100" autocomplete="off" aria-label="本地修改指令" placeholder="例如，动效改成渐显" value="${esc(doc.prompt ?? '')}">
      <button type="submit" class="pg-btn" data-des="run">应用</button></div>
    ${control('suggest', suggestion, '', 'dsn-suggest')}
  </form>`}`
}

function jsonControls(view, exporting) {
  const { historical, doc, card, esc, icon } = view
  const readOnly = historical || exporting
  return `<div class="dsn-json">
    <p>${exporting ? '只读 JSON，可全选后复制到本地。' : historical ? '已保存版本只读。切回草稿后可以编辑。' : '修改固定字段后校验并应用。模板、图片和交互均由本地提供。'}</p>
    <textarea spellcheck="false" autocomplete="off" data-des="${exporting ? 'output' : 'source'}" aria-label="${exporting ? '导出数据' : '卡片 JSON DSL'}" ${readOnly ? 'readonly' : ''}>${esc(readOnly ? pretty(card) : doc.source ?? pretty(card))}</textarea>
    <div class="pg-row pg-wrap">
      ${readOnly ? control('select', icon('copy', 14) + '全选 JSON', '', 'pg-btn') :
        control('reset', '还原', '', 'pg-btn quiet') + '<span class="pg-grow"></span>' +
        control('validate', '校验', '', 'pg-btn') + control('apply', '应用到卡片', '', 'pg-btn primary')}
    </div>
  </div>`
}

function panel(view) {
  const { doc, historical, card } = view
  const pane = doc.pane
  return `<aside class="dsn-panel">
    <div class="dsn-tabs" role="group" aria-label="卡片编辑方式">
      ${[['attributes', '属性'], ['dsl', 'JSON DSL'], ['export', '导出']].map(([key, title]) =>
        control(key, title, `aria-pressed="${pane === key}"`)).join('')}
    </div>
    ${historical ? `<div class="dsn-history"><strong>正在查看 v${doc.version}</strong>${control('back', '返回编辑', '', 'pg-btn quiet')}
      ${pretty(card) !== pretty(doc.card) ? control('restore', '用此版替换草稿', '', 'pg-btn') : ''}</div>` : ''}
    ${pane === 'attributes' ? propertyControls(view) : jsonControls(view, pane === 'export')}
    <div class="dsn-status" data-des-status role="status"></div>
  </aside>`
}

function readView(ctx, ui) {
  const id = ui.id
  const initial = initialCard(id)
  const all = ctx.state.designer ??= {}
  const project = all[id] ??= { versions: appendCardVersion(id, [], initial) }
  const { versions } = project
  if (!Array.isArray(versions) || !versions.length || versions.some((entry, i) => entry?.version !== i + 1)) {
    throw new Error('本地卡片版本有缺失，已停止编辑并保留原记录。')
  }
  const current = validateCard(id, versions.at(-1).dsl)
  const drafts = ui.drafts ??= {}
  const doc = drafts[id] ??= { card: current, phase: 0, pane: 'attributes' }
  const historical = Boolean(doc.version)
  const card = historical ? validateCard(id, versions[doc.version - 1]?.dsl) : validateCard(id, doc.card)
  return { id, project, versions, doc, current, historical, card, icon: ctx.icon, esc: value => ctx.esc(String(value)) }
}

function toolbar(view, items) {
  const { id, versions, historical, doc, icon, esc } = view
  return `<div class="dsn-toolbar">
    <label class="dsn-current">${icon('layers', 17)}
      <select data-des="issue" aria-label="选择需求">${ids.map(key => {
        const name = items.find(item => item.id === key)?.title ?? presets[key].name
        return `<option value="${key}" ${id === key ? 'selected' : ''}>${key}　${esc(name)}</option>`
      }).join('')}</select>
    </label>
    <select class="pg-input" data-des="version" aria-label="卡片版本">
      <option value="draft" ${historical ? '' : 'selected'}>当前设计</option>
      ${versions.slice().reverse().map(entry => `<option value="${entry.version}" ${doc.version === entry.version ? 'selected' : ''}>v${entry.version} · 已保存</option>`).join('')}
    </select>
    ${control('chat', icon('chat', 15) + '交给 DSH 起草', 'title="只准备草稿，由你决定是否发送"', 'pg-btn')}
    ${control('save', icon('check', 15) + '保存 v' + (versions.length + 1), '', 'pg-btn primary')}
  </div>`
}

/**
 * Render the studio's card editor. Drafts stay in UI memory until the user saves a version.
 * @param {HTMLElement} host Empty PaymentGo child page.
 * @param {object} ctx Shared PaymentGo navigation, persistence and rendering helpers.
 */
export function renderDesigner(host, ctx) {
  const ui = ctx.ui.designer ??= {}
  ui.id ??= 'PG-251'
  const choose = id => {
    if (!ids.includes(id)) return
    ui.id = id
    ctx.render()
  }
  let view
  try {
    view = readView(ctx, ui)
  } catch (error) {
    host.innerHTML = `<div class="pg-card dsn-root"><div class="dsn-error" role="alert">${ctx.esc(error.message)}</div>${samples(ui.id)}</div>`
    host.firstElementChild.onclick = event => choose(event.target.closest('[data-des="sample"]')?.dataset.value)
    return
  }
  const { id, doc, historical, project, versions, esc, icon } = view
  const template = presetFor(id)
  host.innerHTML = `<section class="pg-card dsn-root" aria-label="AI 卡片设计">
    ${toolbar(view, ctx.state.items)}
    <div class="dsn-work">
      <div class="dsn-canvas">
        <div class="dsn-preview" data-des-preview>${livePreview(id, view.card, doc.phase, esc, icon)}</div>
        ${samples(id)}
      </div>
      ${panel(view)}
    </div>
  </section>`
  const root = host.firstElementChild
  const find = action => root.querySelector(`[data-des="${action}"]`)
  const active = () => root.isConnected !== false && host.firstElementChild === root && ui.id === id && ctx.ui.designer === ui
  const pending = () => Boolean(doc.invalidText) || doc.source !== undefined
  const dirty = () => pretty(doc.card) !== pretty(view.current)
  const renderPreview = (animate = true) => {
    root.querySelector('[data-des-preview]').innerHTML = livePreview(id, view.card, doc.phase, esc, icon, animate)
  }
  const sync = () => {
    find('save').disabled = historical || pending() || !dirty()
    find('version').disabled = pending()
    find('chat').disabled = pending()
    find('version').options[0].textContent = dirty() ? '未保存草稿' : '当前设计 · v' + versions.length
    for (const name of ['attributes', 'dsl', 'export']) find(name).disabled = pending() && doc.pane !== name
    if (doc.pane === 'attributes' && !historical) {
      for (const button of root.querySelectorAll('[data-des="layout"],[data-des="palette"],[data-des="radius"],[data-des="duration"],[data-des="motion"],[data-des="suggest"],[data-des="run"]')) {
        button.disabled = Boolean(doc.invalidText)
      }
    }
    const status = root.querySelector('[data-des-status]')
    status.dataset.kind = doc.error ? 'error' : 'normal'
    status.textContent = doc.error || doc.notice || (pending() ? 'JSON 已改动，应用或还原后可保存和导出。' :
      historical ? '查看历史版本不会改动当前草稿。' : dirty() ? '当前修改尚未保存。' : '版本仅保存在本地工作区。')
  }
  const clearNotice = () => { doc.error = ''; doc.notice = '' }
  const acceptEdit = (card, notice = '') => {
    doc.card = card
    doc.phase = 0
    delete doc.source
    delete doc.invalidText
    doc.error = ''
    doc.notice = notice
    ctx.render()
  }
  const runCommand = command => {
    if (historical || pending()) return
    let card
    try {
      card = editCard(id, doc.card, command)
    } catch (error) {
      doc.error = error.message
      sync()
      return
    }
    doc.prompt = ''
    acceptEdit(card, '已按本地规则更新卡片。')
  }
  const applySource = apply => {
    if (historical || doc.pane !== 'dsl') return
    let next
    try {
      next = parseCardDsl(id, find('source').value)
    } catch (error) {
      doc.error = error.message
      sync()
      return
    }
    if (apply) {
      doc.pane = 'attributes'
      acceptEdit(next, '已校验并应用 JSON。')
    } else {
      doc.error = ''
      doc.notice = pending() ? '校验通过。应用后更新预览。' : '校验通过，内容与当前卡片一致。'
      sync()
    }
  }
  sync()

  root.oninput = event => {
    if (!active() || historical) return
    const { value, dataset } = event.target
    const key = dataset.des
    if (key === 'prompt') {
      doc.prompt = value
      return
    }
    if (key === 'source') {
      clearNotice()
      if (value === pretty(doc.card)) delete doc.source
      else doc.source = value
      sync()
      return
    }
    if (!Object.hasOwn(maxText, key)) return
    clearNotice()
    const text = Object.fromEntries(Object.keys(maxText).map(field => [field, find(field).value]))
    let next
    try {
      next = validateCard(id, { ...doc.card, ...text })
    } catch (error) {
      doc.invalidText = text
      doc.error = error.message
      sync()
      return
    }
    delete doc.invalidText
    view.card = doc.card = next
    doc.phase = 0
    renderPreview(false)
    sync()
  }

  root.onchange = event => {
    if (!active()) return
    const { value, dataset } = event.target
    const key = dataset.des
    if (key === 'issue') return choose(value)
    if (pending()) return
    if (key === 'version') {
      clearNotice()
      doc.version = value === 'draft' ? undefined : Number(value)
      doc.phase = 0
      ctx.render()
    } else if (!historical && ['radius', 'duration', 'motion'].includes(key)) {
      acceptEdit(validateCard(id, { ...doc.card, [key]: key === 'motion' ? value : Number(value) }))
    }
  }

  root.onsubmit = event => {
    event.preventDefault()
    if (active() && event.target.dataset.desForm === 'instruction') runCommand(find('prompt').value)
  }

  root.onclick = event => {
    const button = event.target.closest('button[data-des]')
    if (!active() || !button || button.disabled || button.type === 'submit') return
    const { des, value } = button.dataset
    if (des === 'sample') return choose(value)
    if (des === 'state' || des === 'tap' || des === 'replay') {
      if (des === 'state') doc.phase = Number(value)
      if (des === 'tap') doc.phase = template.states[doc.phase].next
      renderPreview()
      return
    }
    if (des === 'validate' || des === 'apply') return applySource(des === 'apply')
    if (des === 'reset') {
      delete doc.source
      clearNotice()
      ctx.render()
      return
    }
    if (pending()) return
    switch (des) {
      case 'attributes':
      case 'dsl':
      case 'export':
        doc.pane = des
        clearNotice()
        return ctx.render()
      case 'select': {
        const output = find('output') ?? find('source')
        output.focus()
        output.select()
        return
      }
      case 'chat':
        return ctx.chat(id, `请为 ${id} 的负一屏${template.name}卡片起草设计建议，核对版式、文案、交互状态与减弱动态效果。以下为本地卡片数据。\n${pretty(view.card)}`)
      case 'back':
        doc.version = undefined
        doc.phase = 0
        clearNotice()
        return ctx.render()
      case 'restore':
        doc.version = undefined
        doc.pane = 'attributes'
        return acceptEdit({ ...view.card }, '已将历史版本载入草稿，原版本仍然保留。')
    }
    if (historical) return
    switch (des) {
      case 'suggest': return runCommand(button.textContent)
      case 'layout':
      case 'palette': return acceptEdit(validateCard(id, { ...doc.card, [des]: value }))
      case 'save': {
        const next = appendCardVersion(id, project.versions, doc.card)
        if (next === project.versions) return
        project.versions = next
        clearNotice()
        ctx.save()
        ctx.render()
        ctx.toast(`${id} 卡片 v${next.length} 已保存在本地`)
        return
      }
    }
  }
}
