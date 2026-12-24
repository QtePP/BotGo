import { acceptsSummary, axes, counterexample, inspection, reviewExperience } from './experience.mjs'

/** Local examples. Only these synthetic executions have a successful run ID. */
const samples = [
  {
    id: 'CASE-251', issueId: 'PG-251', version: 1, runId: 'SIM-RUN-251-01',
    title: '首发卡片落地', topic: '游戏推荐', tags: ['推荐', '首发', '卡片', '落地页', '跳转'],
    method: '从首发卡片进入详情页，逐项核对卡片和落地页的游戏编号。',
    tools: ['页面检查', '路由记录'],
    steps: ['记录卡片的游戏编号和入口位置。', '点击卡片，核对落地页对应的游戏编号。'],
    evidence: '合成样例中，入口和落地页都指向 GAME-17。', scope: '只覆盖单次点击，返回与重复进入仍待核对。',
  },
  {
    id: 'CASE-251', issueId: 'PG-251', version: 2, runId: 'SIM-RUN-251-02',
    title: '首发卡片落地', topic: '游戏推荐', tags: ['游戏', '推荐', '首发', '卡片', '落地页', '跳转', '返回', '回退', '路由'],
    method: '用游戏编号串起卡片、目标页和返回位置，再检查重复点击是否打开了多个页面。',
    tools: ['页面检查', '路由记录', '操作回放'],
    steps: ['记录首发卡片的游戏编号、列表位置和目标路由。', '连续点击两次，检查只打开一个详情页且游戏编号一致。', '返回列表，核对滚动位置和选中卡片。'],
    evidence: '合成回放中，GAME-17 只打开一个详情页，返回后仍停在第 3 张卡片。',
    scope: '未覆盖目标页下线、账号切换和真机返回手势。',
  },
  {
    id: 'CASE-252', issueId: 'PG-252', version: 1, runId: 'SIM-RUN-252-01',
    title: '元服务兜底与重试', topic: '元服务', tags: ['元服务', '兜底', '重试', '弱网', '超时', '失败', '降级', '离线', '恢复', '断网'],
    method: '分别模拟超时和恢复，检查兜底入口能否继续操作，以及重试是否重复提交。',
    tools: ['故障模拟', '路由记录', '请求计数'],
    steps: ['让首次请求超时，记录兜底页和可用操作。', '恢复连接后连续点击重试，核对只发起一次请求。', '检查成功后关闭兜底页并回到原任务。'],
    evidence: '合成请求在首次超时后进入兜底页，恢复后新增请求 1 次。',
    scope: '演练只用本地响应。服务端幂等与真实弱网表现未知。',
  },
  {
    id: 'CASE-253', issueId: 'PG-253', version: 1, runId: 'SIM-RUN-253-01',
    title: '曝光去重', topic: '埋点验证', tags: ['曝光', '埋点', '去重', '上报', '打点', '事件', '埋点序列', '重复曝光', '曝光次数', '曝光量'],
    method: '先按操作写出预期曝光序列，再按页面、内容编号和可见区间逐项对照采集记录。',
    tools: ['操作回放', '事件序列比对'],
    steps: ['固定页面和内容编号，列出首次可见、区间内滚动和再次进入的预期事件。', '独立读取合成采集记录，按采集顺序核对事件和次数。', '标记区间内重复曝光及乱序事件。采集不完整时保留未知。'],
    evidence: '合成记录中，同一可见区间滚动 3 次只计 1 次曝光。',
    scope: '只适用于示例去重口径。真实采集顺序和完整性未知。',
  },
]

const tabs = { library: '案例库', tree: '会话专家树', candidates: '候选回流', ontology: '本体关联' }
const labels = { pending: '待复核', accepted: '已收录', returned: '待修改' }
const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
const lines = text => text.split(/\r?\n/).map(value => value.trim()).filter(Boolean)
const versions = state => [...samples, ...(state?.cases?.versions ?? [])]
const latest = state => [...new Map(versions(state).map(row => [row.id, row])).values()]
const getCase = (state, id, version) => versions(state).findLast(row => row.id === id && (!version || row.version === version))
const historicalRun = row => row.runId || row.previousRun || ''
const itemFor = (state, id) => state.items.find(item => item.id === id)
const ref = row => row.id + ' · v' + row.version
const versionRef = row => ({ id: row.id, version: row.version })

/** Read-only summaries for local consumers. Pending candidates never enter the catalog. */
export function listCases(state) {
  return latest(state).map(({ id, title, method, issueId, version, runId }) => ({ id, title, method, issueId, version, runId }))
}

function mentions(query, value) {
  const id = normalize(value)
  const start = query.indexOf(id)
  return id && start !== -1 && !/\d/.test(query[start + id.length] ?? '')
}

function scoreCase(row, query) {
  if ([row.id, row.issueId, row.runId, row.candidateId].some(value => mentions(query, value))) return 100
  const title = normalize(row.title)
  if (query.includes(title)) return 98
  const tags = [...new Set([row.topic, ...row.tags].map(normalize))].filter(Boolean)
  const hits = tags.filter(tag => query.includes(tag))
  if (hits.length) return Math.min(96, 62 + hits.length * 9 + Math.max(...hits.map(tag => tag.length)) * 2)
  if (title.includes(query)) return 84
  if ([row.id, row.issueId, row.runId, ...tags].some(value => normalize(value).includes(query))) return 71
  if ([row.method, ...row.tools, ...row.steps].some(value => normalize(value).includes(query))) return 52
  return 0
}

function search(state, text) {
  const query = normalize(text)
  if (!query) return []
  const requested = query.match(/(casel?\d+)v(\d+)/)
  const linked = state?.cases?.links?.filter(link => mentions(query, link.issueId)) ?? []
  const matches = new Map()
  for (const row of versions(state)) {
    if (requested && (normalize(row.id) !== requested[1] || row.version !== Number(requested[2]))) continue
    const pinned = linked.some(link => link.caseId === row.id && link.caseVersion === row.version)
    const score = pinned ? 100 : scoreCase(row, query)
    if (score && score >= (matches.get(row.id)?.score ?? 0)) matches.set(row.id, { row, score })
  }
  return [...matches.values()].sort((left, right) => right.score - left.score)
}

/** Rank offline methods by identifier, title and keywords. Scores are lexical weights from 1 to 100. */
export function recommend(text, state) {
  return search(state, text).map(({ row: { id, title, method }, score }) => ({ id, title, score, method }))
}

function match(state, text) {
  const result = search(state, text)[0]
  return result?.score >= 73 ? versionRef(result.row) : null
}

function initialTree(state, item) {
  const row = getCase(state, item.caseId, item.caseVersion) ??
    samples.findLast(entry => entry.issueId === item.id) ?? latest(state).find(entry => entry.issueId === item.id)
  const topic = row?.title ?? item.title
  const root = { id: 'N1', kind: 'question', title: topic + '的验收条件是什么？', binding: row ? versionRef(row) : match(state, topic) }
  if (!row?.runId) return [root]
  return [root,
    { id: 'N2', parent: 'N1', kind: 'check', title: row.steps[0], binding: versionRef(row),
      summary: row.method, evidence: row.evidence, submitted: true },
    { id: 'N3', parent: 'N1', kind: 'question', title: '还有哪些场景需要补充验证？', summary: row.scope },
  ]
}

function activeTree(state, ui) {
  const item = itemFor(state, ui.issueId) ?? itemFor(state, 'PG-251') ?? state.items[0]
  const nodes = state.cases.trees[item.id] ??= initialTree(state, item)
  const node = nodes.find(entry => entry.id === ui.nodeId) ?? nodes[0]
  return { item, nodes, node }
}

const children = (nodes, node) => nodes.filter(child => child.parent === node.id)
const known = value => Boolean(normalize(value)) && !/^(未知|暂无|无|缺失|待补充|待验证|未验证|未提供|待补证|unknown|na|none|todo)$/.test(normalize(value))
const ready = (nodes, node) => known(node.evidence) && known(node.summary) && children(nodes, node).every(child => child.accepted)
const status = (nodes, node) => node.accepted ? '已采纳' : !ready(nodes, node) ? '未知' : !node.submitted ? '待回传' : node.parent ? '待验收' : '已汇总'

// Changing a descendant invalidates every summary that previously used it.
function invalidate(nodes, node) {
  for (let current = node; current; current = nodes.find(entry => entry.id === current.parent)) {
    current.accepted = false
    current.submitted = false
  }
}

function button(ctx, action, label, glyph = '', value = '', style = 'quiet') {
  return `<button type="button" class="pg-btn ${style}" data-cse="${action}" data-value="${ctx.esc(value)}">${glyph ? ctx.icon(glyph, 15) : ''}${ctx.esc(label)}</button>`
}

function sessionButton(ctx, item) {
  if (!item) return ''
  return button(ctx, 'chat', item.sessionId ? '打开原 DSH 会话' : '新建 DSH 会话', 'chat', item.id)
}

function selectCase(ctx, row) {
  return `<select class="pg-input cse-select" aria-label="选择案例" data-cse-select="case">${latest(ctx.state).map(entry =>
    `<option value="${ctx.esc(entry.id)}" ${entry.id === row.id ? 'selected' : ''}>${ctx.esc(entry.id + ' · ' + entry.title)}</option>`).join('')}</select>`
}

function info(ctx, title, text, type = '') {
  return `<div class="cse-info ${type}"><span>${ctx.esc(title)}</span><div>${ctx.esc(text)}</div></div>`
}

function input(ctx, field, label, value, hint = '', multiline = false, required = false) {
  const attributes = `name="${field}" class="pg-input" placeholder="${ctx.esc(hint)}" maxlength="${multiline ? 800 : 120}" ${required ? 'required' : ''}`
  return `<label class="cse-field"><span>${ctx.esc(label)}</span>${multiline
    ? `<textarea ${attributes} rows="3">${ctx.esc(value)}</textarea>`
    : `<input ${attributes} value="${ctx.esc(value)}">`}</label>`
}

function reviewResult(ctx, selection, extra = false) {
  const { grade, proof, reason, summary } = reviewExperience(selection)
  if (!summary) return `<strong class="cse-warn">仅暂停本次复用 · ${ctx.esc(reason)}</strong>
    <p>知识等级 ${grade} 保留，可人工查阅。补齐该组合的证据后再复核。</p>`
  const packet = extra ? JSON.stringify({ ...JSON.parse(summary), rawLog: '' }) : summary
  const accepted = acceptsSummary(packet, selection)
  return `<strong>合成组合匹配 · ${proof}</strong>
    <p class="${accepted ? '' : 'cse-warn'}">${accepted ? '本地接收端复核通过' : '本地接收端拒绝摘要'}</p>
    <code>${ctx.esc(packet)}</code>`
}

function experiencePanel(ctx, row) {
  if (row?.id !== 'CASE-251' || row.version !== 2 || !samples.includes(row)) return ''
  const initial = Object.fromEntries(axes.map(({ key, min }) => [key, min]))
  return `<details class="cse-inset cse-review" data-cse-review>
    <summary>AI 卡片 · 版本复核演练</summary>
    <p class="pg-sub">仅合成样例，真机未实测。全程离线，不上传，不参与自动推荐。</p>
    <p><span class="cse-id">${inspection.leaf}</span> · 知识等级 ${inspection.grade} · ${inspection.method}</p>
    <div class="cse-axes">${axes.map(({ key, label, min, max, outside }) => `<label class="cse-field">
      <span>${label} · ${min} – ${max}</span>
      <select class="pg-input" data-cse-select="review" data-cse-axis="${key}">
        ${[min, max, outside, ''].map(value => `<option value="${value}">${value || '未知'}</option>`).join('')}
      </select></label>`).join('')}</div>
    <div class="pg-sub">三项都选下限或都选上限，有合成记录。只切换一项可查看未验证组合。</div>
    <div data-cse-verdict role="status">${reviewResult(ctx, initial)}</div>
    <label class="cse-check"><input type="checkbox" data-cse-select="review" data-cse-extra>模拟向白名单摘要加原日志字段（空值）</label>
    <details><summary>反例 · 仅供人工查阅</summary>
      ${info(ctx, '已证伪路径', counterexample.path, 'cse-warn')}
      ${info(ctx, '触发条件', counterexample.trigger)}
      ${info(ctx, '可行替代', counterexample.alternative)}
    </details>
  </details>`
}

function caseDetails(ctx, row) {
  const { state, ui: { cases: ui }, esc: e } = ctx
  const history = versions(state).filter(entry => entry.id === row.id).reverse()
  const source = itemFor(state, row.issueId)
  const links = state.cases.links.filter(link => link.caseId === row.id && link.caseVersion === row.version)
  const run = historicalRun(row)
  return `<article class="cse-detail">
    <div class="cse-row"><div><span class="cse-id">${e(row.id)}</span> · ${e(row.topic)}<h3>${e(row.title)}</h3></div>
      <select class="pg-input cse-select" data-cse-select="version" aria-label="切换案例版本">
        ${history.map((record, index) => `<option value="${record.version}" ${record.version === row.version ? 'selected' : ''}>v${record.version} · ${index ? '历史版本' : '当前版本'}</option>`).join('')}
      </select>
    </div>
    <div class="cse-actions">${button(ctx, 'create-issue', '从案例创建 Issue', 'plus', row.id, 'primary')}${button(ctx, 'improve', '改进案例', 'file', row.id, '')}</div>
    ${ui.creating ? `<form class="cse-inset" data-cse-form="issue">
      ${input(ctx, 'title', '新 Issue 标题', '复用 · ' + row.title, '', false, true)}
      <div class="pg-sub">将绑定 ${e(ref(row))} 和 ${e(row.issueId)}${run ? ' · ' + e(run) : ''}，不会继承会话内容。</div>
      <div class="cse-actions"><button class="pg-btn primary" data-cse-confirm="issue">创建并打开</button>${button(ctx, 'cancel-issue', '取消')}</div>
    </form>` : ''}
    <p class="cse-method">${e(row.method)}</p>
    ${info(ctx, row.runId ? '成功执行 · 合成' : '本地复核', row.runId || (run ? '沿用历史参考 ' + run + '，本版尚未执行' : '未执行，结果未知'))}
    ${row.base ? info(ctx, '改进自', ref(row.base)) : ''}
    ${info(ctx, '复核工具', row.tools.join('  /  ') || '待选定')}
    <h4>复核步骤</h4><ol class="cse-steps">${row.steps.map(step => `<li>${e(step)}</li>`).join('')}</ol>
    <div class="cse-notes">${info(ctx, row.runId ? '样例证据' : '复核记录', row.evidence)}${info(ctx, '适用边界', row.scope, 'cse-warn')}</div>
    <div class="cse-actions">${button(ctx, 'issue', row.issueId, 'link', row.issueId)}${sessionButton(ctx, source)}${button(ctx, 'tree', '查看专家树', 'branch', row.issueId)}${button(ctx, 'ontology', '本体关联', 'layers', row.id)}</div>
    ${links.length ? `<div class="cse-actions"><span class="pg-sub">从本版创建</span>${links.map(link => button(ctx, 'issue', link.issueId, 'right', link.issueId)).join('')}</div>` : ''}
    ${experiencePanel(ctx, row)}
  </article>`
}

function libraryBody(ctx) {
  const { ui: { cases: ui }, state, esc: e } = ctx
  const rows = ui.query?.trim() ? search(state, ui.query).map(result => result.row) : latest(state)
  const selected = rows.find(row => row.id === ui.id) ?? rows[0]
  if (!selected) return `<div class="cse-empty">没有匹配的案例。可搜索「首发」、PG-252 或执行编号。${button(ctx, 'clear', '查看全部')}</div>`
  const detail = getCase(state, selected.id, ui.version || selected.version) ?? selected
  ui.id = detail.id
  ui.version = detail.version
  return `<div class="cse-list"><div class="cse-caption">匹配案例 · ${rows.length}</div>${rows.map(row =>
    `<button type="button" class="cse-entry" data-cse="select" data-value="${e(row.id)}" data-version="${row.version}" aria-pressed="${row.id === detail.id}">
      <span class="cse-id">${e(row.id)} · v${row.id === detail.id ? detail.version : row.version}</span>
      <strong>${e(row.title)}</strong><small>${e(row.topic)} · ${e(row.issueId)}</small></button>`).join('')}</div>${caseDetails(ctx, detail)}`
}

function library(ctx) {
  return `<div class="cse-toolbar"><label class="cse-search">${ctx.icon('search')}<input type="search" class="pg-input" data-cse-search aria-label="搜索案例" maxlength="120" placeholder="搜索关键词、Issue、案例或执行编号" value="${ctx.esc(ctx.ui.cases.query ?? '')}"></label>
    ${button(ctx, 'new', '新建候选', 'plus', '', '')}</div>
    <section class="pg-card cse-layout" data-cse-results>${libraryBody(ctx)}</section>`
}

function issueOptions(ctx, id) {
  return ctx.state.items.map(item => `<option value="${ctx.esc(item.id)}" ${item.id === id ? 'selected' : ''}>${ctx.esc(item.id + ' · ' + item.title)}</option>`).join('')
}

function treeList(ctx, nodes, selected) {
  const { esc: e } = ctx
  const branch = node => {
    const group = children(nodes, node)
    return `<li><button type="button" class="cse-node cse-${node.kind}" data-cse="node" data-value="${e(node.id)}" aria-pressed="${selected.id === node.id}">
      <span>${node.kind === 'check' ? '验证' : '决策'} · ${status(nodes, node)}</span>
      <strong>${e(node.title)}</strong>
      <small>${node.binding ? e(ref(node.binding)) : '未匹配案例'}</small>
    </button>${group.length ? `<ul>${group.map(branch).join('')}</ul>` : ''}</li>`
  }
  return `<div class="cse-list"><div class="cse-caption">分支 · ${nodes.length} 个节点</div><ul class="cse-tree">${branch(nodes[0])}</ul></div>`
}

function returnedSummary(ctx, nodes, child) {
  const canAccept = child.submitted && !child.accepted && ready(nodes, child)
  return `<div class="cse-child">
    <div class="cse-row">${button(ctx, 'node', child.title, 'branch', child.id)}<span class="pg-sub">${status(nodes, child)}</span></div>
    ${child.submitted ? `<div>${ctx.esc(child.summary || '结论未知')}</div>
      ${info(ctx, '证据', child.evidence || '未知，待补充')}
      ${canAccept ? button(ctx, 'accept-child', '采纳摘要', 'check', child.id, '') : ''}` : '<span class="pg-sub">尚未回传摘要</span>'}
  </div>`
}

function treePage(ctx) {
  const { state, ui: { cases: ui }, esc: e } = ctx
  const { item, nodes, node } = activeTree(state, ui)
  const row = node.binding && getCase(state, node.binding.id, node.binding.version)
  const group = children(nodes, node)
  const draft = ui.drafts?.[item.id + '/' + node.id]
  const related = state.cases.candidates.filter(entry => entry.issueId === item.id && entry.nodeId === node.id)
  return `<div class="cse-toolbar"><select class="pg-input cse-select" aria-label="专家树关联 Issue" data-cse-select="issue">${issueOptions(ctx, item.id)}</select>${sessionButton(ctx, item)}</div>
    <section class="pg-card cse-layout cse-tree-layout">
      ${treeList(ctx, nodes, node)}
      <article class="cse-detail">
       <div class="cse-row"><span class="cse-id">${e(item.id)} / ${e(node.id)} · ${node.kind === 'check' ? '验证分支' : '决策问题'}</span>
         ${node.parent ? button(ctx, 'node', '返回上级', 'branch', node.parent) : ''}</div>
       <h3>${e(node.title)}</h3>
       <div class="cse-actions">${button(ctx, 'add-branch', '新增决策问题', 'plus', 'question', '')}${button(ctx, 'add-branch', '新增验证分支', 'plus', 'check', '')}</div>
       ${ui.adding ? `<form data-cse-form="branch" class="cse-inset">
         ${input(ctx, 'title', ui.adding === 'question' ? '待决策的问题' : '要验证的条件', '', '输入主题后自动匹配案例', false, true)}
         <div class="cse-actions"><button class="pg-btn primary" data-cse-confirm="branch">添加并匹配</button>${button(ctx, 'cancel-branch', '取消')}</div>
       </form>` : ''}
       <div class="cse-inset">
         <label class="cse-field"><span>${row ? '命中历史案例 · 本次结果仍需验证' : '未命中，可手动关联或创建候选'}</span>
           <select class="pg-input" data-cse-select="binding"><option value="">暂不关联</option>
            ${versions(state).slice().reverse().map(entry => `<option value="${e(entry.id + '@' + entry.version)}" ${row === entry ? 'selected' : ''}>${e(ref(entry) + ' · ' + entry.title)}</option>`).join('')}
           </select>
         </label>
         ${row ? `<div>${e(row.method)}</div>` : ''}
         <div class="cse-actions">${row ? button(ctx, 'bound-case', '查看案例', 'book', row.id) : ''}${button(ctx, 'node-candidate', row ? '提出改进' : '创建候选', 'plus')}</div>
         ${related.length ? `<div class="cse-actions">${related.map(entry => button(ctx, 'candidate', entry.id + ' · ' + labels[entry.status], 'file', entry.id)).join('')}</div>` : ''}
       </div>
       ${group.length ? `<h4>下级回传 · ${group.filter(child => child.accepted).length} / ${group.length} 已采纳</h4>${group.map(child => returnedSummary(ctx, nodes, child)).join('')}` : ''}
       <form data-cse-form="summary" class="cse-form">
        <div class="cse-row"><h4>节点摘要</h4><span class="pg-pill">${status(nodes, node)}</span></div>
        ${input(ctx, 'summary', '结论', draft?.summary ?? node.summary ?? '', '只填可核对的结论，请勿填写推理过程', true)}
        ${input(ctx, 'evidence', '证据摘要', draft?.evidence ?? node.evidence ?? '', '缺失时结论状态为未知，仅填写合成示例', true)}
        <span class="pg-sub">缺少结论、证据或下级验收时保留未知。修改分支后，上级需重新验收。</span>
        <div class="cse-actions"><button class="pg-btn primary" data-cse-confirm="summary">${node.parent ? '保存并回传上级' : '保存汇总'}</button></div>
       </form>
       ${item.id === 'PG-251' && node.id === 'N2' && node.kind === 'check' && !group.length ? experiencePanel(ctx, row) : ''}
      </article>
    </section><p class="pg-sub cse-footer">这里按 Issue 手动拆分和验收，未调用专家模型或读取 DSH 会话正文。</p>`
}

function candidateForm(ctx, draft) {
  const { state, esc: e } = ctx
  const base = draft.base && getCase(state, draft.base.id, draft.base.version)
  const latestBase = base && getCase(state, base.id)
  const recorded = draft.id && draft.status === 'accepted'
  return `<article class="cse-detail">
    <div class="cse-row"><h3>${draft.id ? e(draft.id) + ' · ' + labels[draft.status] : base ? '提交改进' : '新建候选'}</h3>
      ${!draft.id ? button(ctx, 'cancel-new', '取消', 'close') : ''}</div>
    ${base ? `<div class="cse-inset">${info(ctx, '版本来源', ref(base) + (historicalRun(base) ? ' · ' + historicalRun(base) : ''))}
      ${info(ctx, '原方法', base.method)}
      ${!recorded && latestBase.version !== base.version ? `<div class="cse-warn">当前为 v${latestBase.version}。复核后将从 v${base.version} 追加新版本，保留已有版本。</div>` : ''}
    </div>` : ''}
    ${draft.nodeId ? button(ctx, 'source-node', draft.issueId + ' · ' + draft.nodeId + ' 来源节点', 'branch') : ''}
    ${recorded ? `<p class="cse-method">${e(draft.title)}</p>
      ${info(ctx, '复核说明', draft.evidence)}
      ${info(ctx, '收录版本', ref(draft.result))}
      <div class="cse-actions">${button(ctx, 'accepted-case', '查看已收录版本', 'book', draft.result.id, 'primary')}</div>`
    : `<form class="cse-form" data-cse-form="candidate">
      ${draft.nodeId || base ? info(ctx, '关联 Issue', draft.issueId) : `<label class="cse-field"><span>关联 Issue</span><select class="pg-input" name="issueId">${issueOptions(ctx, draft.issueId)}</select></label>`}
      ${input(ctx, 'title', '案例标题', draft.title, '简述可复用的场景', false, true)}
      ${input(ctx, 'method', '处理方法', draft.method, '填写可重复执行的方法', true, true)}
      ${input(ctx, 'tools', '工具', draft.tools.join('、'), '用顿号分隔')}
      ${input(ctx, 'steps', '复核步骤', draft.steps.join('\n'), '每行一项', true)}
      ${input(ctx, 'scope', '适用边界', draft.scope, '说明适用条件和未验证范围')}
      ${input(ctx, 'evidence', '复核记录', draft.evidence, '仅填合成观察或手工核对结果，缺失时保持未知', true)}
      ${draft.id ? `<div class="cse-inset">
        <div class="pg-sub">收录需有复核步骤、适用边界及复核记录。仅追加到本机案例库，不代表已执行。</div>
        <label class="cse-check"><input type="checkbox" name="attested">我已人工核对本次改动和适用边界</label>
      </div>` : ''}
      <div class="cse-actions"><button class="pg-btn ${draft.id ? '' : 'primary'}" value="save" data-cse-confirm="candidate">${draft.id ? '保存修改' : '提交为候选'}</button>
        ${draft.id ? `<button class="pg-btn quiet" value="return" data-cse-confirm="return">退回修改</button><button class="pg-btn primary" value="approve" data-cse="approve">复核并收录</button>` : ''}
      </div>
    </form>`}
  </article>`
}

function candidatesPage(ctx) {
  const { state, ui: { cases: ui }, esc: e } = ctx
  const list = state.cases.candidates
  const draft = ui.draft ?? list.find(entry => entry.id === ui.candidateId) ?? list[0]
  return `<div class="cse-toolbar"><span class="pg-sub">候选经过人工复核后，才能在案例库中检索。</span>${button(ctx, 'new', '新建候选', 'plus', '', '')}</div>
    <section class="pg-card cse-layout">
      <div class="cse-list"><div class="cse-caption">回流记录 · ${list.length}</div>
        ${list.map(entry => `<button type="button" class="cse-entry" data-cse="candidate" data-value="${e(entry.id)}" aria-pressed="${entry.id === draft?.id}">
          <span class="cse-id">${e(entry.id)} · ${labels[entry.status]}</span><strong>${e(entry.title)}</strong><small>${e(entry.issueId)} · ${known(entry.evidence) ? '有复核记录' : '证据未知'}</small>
        </button>`).join('')}
        ${list.length ? '' : '<p class="cse-caption">暂无记录</p>'}
      </div>
      ${draft ? candidateForm(ctx, draft) : `<div class="cse-empty">在案例库提出改进，或从专家树的任一节点创建候选。${button(ctx, 'library', '浏览案例', 'book')}</div>`}
    </section>`
}

function ontologyPage(ctx) {
  const { state, ui: { cases: ui }, esc: e } = ctx
  const row = getCase(state, ui.id, ui.version) ?? latest(state)[0]
  const item = itemFor(state, row.issueId)
  const links = state.cases.links.filter(link => link.caseId === row.id && link.caseVersion === row.version)
  const peers = latest(state).filter(entry => entry.id !== row.id && entry.tools.some(tool => row.tools.includes(tool)))
  const vertex = (label, text, glyph, action, value, emphasis = '') => `<button type="button" class="cse-vertex ${emphasis}" data-cse="${action}" data-value="${e(value)}">
     ${ctx.icon(glyph, 18)}<small>${e(label)}</small><strong>${e(text)}</strong></button>`
  return `<div class="cse-toolbar">${selectCase(ctx, row)}<span class="pg-sub">点击节点查看关联对象</span></div>
    <section class="pg-card cse-graph">
      <div class="cse-path">
        ${vertex(item?.business || row.topic, row.issueId, 'link', 'issue', row.issueId)}
        <span>沉淀 ${ctx.icon('arrow')}</span>
        ${vertex(ref(row), row.title, 'book', 'select', row.id, 'cse-focus')}
        <span>复用 ${ctx.icon('arrow')}</span>
        ${vertex('会话专家树', '决策与验证分支', 'branch', 'tree', row.issueId)}
      </div>
      <div class="cse-inset">${info(ctx, '关联工具', row.tools.join('、') || '尚未选定')}${info(ctx, '历史执行', historicalRun(row) || '未知')}${info(ctx, '适用边界', row.scope)}</div>
      <h4>共用工具的案例</h4>
      ${peers.map(entry => `<div class="cse-row">${button(ctx, 'ontology', entry.title, 'layers', entry.id)}<span class="pg-sub">${e(entry.tools.filter(tool => row.tools.includes(tool)).join('、'))}</span></div>`).join('') || '<span class="pg-sub">暂无关联</span>'}
      <h4>复用本版的 Issue</h4>
      <div class="cse-actions">${links.map(link => button(ctx, 'issue', link.issueId, 'link', link.issueId)).join('') || '<span class="pg-sub">暂无复用记录</span>'}${button(ctx, 'create-issue', '从案例创建 Issue', 'plus', row.id, '')}</div>
    </section><p class="pg-sub cse-footer">关联来自本机的业务、需求、案例版本和工具名称。未接入外部知识库。</p>`
}

function show(ctx, values) {
  const ui = ctx.ui.cases
  Object.assign(ui, { adding: '', creating: false, draft: null, ...values })
  ctx.render()
}

function openCase(ctx, row, creating = false) {
  show(ctx, { tab: 'library', query: '', id: row.id, version: row.version, creating })
}

function newCandidate(ctx, base, origin) {
  const { state, ui: { cases: ui } } = ctx
  const node = origin?.node
  const issueId = origin?.item.id ?? base?.issueId ?? ui.issueId ?? state.items[0].id
  const notes = node && (ui.drafts?.[issueId + '/' + node.id] ?? node)
  const draft = {
    issueId, nodeId: node?.id, base: base && versionRef(base),
    title: base?.title ?? node?.title ?? '', method: base?.method ?? notes?.summary ?? '',
    tools: base?.tools ?? [], steps: base?.steps ?? [], scope: base?.scope ?? '', evidence: notes?.evidence ?? '',
  }
  show(ctx, { tab: 'candidates', draft })
}

function createIssue(ctx, title) {
  const { state, ui: { cases: ui } } = ctx
  const row = getCase(state, ui.id, ui.version)
  const source = itemFor(state, row.issueId)
  const number = Math.max(0, ...state.items.map(item => Number(/^PG-(\d+)$/.exec(item.id)?.[1] || 0))) + 1
  const id = 'PG-' + number
  const link = { caseId: row.id, caseVersion: row.version, runId: historicalRun(row), sourceIssueId: row.issueId }
  state.items.unshift({
    id, title, business: source?.business || row.topic, version: source?.version || '待定', stage: 'discover',
    owner: '待分配', summary: row.method, next: '核对适用边界 · ' + row.scope, health: 'active', criteria: [...row.steps],
    source: ['案例复用', ref(row), row.issueId, link.runId && '历史参考 ' + link.runId].filter(Boolean).join(' · '), sessionId: '', ...link,
  })
  state.cases.links.push({ ...link, issueId: id })
  ui.creating = false
  ctx.save()
  ctx.render()
  ctx.issue(id)
}

function approve(ctx, draft) {
  const { state } = ctx
  const { nodeId, issueId, base, title, method, tools, steps, evidence, scope } = draft
  const source = base && getCase(state, base.id, base.version)
  const row = {
    id: base?.id ?? 'CASE-L' + draft.id.slice(5),
    version: base ? getCase(state, base.id).version + 1 : 1,
    issueId, title, method, tools, steps, evidence, scope, base,
    runId: '', previousRun: source ? historicalRun(source) : '', candidateId: draft.id,
    topic: source?.topic ?? itemFor(state, issueId)?.business ?? '本地案例',
    tags: source?.tags ?? title.split(/[\s、，·]+/).filter(Boolean),
  }
  state.cases.versions.push(row)
  const result = versionRef(row)
  const tree = state.cases.trees[issueId]
  const node = nodeId && tree?.find(entry => entry.id === nodeId)
  if (node && !node.binding) {
    invalidate(tree, node)
    node.binding = result
  }
  return { ...draft, status: 'accepted', result }
}

function submitCandidate(ctx, form, action) {
  const { state, ui: { cases: ui } } = ctx
  const list = state.cases.candidates
  const original = ui.draft ?? list.find(entry => entry.id === ui.candidateId) ?? list[0]
  if (!original || original.status === 'accepted') return
  const read = key => form.elements.namedItem(key)?.value.trim()
  const draft = {
    ...original, id: original.id ?? 'CAND-' + String(list.length + 1).padStart(3, '0'),
    title: read('title'), method: read('method'), tools: read('tools').split(/[、，,\n]/).map(value => value.trim()).filter(Boolean),
    issueId: read('issueId') || original.issueId, steps: lines(read('steps')), scope: read('scope'), evidence: read('evidence'),
    status: action === 'return' ? 'returned' : 'pending',
  }
  if (!draft.title || !draft.method) return ctx.toast('请填写案例标题和处理方法')
  const reviewing = action === 'approve' && original.id
  if (reviewing && (!draft.steps.some(known) || !known(draft.scope) || !known(draft.evidence))) return ctx.toast('收录前请补充复核步骤、适用边界和复核记录')
  if (reviewing && !form.elements.namedItem('attested').checked) return ctx.toast('请先人工核对，并勾选复核确认')
  const entry = reviewing ? approve(ctx, draft) : draft
  if (original.id) list[list.indexOf(original)] = entry
  else list.unshift(entry)
  ctx.save()
  show(ctx, { tab: 'candidates', candidateId: entry.id })
  ctx.toast(reviewing ? '已在本机收录 ' + ref(entry.result) : '候选已保存 · ' + labels[entry.status])
}

function commitNode(ctx, tree, nodeId) {
  ctx.state.cases.trees[tree.item.id] = tree.nodes
  ctx.save()
  show(ctx, { tab: 'tree', issueId: tree.item.id, nodeId })
}

function submitTree(ctx, form, kind) {
  const { state, ui: { cases: ui } } = ctx
  const tree = activeTree(state, ui)
  const { item, nodes, node } = tree
  if (kind === 'branch') {
    const title = form.elements.namedItem('title').value.trim()
    if (!title) return ctx.toast('请填写分支主题')
    const child = { id: 'N' + (nodes.length + 1), kind: ui.adding, title, parent: node.id, binding: match(state, title) }
    invalidate(nodes, node)
    nodes.push(child)
    commitNode(ctx, tree, child.id)
    ctx.toast(child.binding ? '匹配到 ' + ref(child.binding) : '未匹配到案例，可创建候选')
    return
  }
  invalidate(nodes, node)
  node.summary = form.elements.namedItem('summary').value.trim()
  node.evidence = form.elements.namedItem('evidence').value.trim()
  node.submitted = true
  delete ui.drafts?.[item.id + '/' + node.id]
  commitNode(ctx, tree, node.parent ?? node.id)
  ctx.toast(ready(nodes, node) ? (node.parent ? '摘要已回传，等待上级验收' : '本机汇总已保存') : '已保存，结论状态仍为未知')
}

function act(ctx, control) {
  const { state, ui: { cases: ui } } = ctx
  const { cse: action, value, cseTab } = control.dataset
  if (cseTab) return show(ctx, { tab: cseTab })
  const current = () => getCase(state, ui.id, ui.version) ?? latest(state)[0]
  const candidate = () => ui.draft ?? state.cases.candidates.find(entry => entry.id === ui.candidateId) ?? state.cases.candidates[0]
  switch (action) {
    case 'issue': return ctx.issue(value)
    case 'chat': return ctx.chat(value)
    case 'clear':
    case 'library': return show(ctx, { tab: 'library', query: '', version: 0 })
    case 'select': {
      if (ui.tab === 'ontology') return openCase(ctx, current())
      return show(ctx, { tab: 'library', id: value, version: Number(control.dataset.version) })
    }
    case 'tree': return show(ctx, { tab: 'tree', issueId: value, nodeId: '' })
    case 'ontology': return show(ctx, { tab: 'ontology', id: value, version: ui.id === value ? ui.version : 0 })
    case 'create-issue': return openCase(ctx, current(), true)
    case 'cancel-issue': return show(ctx, {})
    case 'improve': return newCandidate(ctx, current())
    case 'new': return newCandidate(ctx)
    case 'cancel-new':
    case 'candidate': return show(ctx, { tab: 'candidates', candidateId: value })
    case 'source-node': return show(ctx, { tab: 'tree', issueId: candidate().issueId, nodeId: candidate().nodeId })
    case 'accepted-case': return openCase(ctx, candidate().result)
    case 'node': return show(ctx, { nodeId: value })
    case 'add-branch': return show(ctx, { adding: value })
    case 'cancel-branch': return show(ctx, {})
    case 'node-candidate':
    case 'bound-case': {
      const tree = activeTree(state, ui)
      const binding = tree.node.binding
      if (action === 'bound-case') return openCase(ctx, binding)
      return newCandidate(ctx, binding && getCase(state, binding.id, binding.version), tree)
    }
    case 'accept-child': {
      const tree = activeTree(state, ui)
      const child = children(tree.nodes, tree.node).find(entry => entry.id === value)
      if (!child?.submitted || !ready(tree.nodes, child)) return ctx.toast('下级证据尚未补齐')
      invalidate(tree.nodes, tree.node)
      child.accepted = true
      return commitNode(ctx, tree, tree.node.id)
    }
  }
}

function change(ctx, target) {
  const { state, ui: { cases: ui } } = ctx
  switch (target.dataset.cseSelect) {
    case 'review': {
      const panel = target.closest('[data-cse-review]')
      const selection = Object.fromEntries(axes.map(({ key }) => [key, panel.querySelector(`[data-cse-axis="${key}"]`).value]))
      panel.querySelector('[data-cse-verdict]').innerHTML = reviewResult(ctx, selection, panel.querySelector('[data-cse-extra]').checked)
      return
    }
    case 'version': return show(ctx, { version: Number(target.value) })
    case 'case': return show(ctx, { id: target.value, version: 0 })
    case 'issue': return show(ctx, { issueId: target.value, nodeId: '' })
    case 'binding': {
      const tree = activeTree(state, ui)
      const [id, version] = target.value.split('@')
      const row = id && getCase(state, id, Number(version))
      invalidate(tree.nodes, tree.node)
      tree.node.binding = row ? versionRef(row) : null
      return commitNode(ctx, tree, tree.node.id)
    }
  }
}

/** Render a host-local, manual case workflow. No automatic session access or model calls. */
export function renderCases(host, ctx) {
  const data = ctx.state.cases ??= {}
  data.versions ??= []
  data.candidates ??= []
  data.links ??= []
  data.trees ??= {}
  const ui = ctx.ui.cases ??= {}
  if (!Object.hasOwn(tabs, ui.tab)) ui.tab = 'library'
  const pending = data.candidates.filter(entry => entry.status === 'pending').length
  const page = { library, tree: treePage, candidates: candidatesPage, ontology: ontologyPage }[ui.tab]
  host.innerHTML = `<div class="cse-root">
    <div class="cse-nav"><nav aria-label="案例回流">
      ${Object.entries(tabs).map(([id, title]) => `<button type="button" data-cse-tab="${id}" aria-pressed="${ui.tab === id}">${title}${id === 'candidates' && pending ? ' · ' + pending : ''}</button>`).join('')}
    </nav><span class="pg-sub">合成样例 · 仅本机</span></div>
    ${page(ctx)}
  </div>`
  host.onclick = event => {
    const control = event.target.closest('[data-cse-tab], [data-cse]')
    if (control && host.contains(control) && control.type !== 'submit') act(ctx, control)
  }
  host.onchange = event => change(ctx, event.target)
  host.oninput = event => {
    const target = event.target
    if (target.matches('[data-cse-search]')) {
      Object.assign(ui, { query: target.value, id: '', version: 0, creating: false })
      host.querySelector('[data-cse-results]').innerHTML = libraryBody(ctx)
    }
    const form = target.form
    if (form?.dataset.cseForm === 'summary') {
      const { item, node } = activeTree(ctx.state, ui)
      ui.drafts ??= {}
      ui.drafts[item.id + '/' + node.id] = {
        summary: form.elements.namedItem('summary').value, evidence: form.elements.namedItem('evidence').value,
      }
    }
    if (form?.dataset.cseForm === 'candidate' && target.name !== 'attested') {
      const attested = form.elements.namedItem('attested')
      if (attested) attested.checked = false
    }
  }
  host.onsubmit = event => {
    const form = event.target
    const kind = form.dataset.cseForm
    if (!kind) return
    event.preventDefault()
    if (kind === 'issue') {
      const title = form.elements.namedItem('title').value.trim()
      return title ? createIssue(ctx, title) : ctx.toast('请填写 Issue 标题')
    }
    if (kind === 'candidate') return submitCandidate(ctx, form, event.submitter?.value)
    submitTree(ctx, form, kind)
  }
}
