/** Local prototype revisions, review invitations and development handoffs. */
const scenes = [
  { id: 'idle', name: '未预约', label: '立即预约', rule: '点按后变为已预约，给出开服提醒。' },
  { id: 'reserved', name: '已预约', label: '已预约', rule: '展示提醒信息，允许取消预约。' },
  { id: 'released', name: '已上线', label: '立即下载', rule: '首发后展示下载入口，替换预约按钮。' },
]
const people = {
  review: ['周岚 · 交互设计', '陆遥 · 产品经理'],
  delegate: ['陈屿 · 研发负责人', '沈青 · 研发负责人'],
}
const statusLabels = {
  pending: '等待回应', withdrawn: '已撤回', returned: '已退回', accepted: '已接收', reviewed: '已评审',
}
const starter = {
  title: '逐星山谷', blurb: '穿过极光，点亮沉睡的星图。',
  ...Object.fromEntries(scenes.map(scene => [scene.id, scene.label])),
}
const fields = { title: '游戏名称', blurb: '推荐语', idle: '未预约按钮', reserved: '已预约按钮', released: '上线按钮' }
const limits = { title: 12, blurb: 32, idle: 10, reserved: 10, released: 10 }

function createProject() {
  return { bound: true, versions: [{ version: 1, copy: { ...starter } }], prds: {}, edits: [] }
}

function nextIssueId(items) {
  const ids = items.map(item => /^PG-(\d+)$/.exec(item.id)).filter(Boolean).map(match => Number(match[1]))
  let index = Math.max(250, ...ids) + 1
  while (items.some(item => item.id === 'PG-' + index)) index++
  return 'PG-' + index
}

function createPrd(item, revision) {
  const { copy, version } = revision
  return {
    version, title: item.title, summary: item.summary, game: copy.title, blurb: copy.blurb,
    states: scenes.map(scene => ({ name: scene.name, button: copy[scene.id], rule: scene.rule })),
    criteria: item.criteria?.length ? [...item.criteria] : [
      '三种状态分别展示对应文案。', '预约和取消操作只生效一次。', '上线后不再出现预约入口。',
    ],
  }
}

// The local demo only handles explicit copy changes. Free-form requests stay with DSH.
function parseEdit(input, mode) {
  const pattern = /^(?:请|麻烦)?(?:帮我)?(?:把|将)?\s*(游戏名称|游戏名|标题|推荐语|副标题|简介|描述|文案|未预约按钮|已预约按钮|预约按钮|下载按钮|上线按钮|按钮文字|按钮文案|按钮|主按钮|CTA)?\s*(?:的?文案|的?文字)?\s*(?:修改为|改成|改为|换成|换为|设为|写成|改一下为|[：:])\s*(.+)$/i
  const match = pattern.exec(input.trim())
  if (!match) return null
  const key = {
    游戏名称: 'title', 游戏名: 'title', 标题: 'title', 副标题: 'blurb', 简介: 'blurb', 描述: 'blurb',
    推荐语: 'blurb', 文案: 'blurb', 未预约按钮: 'idle', 预约按钮: 'idle', 已预约按钮: 'reserved',
    下载按钮: 'released', 上线按钮: 'released',
  }[match[1]] ?? mode
  const quoted = /^[“「『"'](.+)[”」』"'][。！!]?$/u.exec(match[2])
  return { key, value: (quoted?.[1] ?? match[2]).trim() }
}

// Authored landscape. Distinct SVG ids keep two mounted workspaces independent.
let artworkNumber = 0
function landscape() {
  const key = 'std-sky-' + (++artworkNumber)
  return `<svg class="std-landscape" viewBox="0 0 280 224" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${key}-sky" x2="0" y2="1">
        <stop stop-color="#111c48"/><stop offset=".38" stop-color="#354c89"/>
        <stop offset=".67" stop-color="#97cad4"/><stop offset=".84" stop-color="#f4bc94"/><stop offset="1" stop-color="#ed987d"/>
      </linearGradient>
      <radialGradient id="${key}-light">
        <stop stop-color="#ffe297" stop-opacity=".8"/><stop offset="1" stop-color="#ffd197" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${key}-water" x2=".08" y2="1">
        <stop stop-color="#ffc792"/><stop offset=".14" stop-color="#8ac2d4"/><stop offset="1" stop-color="#294378"/>
      </linearGradient>
      <linearGradient id="${key}-trail" x2="1" y2="0">
        <stop stop-color="#d4fcff" stop-opacity="0"/><stop offset=".55" stop-color="#c0faf9" stop-opacity=".36"/><stop offset="1" stop-color="#dffaff"/>
      </linearGradient>
    </defs>
    <path fill="url(#${key}-sky)" d="M0 0h280v224H0z"/>
    <circle cx="189" cy="146" r="100" fill="url(#${key}-light)"/>
    <g fill="none" stroke="url(#${key}-trail)">
      <path d="M-24 186Q41 24 227 27" stroke-width=".85"/>
      <path d="M-32 177Q67 -8 292 17" stroke-width=".5"/>
      <path d="M-44 204Q33 21 203 35" stroke-width="1.4"/>
      <path d="M-54 156Q4 32 169 -4" stroke-width=".5"/>
      <path d="M44 195Q97 61 297 65" stroke-width=".75"/>
      <path d="M69 181Q122 78 318 69" stroke-width=".55"/>
    </g>
    <g fill="#efffff">
      <path d="M204 29l1.7 4.6L212 35l-6.3 1.7L204 43l-1.6-6.3L196 35l6.4-1.4z"/>
      <path d="M69 58l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM222 94l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
      ${Array.from({ length: 74 }, (_, i) => `<circle cx="${(17 + i * 79) % 279}" cy="${(3 + i * i * 7 + i * 37) % 135}" r="${i % 7 === 0 ? 1 : .55}" opacity="${.45 + (i % 6) / 11}"/>`).join('')}
    </g>
    <circle cx="183" cy="118" r="31" fill="#ffe8b4" opacity=".19"/>
    <circle cx="183" cy="118" r="24.5" fill="#fff2c7"/>
    <path fill="#fff4d1" opacity=".75" d="M115 128q23-3 32-2l12-3 41 1-22 2-6 2zm78-16 17-2 17-3 30 1-23 2-17 2z"/>
    <path fill="#8387ab" d="M0 121l36-8 49 22 18-2 14 6 15-5 29 9 15-6 8 1 15-7 7 3 19-8 8-2 23-15 24 2v63H0z"/>
    <path fill="#446c94" d="M0 99l29 10 10 16 9 2 17 15 18 3 20 11 14-5 7 3 20-8 17 5 7-2 24 9 24-14 28-6 36-31v67H0z"/>
    <path fill="#284d72" d="M0 122l29 6 32 21 27 6 14 7 14-1 26 7H0zm280 2-30 18-20 7-8 9-8 1-24 9h90z"/>
    <path fill="url(#${key}-water)" d="M0 168h280v56H0z"/>
    <path fill="#ffedc9" d="M160 169h41l-25 2 19 2-31 1 15 2-24 2h45l-11 2-25 1 23 1-18 2 17 2h-28l23 3-13 2 20 2-27 1 19 3-10 1 14 2-27 5 24-1-15 4 21 1-23 4 6 2-17 3 25 2-13 4h12l23-14-21-2 20-3-17-1 4-3-10-1 19-2-17-2 11-4-8-1 13-4-13-2 29-4-21-1 15-4-17-1z" opacity=".65"/>
    <path fill="#f6e2be" d="M118 175h31l-12 1zm-17 7h43l-19 1zm105-4h27l-7 1zm-87 20h21l-4 1zm76-7h27l-8 1z"/>
    <path fill="#1a3653" d="M0 128l26 5 14 24 9 1 8 10 27 2 15 9 18 2-24 7-47 3L0 202zm280 23-21 5-7 12-8 4-21 5-22 8 45-3 34 4z"/>
    <path fill="#101f40" d="M0 172l22 5 10 8 23 1 24-4 5 6 16 2 16 6 9 9 19 7 5 12H0zm280 8-31 7-9 7-13 2-15 8-7 9-27 11h102z"/>
    <g fill="#10203d">
      <path d="M68 190l4-31h8l4 31zm2-28v-3h13v3zm1-10 5-6 6 6zm2 1h7v5h-7z"/>
      <path d="M0 161l10 7 4-28 5 20 4-6 5 23 6-15 5 25H0zm280-17-5 33-4-7-4 20-6-32-8 37-5-12-3 24h35z"/>
    </g>
    <path fill="#ffda90" d="M73 153h7v5h-7zM75 168h2v5h-2z"/>
    <path fill="#ffebb1" opacity=".23" d="M80 154l65-10-5 12-60 1z"/>
  </svg>`
}

function phone(copy, mode, downloaded, esc, icon) {
  const reserved = mode === 'reserved'
  const released = mode === 'released'
  const hint = reserved ? '开服时将提醒你' : released ? '今日已开服' : '12 月 28 日 10:00 开服'
  return `<div class="std-phone" data-std-screen="${mode}">
    <div class="std-display">
      <div class="std-system" aria-hidden="true"><span>9:41</span><i></i>
        <svg viewBox="0 0 57 12" width="53" height="12" fill="currentColor">
          <path d="M0 7h3v4H0zm4-2h3v6H4zm4-2h3v8H8zm4-2h3v10h-3zM19 4q7-7 14 0l-1.4 1.4q-5.6-5.6-11.2 0zm2.8 2.8q4.2-4.2 8.4 0l-1.4 1.4q-2.8-2.8-5.6 0zM24.6 9.6q1.4-1.4 2.8 0L26 11z"/>
          <rect x="37" y="1" width="17" height="10" rx="2" fill="none" stroke="currentColor"/><rect x="39" y="3" width="13" height="6" rx="1"/><path d="M55 4h2v4h-2z"/>
        </svg>
      </div>
      <div class="std-mobile-head">今日推荐 <span>游戏精选</span></div>
      <div class="std-feature">
        ${landscape()}
        <span class="std-first">${released ? '今日首发' : '首发预约'}</span>
        <div class="std-copy">
          <h3 data-std-copy="title">${esc(copy.title)}</h3>
          <p data-std-copy="blurb">${esc(copy.blurb)}</p>
          <div class="std-call">
            <div class="std-tagline">${icon(reserved ? 'check' : 'clock', 13)}${hint}</div>
            <button type="button" class="std-cta" data-std="cta" ${downloaded && released ? 'disabled' : ''}>
              ${reserved ? icon('check', 14) : ''}<span data-std-copy="button">${downloaded && released ? '已模拟下载' : esc(copy[mode])}</span>
            </button>
          </div>
        </div>
      </div>
      <div class="std-mobile-pager" aria-hidden="true"><b></b><i></i><i></i></div>
      <div class="std-home" aria-hidden="true"></div>
    </div>
  </div>`
}

function action(key, label, style = '', attrs = '') {
  return `<button type="button" class="pg-btn ${style}" data-std="${key}" ${attrs}>${label}</button>`
}

function newIssue(esc, ui) {
  return `<form class="std-create" data-std-form="create">
    <div><h3>新建产品需求</h3><p>创建后可在统一看板继续推进。</p></div>
    <label>需求名称<input class="pg-input" required autofocus name="title" maxlength="50" data-std="title" value="${esc(ui.newTitle ?? '')}" placeholder="例如，首发游戏开服提醒"></label>
    <label>业务方向<input class="pg-input" name="business" maxlength="24" placeholder="游戏推荐" value="${esc(ui.newBusiness ?? '')}"></label>
    <label>需求描述<textarea class="pg-input" name="summary" rows="3" maxlength="300" placeholder="希望为谁解决什么问题？">${esc(ui.newSummary ?? '')}</textarea></label>
    <label class="std-tick"><input type="checkbox" name="template" ${ui.newTemplate ? 'checked' : ''}>绑定「游戏首发卡片」原型模板</label>
    <div class="std-actions">${action('cancel-new', '取消')}<button class="pg-btn primary" data-std="create" type="submit">创建并加入看板</button></div>
  </form>`
}

function versionPicker(view) {
  const { esc, project, draft, revision, locked } = view
  return `<label class="std-version">${view.icon('layers', 15)}
    <select data-std="version" aria-label="原型版本" ${locked ? 'disabled' : ''}>
      ${project.draft ? `<option value="draft" ${draft ? 'selected' : ''}>草稿</option>` : ''}
      ${project.versions.slice().reverse().map(entry => `<option value="${esc(entry.version)}" ${!draft && revision === entry ? 'selected' : ''}>v${esc(entry.version)}</option>`).join('')}
    </select>
  </label>`
}

function preview(view) {
  const { mode, copy, ui, esc, icon } = view
  const hint = mode === 'released' ? (ui.downloaded ? '已完成模拟下载，不会下载文件' : '点按按钮模拟下载') : mode === 'reserved' ? '再次点按按钮可取消预约' : '点按手机内的按钮体验预约'
  return `<section class="std-bed" aria-label="原型预览">
    <div class="std-bed-top">
      <div class="std-modes" role="group" aria-label="卡片状态">
        ${scenes.map(scene => action('mode', scene.name, 'std-mode', `data-value="${scene.id}" aria-pressed="${mode === scene.id}"`)).join('')}
      </div>
      ${versionPicker(view)}
    </div>
    <div class="std-device">${phone(copy, mode, ui.downloaded, esc, icon)}</div>
    <div class="std-hint" aria-live="polite">${icon('phone', 14)}${hint}</div>
  </section>`
}

function editor(view) {
  const { ui, mode, copy, revision, project, draft, current, esc, icon } = view
  const lastEdit = project.edits.at(-1)
  const suggestion = copy.idle === '开服提醒我' ? '预约按钮改成「立即预约」' : '预约按钮改成「开服提醒我」'
  const readOnly = !draft && (revision !== current || project.draft)
  const version = esc(revision.version)
  if (readOnly) {
    return `<div class="std-content">
      <div class="std-intro">${icon('layers', 18)}<strong>已保存的原型 v${version}</strong></div>
      <p>此版本只读。切换状态可检查当时的卡片文案。</p>
      <div class="std-diff">${Object.entries(fields).map(([key, title]) =>
        `<div><span>${title}</span><b>${esc(copy[key])}</b></div>`).join('')}</div>
      <div class="std-actions">${action('prd', '查看或生成 PRD')}${action('latest', project.draft ? '继续编辑草稿' : '回到最新版本', 'primary')}</div>
    </div>`
  }
  return `<div class="std-content">
    <div class="std-intro">${icon('spark', 17)}<strong>调整首发卡片</strong><span class="std-local">本地演练</span></div>
    <div class="std-exchange" aria-live="polite">
      ${lastEdit ? `<div class="std-speech">${esc(lastEdit.request)}</div>
        <p>${esc(lastEdit.reply)}</p>` :
        `<div class="std-speech">设计一张首发卡片，能预约，也能在上线后下载。</div>
        <p>已准备好三个状态。直接点按手机里的按钮，或在上方切换状态查看效果。</p>`}
      ${project.edits.length > 1 ? `<details class="std-past"><summary>之前的修改 · ${esc(project.edits.length - 1)}</summary>
        ${project.edits.slice(0, -1).reverse().map(edit => `<p>${esc(edit.request)}<br>${esc(edit.reply)}</p>`).join('')}</details>` : ''}
    </div>
    <div class="std-compose">
      <div class="std-suggestions">${action('suggest', icon('spark', 13) + suggestion, 'std-suggest')}</div>
      <form data-std-form="prompt" class="std-prompt">
        <input data-std="prompt" name="prompt" aria-label="本地修改指令" maxlength="100" value="${esc(ui.prompt ?? '')}" placeholder="例如，标题改成「飞越星河」" required>
        <button class="pg-btn primary" type="submit" aria-label="应用本地修改" data-std="apply">${icon('send', 15)}</button>
      </form>
      ${ui.error ? `<p class="std-error" role="alert">${esc(ui.error)}</p>` : ''}
      <details class="std-manual" ${ui.direct ? 'open' : ''}>
        <summary>直接修改文案</summary>
        <form data-std-form="copy">
          ${['title', 'blurb', mode].map(key => `<label>${fields[key]}<input class="pg-input" name="${key}" required maxlength="${limits[key]}" value="${esc(copy[key])}"></label>`).join('')}
          <button class="pg-btn" type="submit" data-std="apply-copy">应用到草稿</button>
        </form>
      </details>
    </div>
    <div class="std-bottom">
      <div class="std-footnote">${draft ? '草稿仅保存在本地' : `原型 v${version} 已保存`}${draft ? action('discard', '放弃修改', 'quiet') : ''}</div>
      <div class="std-actions">
        ${action('save', `保存 v${esc(current.version + 1)}`, draft ? 'primary' : '', draft ? '' : 'disabled title="修改后可以保存新版本"')}
        ${action('prd', icon('file', 15) + (project.prds[revision.version] && !draft ? '查看 PRD' : '生成 PRD'), draft ? '' : 'primary', draft ? 'disabled title="请先保存原型"' : '')}
      </div>
    </div>
  </div>`
}

function documentPane(view) {
  const { project, revision, draft, current, icon, esc, ui, card } = view
  const prd = project.prds[revision.version]
  if (draft || !prd) {
    return `<div class="std-content"><div class="std-intro">${icon('file', 17)}<strong>产品需求文档</strong></div>
      <p>${draft ? '还有修改未保存。保存后即可为新版生成文档。' : '将根据当前版本生成卡片文案、状态规则和验收标准。'}</p>
      <div class="std-actions">${draft ? action('save', '保存 v' + esc(current.version + 1), 'primary') : action('prd', '生成 PRD', 'primary')}</div></div>`
  }
  return `<article class="std-content std-prd" data-std-prd="${esc(prd.version)}">
    <div class="std-intro"><strong>${esc(prd.title)}</strong><span class="std-local">PRD v${esc(prd.version)}</span></div>
    <p>${esc(prd.summary)}</p>
    <section><h4>卡片文案</h4><p>${esc(prd.game)}<br>${esc(prd.blurb)}</p></section>
    <section><h4>状态与交互</h4>
      ${prd.states.map(row => `<div class="std-rule"><strong>${esc(row.name)} · ${esc(row.button)}</strong><p>${esc(row.rule)}</p></div>`).join('')}
    </section>
    <section><h4>验收标准</h4><ul>${prd.criteria.map(entry => `<li>${esc(entry)}</li>`).join('')}</ul></section>
    <div class="std-actions">${action('details', '查看需求')}${ui.readingCard && card ? action('return-card', '返回模拟私聊', 'primary') :
      revision === current && !project.draft ? action('start-handoff', '发起交接', 'primary') : action('latest', '回到最新版本', 'primary')}</div>
  </article>`
}

function handoffPicker(view) {
  const { ui, item, current, icon, esc, cards, project } = view
  if (project.draft) return `<div class="std-content">
    <div class="std-intro">${icon('layers', 17)}<strong>先保存本次修改</strong></div>
    <p>交接卡会绑定一个固定版本，之后的修改不会改变附件。</p>
    <div class="std-actions">${action('cancel-choice', '取消')}${action('save', '保存 v' + esc(current.version + 1), 'primary')}</div>
  </div>`
  if (ui.kind === 'review' || ui.kind === 'delegate') {
    const review = ui.kind === 'review'
    const message = `${review ? '请评审' : '请接收开发任务'}「${item.title}」原型 v${current.version}。${review ? '请核对交互和文案。' : '接收后将生成 SE 和 4 条 Story。'}`
    return `<form data-std-form="send" class="std-content">
      <div class="std-intro"><strong>${review ? '邀请评审' : '委托任务'}</strong><span class="std-local">模拟私聊</span></div>
      <label>收件人<select class="pg-input" name="recipient" data-std="person">
        ${people[ui.kind].map(person => `<option ${person === ui.person ? 'selected' : ''}>${esc(person)}</option>`).join('')}
      </select></label>
      <label>私聊内容<textarea class="pg-input" required name="message" rows="4" maxlength="250">${esc(ui.message ?? message)}</textarea></label>
      <div class="std-attachment">${icon('file', 17)}原型 v${esc(current.version)} 和 PRD v${esc(current.version)}</div>
      <p>${project.prds[current.version] ? '' : '确认时会生成本地 PRD。'}仅生成模拟私聊，不会通知真实联系人。</p>
      <div class="std-actions">${action('cancel', '取消')}<button class="pg-btn primary" data-std="confirm" type="submit">确认模拟发送</button></div>
    </form>`
  }
  const assigned = cards.some(card => card.status === 'accepted')
  return `<div class="std-content">
    <div class="std-intro"><strong>原型 v${esc(current.version)} 已保存在本地</strong></div>
    <p>按需邀请其他人参与。每次发送前，你都能检查收件人和消息。</p>
    <div class="std-options">
      ${action('only', icon('check', 18) + '<span><strong>仅保存</strong><small>留在本地，稍后再交接</small></span>')}
      ${action('review', icon('chat', 18) + '<span><strong>邀请评审</strong><small>收集意见，保留当前负责人</small></span>')}
      ${action('delegate', icon('branch', 18) + '<span><strong>委托任务</strong><small>' + (assigned ? '这条需求已被接收' : '接收后模拟生成 SE 和 4 条 Story') + '</small></span>', '', assigned ? 'disabled' : '')}
    </div>
    <div class="std-actions">${cards.length ? action('history', '查看交接记录') : ''}${action('cancel-choice', '取消', 'quiet')}</div>
  </div>`
}

function handoffCard(view) {
  const { cards, card, item, ui, esc, icon, pending } = view
  const receiver = ui.role === 'receiver'
  const waiting = card.status === 'pending'
  const review = card.kind === 'review'
  const returnForm = ui.reply && waiting && receiver
  const member = receiver ? card.to : card.from
  return `<div class="std-content std-inbox">
    <div class="std-intro"><strong>模拟私聊</strong>
      <select class="std-record" data-std="record" aria-label="交接记录">
        ${cards.map(row => `<option value="${esc(row.id)}" ${row === card ? 'selected' : ''}>${esc(row.id)} · ${esc(statusLabels[row.status])}</option>`).join('')}
      </select>
    </div>
    <div class="std-roles" role="group" aria-label="演练角色">
      ${action('sender', '发起人', '', `aria-pressed="${!receiver}"`)}
      ${action('receiver', '受邀方', '', `aria-pressed="${receiver}"`)}
      <span>${esc(member)}</span>
    </div>
    <div class="std-invitation" data-std-card="${esc(card.id)}" data-status="${esc(card.status)}">
      <div class="std-intro"><strong>${review ? '评审邀请' : '任务委托'} · ${esc(item.id)}</strong><span class="std-local">${esc(statusLabels[card.status])}</span></div>
      <p>${esc(card.from)} → ${esc(card.to)}</p>
      ${card.status === 'withdrawn' ? '' : `<div class="std-message">${esc(card.message)}</div>
      <div class="std-attachment">${icon('phone', 15)} 原型 v${esc(card.version)}${action('read-prd', '查看 PRD', 'quiet')}</div>`}
    </div>
    ${card.reason ? `<div><strong>${card.status === 'returned' ? '退回原因' : '评审意见'}</strong><p>${esc(card.reason)}</p></div>` : ''}
    ${card.status === 'withdrawn' ? '<p>该邀请已失效，无法再接收或退回。</p>' : ''}
    ${card.status === 'accepted' ? `<section class="std-result"><strong>${esc(item.se.id)} · 已在本地拆分</strong>
      <ul>${item.stories.map(story => `<li>${esc(story.id)}　${esc(story.title)}</li>`).join('')}</ul><div class="std-actions">${action('details', '在需求中查看')}${receiver?action('execute', card.receiverSessionId?'接收方原会话':'接收方核对交接','primary'):''}</div></section>` : ''}
    ${returnForm ? `<form class="std-reply" data-std-form="reply">
      <label>${ui.reply === 'return' ? '退回原因' : '评审意见'}<textarea class="pg-input" rows="2" required maxlength="200" name="reason">${esc(ui.reason ?? '')}</textarea></label>
      <div class="std-actions">${action('cancel-reply', '取消')}<button class="pg-btn primary" type="submit" data-std="confirm-reply">${ui.reply === 'return' ? '确认退回' : '提交意见'}</button></div>
    </form>` : ''}
    ${waiting && receiver && !returnForm ? `<p>${review ? '评审只记录反馈，不会转交任务。' : '接收会将这条需求转入开发，模拟生成 SE 和 4 条 Story。'}</p>
      <div class="std-actions">${action('return', '退回')}${review ? action('feedback', '填写评审意见', 'primary') : action('accept', '接收任务', 'primary')}</div>` : ''}
    ${waiting && !receiver ? `<div class="std-actions">${action('withdraw', '撤回邀请')}${action('open-receiver', '切换到受邀方', 'primary')}</div>` : ''}
    ${!waiting && !receiver ? `<div class="std-actions">${pending ? action('history', '查看待处理邀请') : action('choose', '发起新交接', 'primary')}</div>` : ''}
  </div>`
}

function workspace(view) {
  const { ui, item, esc, icon, project, tab, pending, card } = view
  const toolbar = `<div class="std-toolbar">
    <label class="std-requirement">${icon('layers', 17)}
      <select data-std="project" aria-label="当前需求">
        ${view.items.map(row => `<option value="${esc(row.id)}" ${row === item ? 'selected' : ''}>${esc(row.id)}　${esc(row.title)}</option>`).join('')}
      </select>
    </label>
    ${action('issue', '需求详情', 'quiet')}
    <div class="std-spacer"></div>
    ${action('new', icon('plus', 15) + '新建需求')}
    ${action('chat', icon('chat', 15) + (item.sessionId ? '继续 DSH 会话' : '打开 DSH 会话'), '', 'title="前往此需求的官方会话，内容由你手动发送"')}
  </div>`
  if (ui.creating) return newIssue(esc, ui)
  if (!project?.bound) return `${toolbar}<section class="std-empty">
    ${icon('phone', 30)}<h3>此需求尚未绑定原型</h3>
    <p>可为这条需求单独创建一份游戏首发卡片，也可以先在 DSH 会话中继续讨论。</p>
    ${action('bind', '绑定首发卡片模板', 'primary')}</section>`
  const pane = tab === 'prd' ? documentPane(view) : tab === 'handoff' ? (card ? handoffCard(view) : handoffPicker(view)) : editor(view)
  return `${toolbar}<div class="std-layout">
    ${tab === 'handoff' && ui.role === 'receiver' && card?.status === 'withdrawn'
      ? `<div class="std-empty">${icon('file', 25)}<p>发起人已撤回这张卡片，附件不可用。</p></div>`
      : preview(view)}
    <section class="std-panel">
      <div class="std-tabs" role="group" aria-label="工坊工具">
        ${[['preview', '原型对话'], ['document', '需求文档'], ['handoff', '设计交接']].map(([key, title]) =>
          action(key, title + (key === 'handoff' && pending ? '<i aria-label="有待处理邀请"></i>' : ''), 'quiet', `aria-pressed="${tab === (key === 'document' ? 'prd' : key)}"`)).join('')}
      </div>
      ${pane}
    </section>
  </div>`
}

function inspect(ctx) {
  const { state, icon } = ctx
  const esc = value => ctx.esc(String(value ?? ''))
  const ui = ctx.ui.studio ??= {}
  const data = state.studio ??= {}
  data.projects ??= {}
  data.cards ??= []
  data.projects['PG-251'] ??= createProject()
  const items = state.items
  const selectedId = ui.id ?? data.cards.find(row => row.id === ui.cardId)?.issueId ?? 'PG-251'
  const item = items.find(row => row.id === selectedId)
  if (!item) return { items, ui, esc }
  const project = data.projects[item.id]
  const tab = ['prd', 'handoff'].includes(ui.tab) ? ui.tab : 'preview'
  const cards = data.cards.filter(row => row.issueId === item.id).reverse()
  const pending = cards.find(row => row.status === 'pending')
  const card = (ui.choosing && !pending) ? null : cards.find(row => row.id === ui.cardId) ?? pending ?? cards[0]
  const locked = tab === 'handoff' || Boolean(tab === 'prd' && ui.readingCard && card)
  const current = project?.versions.at(-1)
  const selected = locked ? card?.version : ui.version
  const revision = project?.versions.find(row => row.version === Number(selected)) ?? current
  const draft = Boolean(project?.draft && (!selected || selected === 'draft'))
  const copy = draft ? project.draft : revision?.copy
  const mode = scenes.some(scene => scene.id === ui.mode) ? ui.mode : 'idle'
  return { ui, data, item, items, esc, icon, project, tab, cards, pending, card, locked, current, revision, draft, copy, mode }
}

function acceptTask(view) {
  const { item, card } = view
  const number = item.id.replace(/^PG-/, '')
  const titles = ['首发卡片展示', '预约与取消', '开服提醒及下载', '状态切换与验收']
  const se = { id: 'SE-' + number, title: item.title }
  const stories = titles.map((title, index) => ({ id: 'ST-' + number + '-' + (index + 1), title, stage: 'build' }))
  Object.assign(item, {
    stage: 'build', owner: card.to.split(' · ')[0], health: 'active', se, stories,
    next: `本地演练已生成 ${se.id} 和 4 条 Story，待研发拆解确认`,
  })
  card.status = 'accepted'
  card.seId = se.id
}

function updateDraft(ctx, view, edits, request) {
  const { current, project, ui, draft, copy, revision } = view
  if (revision !== current || (project.draft && !draft)) return ctx.toast('请先回到当前草稿')
  const changes = Object.entries(edits).filter(([key, value]) => value !== copy[key])
  if (!changes.length) return ctx.toast('文案没有变化')
  for (const [key, value] of changes) {
    if (!value || value.length > limits[key]) return ctx.toast(`${fields[key]}请填写 1 到 ${limits[key]} 个字符`)
    if (scenes.some(scene => scene.id === key)) ui.mode = key
  }
  const updated = { ...copy, ...edits }
  project.draft = Object.keys(fields).some(key => updated[key] !== current.copy[key]) ? updated : null
  const reply = changes.map(([key, value]) => `${fields[key]}已改为「${value}」`).join('，') + '。'
  project.edits.push({ request, reply })
  Object.assign(ui, { prompt: '', error: '', direct: false, downloaded: false, version: project.draft ? 'draft' : current.version })
  ctx.save()
  ctx.render()
}

/**
 * Mount the local studio inside the PaymentGo panel. No messages or files leave the panel.
 * @param {HTMLElement} host Empty panel container.
 * @param {object} ctx PaymentGo session and navigation functions.
 */
export function renderStudio(host, ctx) {
  const view = inspect(ctx)
  const { ui, data, project, item, esc, tab, revision, current, draft, card, mode, copy } = view
  if (!item) {
    host.innerHTML = '<div class="std-empty">找不到该需求，请从看板重新选择。</div>'
    return
  }
  host.innerHTML = `<section class="std-root pg-card">${workspace(view)}</section>`
  const root = host.firstElementChild
  const active = () => host.firstElementChild === root && ctx.ui.studio === ui
  const open = (changes = {}) => {
    Object.assign(ui, changes)
    ctx.render()
  }
  const persist = (changes, text) => {
    ctx.save()
    open(changes)
    if (text) ctx.toast(text)
  }
  const jump = id => {
    ctx.ui.studio = { id }
    ctx.render()
  }
  const latest = () => open({ tab: 'preview', version: project.draft ? 'draft' : current.version, downloaded: false })
  const resetInvite = { kind: '', person: '', message: undefined, reply: '', reason: '', role: 'sender', readingCard: false }
  const waiting = () => data.cards.some(row => row.issueId === item.id && row.status === 'pending')
  const assigned = () => item.se || data.cards.some(row => row.issueId === item.id && row.status === 'accepted')
  const validCard = role => tab === 'handoff' && card?.status === 'pending' &&
    data.cards.includes(card) && card.issueId === item.id && (ui.role ?? 'sender') === role
  const attach = entry => {
    project.prds[entry.version] ??= createPrd(item, entry)
  }

  root.oninput = event => {
    const field = event.target
    const form = field.form?.dataset.stdForm
    if (form === 'prompt') ui.prompt = field.value
    if (form === 'reply') ui.reason = field.value
    if (form === 'send') {
      if (field.name === 'message') ui.message = field.value
      else ui.person = field.value
    }
    if (form === 'create') {
      if (field.name === 'template') ui.newTemplate = field.checked
      if (field.name === 'title') ui.newTitle = field.value
      if (field.name === 'business') ui.newBusiness = field.value
      if (field.name === 'summary') ui.newSummary = field.value
    }
  }

  root.onchange = event => {
    if (!active()) return
    const { dataset, value } = event.target
    if (dataset.std === 'project') return jump(value)
    if (dataset.std === 'version' && !view.locked) {
      return open({ tab: tab === 'handoff' ? 'preview' : tab, version: value === 'draft' ? value : Number(value), downloaded: false, error: '' })
    }
    if (dataset.std === 'record') open({ cardId: value, reply: '', reason: '', downloaded: false })
  }

  root.onsubmit = event => {
    event.preventDefault()
    if (!active()) return
    const form = event.target
    const get = name => form.elements.namedItem(name).value.trim()
    switch (form.dataset.stdForm) {
      case 'create': {
        const title = get('title')
        if (!title) return ctx.toast('请填写需求名称')
        const id = nextIssueId(view.items)
        const bound = form.elements.namedItem('template').checked
        view.items.unshift({
          id, title, business: get('business') || '游戏推荐', version: 'v1.0',
          stage: bound ? 'design' : 'discover', owner: '林然', summary: get('summary') || title,
          health: 'active', next: bound ? '确认首发卡片原型' : '补充需求与验收标准',
          criteria: [], source: '本地', sessionId: '',
        })
        if (bound) data.projects[id] = createProject()
        ctx.save()
        jump(id)
        return ctx.toast(`${id} 已加入统一看板`)
      }
      case 'prompt': {
        const request = get('prompt')
        const edit = parseEdit(request, mode)
        if (!edit) return open({ error: '本地演练支持“标题改成…”“推荐语改成…”和“按钮改成…”。也可以直接修改文案。' })
        return updateDraft(ctx, view, { [edit.key]: edit.value }, request)
      }
      case 'copy': {
        const values = Object.fromEntries(['title', 'blurb', mode].map(key => [key, get(key)]))
        return updateDraft(ctx, view, values, '直接编辑卡片文案')
      }
      case 'send': {
        const to = get('recipient')
        const message = get('message')
        const kind = ui.kind
        if (!people[kind]?.includes(to) || !message) return ctx.toast('请选择受邀人并填写消息')
        if (waiting() || (kind === 'delegate' && assigned())) return ctx.toast('该需求已有待处理邀请或已委托')
        if (project.draft || project.versions.at(-1) !== current) return ctx.toast('原型已修改，请先确认最新版本')
        attach(current)
        const id = 'H-' + (data.cards.length + 1)
        data.cards.push({ id, issueId: item.id, version: current.version, from: item.owner, to, kind, message, status: 'pending' })
        return persist({ ...resetInvite, choosing: false, cardId: id, tab: 'handoff' }, '已生成模拟私聊，仅本地可见')
      }
      case 'reply': {
        if (!validCard('receiver') || !ui.reply) return ctx.toast('该邀请已失效')
        const reason = get('reason')
        if (!reason) return ctx.toast('请填写具体意见')
        card.status = ui.reply === 'return' ? 'returned' : 'reviewed'
        card.reason = reason
        return persist({ reply: '', reason: '' }, statusLabels[card.status])
      }
    }
  }

  root.onclick = event => {
    const button = event.target.closest('button[data-std]')
    if (!active() || !button || button.disabled || button.type === 'submit') return
    const { std, value } = button.dataset
    switch (std) {
      case 'new': return open({ creating: true })
      case 'cancel-new': return open({ creating: false, newTitle: '', newBusiness: '', newSummary: '', newTemplate: false })
      case 'bind':
        if (project?.bound) return
        data.projects[item.id] = createProject()
        if (item.stage === 'discover') {
          item.stage = 'design'
          item.next = '确认首发卡片原型'
        }
        return persist({ tab: 'preview', mode: 'idle', version: 1 }, '已独立绑定原型 v1')
      case 'details':
      case 'issue': return ctx.issue(item.id)
      case 'chat': {
        const context = copy ? `\n首发卡片${draft ? '草稿' : ' v' + revision.version}「${copy.title}」\n${copy.blurb}\n` +
          scenes.map(scene => scene.name + '按钮为「' + copy[scene.id] + '」').join('，') : ''
        return ctx.chat(item.id, `请和我一起完善需求 ${item.id}「${item.title}」。${context}${ui.prompt ? '\n' + ui.prompt : ''}`)
      }
      case 'mode': return open({ mode: value, downloaded: false })
      case 'cta':
        if (mode === 'released') return open({ downloaded: true })
        return open({ mode: mode === 'idle' ? 'reserved' : 'idle' })
      case 'cancel-choice':
      case 'preview': return open({ tab: 'preview', ...resetInvite })
      case 'latest': return latest()
      case 'suggest': {
        const value = copy.idle === '开服提醒我' ? '立即预约' : '开服提醒我'
        return updateDraft(ctx, view, { idle: value }, `预约按钮改成「${value}」`)
      }
      case 'discard':
        if (!draft) return
        project.draft = null
        project.edits.push({ request: '放弃草稿', reply: `已还原至原型 v${current.version}。` })
        return persist({ version: current.version, downloaded: false, error: '' })
      case 'save': {
        if (!draft || !project.draft) return
        const version = current.version + 1
        project.versions.push({ version, copy: { ...project.draft } })
        project.draft = null
        return persist({ version, downloaded: false, error: '' }, `已在本地保存原型 v${version}`)
      }
      case 'document': return open({ tab: 'prd' })
      case 'prd':
        if (draft) return ctx.toast('请先保存草稿')
        attach(revision)
        return persist({ tab: 'prd', version: revision.version })
      case 'read-prd':
        if (!card || card.status === 'withdrawn') return ctx.toast('该邀请已失效')
        return open({ tab: 'prd', version: card.version, readingCard: true })
      case 'return-card': return open({ tab: 'handoff', readingCard: false })
      case 'start-handoff':
      case 'handoff': return open({ tab: 'handoff', choosing: false, ...resetInvite })
      case 'only': return persist({ tab: 'preview', version: current.version, downloaded: false }, '原型已保存在本地，未发送邀请')
      case 'choose': return open({ ...resetInvite, choosing: true, version: current.version })
      case 'cancel': return open({ ...resetInvite, choosing: true })
      case 'history': return open({ ...resetInvite, choosing: false, cardId: undefined })
      case 'delegate':
      case 'review':
        if (waiting() || (std === 'delegate' && assigned())) return ctx.toast('该需求已有待处理邀请或已委托')
        return open({ ...resetInvite, kind: std, choosing: true })
      case 'open-receiver': return open({ role: 'receiver', reply: '', reason: '' })
      case 'execute':
        if (card?.kind !== 'delegate' || card.status !== 'accepted' || ui.role !== 'receiver') return
        if (card.receiverSessionId) return ctx.openDsh(card.receiverSessionId)
        return ctx.go('agent', {id:item.id, assignment:card.id, draft:'核对交接 '+item.id})
      case 'sender':
      case 'receiver': return open({ role: std, reply: '', reason: '' })
      case 'withdraw':
        if (!validCard('sender')) return ctx.toast('该邀请已失效')
        card.status = 'withdrawn'
        return persist({ reply: '' }, '已撤回，旧卡无法再接收')
      case 'return':
      case 'feedback':
        if (!validCard('receiver')) return ctx.toast('该邀请已失效')
        return open({ reply: std })
      case 'cancel-reply': return open({ reply: '', reason: '' })
      case 'accept':
        if (!validCard('receiver') || card.kind !== 'delegate' || assigned()) return ctx.toast('任务已处理或邀请已失效')
        acceptTask(view)
        return persist({ reply: '' }, '已接收，原需求已更新')
    }
  }
}
