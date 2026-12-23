/** Offline resource bindings and evidence rehearsals for one requirement drawer. */
const resourceGroups = [
  ['知识库', 'book', 'knowledge', [['cases', '已复核案例'], ['owl', 'OWL 本体']]],
  ['代码库', 'code', 'repos', [['arkts', '端侧 · ArkTS'], ['java', '云端 · Java']]],
]

const examples = {
  'PG-251': {
    client: '首发卡片按预约状态更新按钮，返回列表时保留原位置。',
    cloud: '核对游戏编号与预约状态。重复预约只产生一条记录。',
    normal: '从首发卡片进入详情，核对游戏编号，返回后核对列表位置。',
    edge: '连续点击两次，只能打开一个详情页。',
    branches: ['卡片展示', '预约与取消', '详情跳转', '返回位置'],
    api: ['查询首发卡片', 'game.id', 'GAME-17', '读取预约状态', 'reservation.count', 1],
    plan: [
      ['进入推荐页', 'home'], ['首发卡曝光', 'show_card'], ['点击首发卡', 'tap_card'], ['进入详情页', 'detail'],
      ['点击预约', 'reserve'], ['预约成功', 'booked'], ['返回推荐页', 'back'], ['卡片已预约', 'reserved'],
    ],
    reports: {
      duplicate: 'home show_card show_card detail reserve booked back reserved',
      order: 'home show_card tap_card detail reserve booked reserved back',
      match: 'home show_card tap_card detail reserve booked back reserved',
    },
  },
  'PG-252': {
    client: '请求超时后显示兜底入口，重试期间禁止重复提交。',
    cloud: '区分超时和业务失败。按请求编号核对重试次数。',
    normal: '制造首次超时，恢复网络后点重试，确认原任务可以继续。',
    edge: '恢复时连续点击重试，新增请求只能有一次。',
    branches: ['请求超时', '兜底状态', '重试互斥', '恢复原任务'],
    api: ['查询任务', 'task.state', 'TIMEOUT', '重试任务', 'retry.count', 1],
    plan: [
      ['打开元服务', 'open'], ['发起请求', 'request'], ['请求超时', 'timeout'], ['显示兜底页', 'fallback'],
      ['点击重试', 'retry'], ['重试成功', 'success'], ['收起兜底页', 'close'], ['恢复原任务', 'resume'],
    ],
    reports: {
      duplicate: 'open request request fallback retry success close resume',
      order: 'open request timeout fallback retry success resume close',
      match: 'open request timeout fallback retry success close resume',
    },
  },
  'PG-253': {
    client: '以页面、内容编号和可见区间区分曝光。同一区间内滚动不重报。',
    cloud: '按同一批次逐条回读曝光，保留原始上报顺序和区间编号。',
    normal: '依次露出卡片 A、B。进入详情再返回，A 在新区间重新曝光。',
    edge: 'A 在同一可见区间内滚动三次，仍只计一次曝光。',
    branches: ['首次可见', '区间内去重', '离开与重入', '顺序与完整性'],
    api: ['查询曝光批次', 'batch.size', 8, '核对可见区间', 'exposure.A1.count', 1],
    plan: [
      ['进入推荐页', 'home'], ['曝光 A · 区间 1', 'show_A1'], ['曝光 B · 区间 1', 'show_B1'], ['点击卡片 A', 'tap_A'],
      ['进入详情页', 'detail'], ['返回推荐页', 'back'], ['曝光 A · 区间 2', 'show_A2'], ['退出推荐页', 'exit'],
    ],
    reports: {
      duplicate: 'home show_A1 show_A1 tap_A detail back show_A2 exit',
      order: 'home show_A1 show_B1 tap_A detail back exit show_A2',
      match: 'home show_A1 show_B1 tap_A detail back show_A2 exit',
    },
  },
}

const generalExample = {
  client: '核对需求入口、交互状态和异常反馈。',
  cloud: '核对请求参数、响应结果和重复提交限制。',
  normal: '进入页面并完成一次提交，核对反馈与结果页。',
  edge: '重复提交后，核对请求与结果的数量。',
  branches: ['入口', '正常提交', '异常分支', '结果回读'],
  api: ['查询状态', 'state', 'READY', '提交后回读', 'records.count', 1],
  plan: [
    ['打开页面', 'open'], ['入口曝光', 'show'], ['点击入口', 'tap'], ['进入表单', 'form'],
    ['点击提交', 'submit'], ['提交成功', 'success'], ['结果曝光', 'result'], ['退出页面', 'exit'],
  ],
  reports: {
    duplicate: 'open show show form submit success result exit',
    order: 'open show tap form submit success exit result',
    match: 'open show tap form submit success result exit',
  },
}

function initialBindings(id) {
  const seeded = Object.hasOwn(examples, id)
  return {
    knowledge: seeded ? ['cases'] : [],
    repos: seeded ? ['arkts', 'java'] : [],
    alias: seeded ? id.toLowerCase() : '',
  }
}

function disclosure(view, key, title, subtitle, body, attributes = '') {
  const { ui, icon } = view
  return `<details class="wsp-detail" data-wsp-detail="${key}" ${ui.expanded[key] ? 'open' : ''}>
    <summary ${attributes}><span>${title}</span><small>${subtitle}</small>${icon('chevron', 14)}</summary>
    <div class="wsp-content">${body}</div></details>`
}

function bindings(view) {
  const { icon, data } = view
  return resourceGroups.map(([name, glyph, group, options]) => `
    <div class="wsp-row" role="group" aria-label="${name}，可多选">
      <span class="wsp-field">${icon(glyph, 15)}${name}</span>
      <div class="wsp-options">${options.map(([id, label]) => {
        const on = data[group].includes(id)
        return `<button type="button" class="wsp-choice" aria-pressed="${on}" data-wsp-bind="${id}"
          title="${on ? '解除绑定' : '绑定'}${label}">${icon(on ? 'check' : 'plus', 14)}${label}</button>`
      }).join('')}</div>
    </div>`).join('')
}

function prototype(view) {
  const { icon, esc, data, project, revision } = view
  if (!project?.bound || data.prototype === false) {
    return `<div class="wsp-row">
      <span class="wsp-field">${icon('phone', 15)}原型</span>
      <div class="wsp-options"><span>可选</span>
        <button type="button" class="wsp-link" ${project?.bound ? 'data-wsp-bind="prototype"' : 'data-wsp-open'}>
          ${icon('plus', 14)}${project?.bound ? '关联已有原型' : '去工坊绑定'}</button>
      </div></div>`
  }
  return `<div class="wsp-preview" data-wsp-prototype>
    <button type="button" class="wsp-open" data-wsp-open>
      <span class="wsp-phone">${icon('phone', 22)}</span>
      <span><strong>${esc(revision?.copy?.title ?? '首发卡片')} · 原型 v${esc(revision?.version ?? 1)}</strong>
        <small>${project.draft ? '工坊有未保存草稿' : esc(revision?.copy?.blurb || '在工坊查看交互状态')}</small></span>
      <span class="wsp-link">预览${icon('right', 14)}</span>
    </button>
    <button type="button" class="wsp-unbind" data-wsp-bind="prototype" aria-label="解除原型关联" title="仅解除本需求的原型展示，工坊版本保留">解除</button>
  </div>`
}

function documents(view) {
  const { esc, item, sample, project, revision } = view
  const prd = project?.prds?.[revision?.version]
  const criteria = prd?.criteria ?? item.criteria ?? []
  const stories = item.stories ?? []
  const doc = (key, title, subtitle, body) => disclosure(view, key, title, subtitle, body, `data-wsp-doc="${key}"`)
  return `<div class="wsp-docs">
    ${doc('prd', 'PRD · 需求文档', prd ? '工坊 v' + esc(prd.version) : '需求摘要', `
      <p>${esc(prd?.summary || item.summary || item.title)}</p>
      ${prd ? `<p><b>${esc(prd.game)}</b>　${esc(prd.blurb)}</p>
        <ul>${prd.states.map(row => `<li>${esc(row.name)} · ${esc(row.button)}　${esc(row.rule)}</li>`).join('')}</ul>` : ''}
      ${criteria.length ? `<b>验收条件</b><ul>${criteria.map(text => `<li>${esc(text)}</li>`).join('')}</ul>` : '<p>需求验收条件尚待补充。</p>'}`)}
    ${doc('se', 'SE · 方案设计', item.se ? esc(item.se.id) : '方案建议', `
      <p><b>${esc(item.se?.title || item.title)}</b></p>
      <p>${esc(item.next || '待确认任务边界与负责人。')}</p>
      <p>联调要点 · ${esc(sample.cloud)}</p>`)}
    ${doc('stories', '端云 Story', stories.length ? '已生成 ' + stories.length + ' 条' : '拆分建议', `
      ${stories.length ? `<b>已生成的 Story</b><ul>${stories.map(story =>
        `<li data-wsp-story="${esc(story.id)}"><code>${esc(story.id)}</code>　${esc(story.title)}</li>`).join('')}</ul>` : ''}
      <p><b>端侧建议</b>　${esc(sample.client)}</p><p><b>云端建议</b>　${esc(sample.cloud)}</p>`)}
    ${doc('plan', '测试方案', '覆盖范围', `
      <p>按操作列出预期序列，再独立核对采集记录。云端分别核对推送回读和实跑回执。</p>
      <p>重点场景 · ${esc(sample.edge)}</p>`)}
    ${doc('tests', '测试用例', '2 条示例', `
      <p><b>主流程</b>　${esc(sample.normal)}</p><p><b>边界条件</b>　${esc(sample.edge)}</p>`)}
    ${doc('map', '测试脑图', '4 个分支', `
      <b>${esc(item.title)}</b>
      <ul class="wsp-tree">${sample.branches.map(text => `<li>${esc(text)}</li>`).join('')}</ul>`)}
  </div>`
}

function work(view) {
  const { icon, ui, data, esc } = view
  return `<header class="wsp-heading"><strong>绑定资源</strong><small>可多选 · 再点一次解除</small></header>
    ${bindings(view)}
    <form class="wsp-row" data-wsp-form>
      <span class="wsp-field">${icon('folder', 15)}工作目录</span>
      <div class="wsp-alias">
        <input class="pg-input" type="text" data-wsp-alias aria-label="工作目录别名" maxlength="32" autocomplete="off"
          placeholder="仅填别名，例如 pg-demo" value="${esc(ui.alias ?? data.alias)}">
        <button type="submit" class="pg-btn" data-wsp-save>保存</button>
        ${data.alias ? '<button type="button" class="wsp-unbind" data-wsp-clear aria-label="解除工作目录关联">解除</button>' : ''}
      </div>
    </form>
    ${prototype(view)}
    <p class="wsp-caption">离线演练只保存关联和目录别名，不读取文件、仓库或外部知识库。</p>
    <header class="wsp-heading wsp-heading-gap"><strong>需求与测试资料</strong><small>本地摘要</small></header>
    ${documents(view)}`
}

const scenarios = { duplicate: '重报与漏报', order: '顺序颠倒', window: '缺采集窗口', match: '逐项匹配' }

// Each ID includes the expected occurrence, so re-entry is distinct from a duplicate.
function compareSequence(expected, stream, label) {
  if (!stream) return { code: 'UNVERIFIED', status: '无法核验', detail: '缺少采集窗口，无法判断漏报或顺序。' }
  const diff = expected.findIndex((id, index) => id !== stream[index])
  if (diff < 0 && expected.length === stream.length) return { code: 'MATCH', status: '逐项一致', detail: '该样例顺序和次数一致，端侧通过条件仍待确认。' }
  const first = diff < 0 ? expected.length : diff
  const missing = expected.filter(id => !stream.includes(id))
  const repeats = stream.filter((id, index) => stream.indexOf(id) !== index)
  const extra = stream.filter(id => !expected.includes(id))
  const counts = [['重报', repeats], ['漏报', missing], ['未知事件', extra]].filter(([, list]) => list.length)
  const problem = counts.length
    ? counts.map(([name, list]) => `${name} ${list.length} 条（${list.map(label).join('、')}）`).join('，') + '。'
    : `发生错序，应为「${label(expected[first])}」，实报「${label(stream[first])}」。`
  const status = counts.map(([name]) => name).join('与') || '顺序告警'
  return { code: 'ALERT', status, detail: `首个差异在第 ${first + 1} 条。${problem}` }
}

function status(code, title, icon) {
  const glyph = code === 'MATCH' ? 'check' : code === 'ALERT' ? 'alert' : 'clock'
  return `<span class="wsp-status" data-wsp-status="${code}">${icon(glyph, 14)}${title}</span>`
}

function device(view) {
  const { icon, esc, mode, sample } = view
  const stream = sample.reports[mode]?.split(' ')
  const expected = sample.plan.map(([, id]) => id)
  const label = id => sample.plan.find(([, key]) => key === id)?.[0] ?? id
  const result = compareSequence(expected, stream, label)
  const report = stream ? `实报 ${stream.length}` : '实报未知'
  const event = id => id ? `${esc(label(id))}<code class="wsp-event">${esc(id)}</code>` : '—'
  const rows = Array.from({ length: Math.max(expected.length, stream?.length ?? 0) }, (_, index) => {
    const mismatch = stream && expected[index] !== stream[index]
    return `<tr ${mismatch ? 'data-wsp-mismatch' : ''}><td>${index + 1}</td>
      <td>${event(expected[index])}</td><td>${event(stream?.[index])}</td>
      <td>${!stream ? '未知' : mismatch ? '差异' : '一致'}</td></tr>`
  }).join('')
  return `<section class="wsp-device" data-wsp-verdict="${result.code}">
    <header class="wsp-heading"><strong>${icon('phone', 17)}端侧打点</strong>${status(result.code, result.status, icon)}</header>
    <div class="wsp-modes" role="group" aria-label="合成采集场景">
      ${Object.entries(scenarios).map(([id, title]) =>
        `<button type="button" data-wsp-mode="${id}" aria-pressed="${mode === id}">${title}</button>`).join('')}
    </div>
    <div class="wsp-finding" role="status"><b>预期 ${expected.length}　${report}</b><span>${esc(result.detail)}</span></div>
    ${disclosure(view, 'sequence', '逐序比对', '合成实报', `
      <p>${esc(sample.normal)}</p>
      <table class="wsp-table" aria-label="打点预期与实报逐序比对">
        <thead><tr><th>序号</th><th>操作预期</th><th>合成实报</th><th>核对</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p>先按操作固定预期，再对照独立样例。此处假设完整窗口内顺序可信。真实采集顺序或完整性未知时须保留未核验。</p>`, 'data-wsp-sequence')}
    ${disclosure(view, 'review', '端侧通过条件', '待人工确认', `
      <p>下列证据均未接入，是否齐全、如何判定通过仍需团队确认。</p>
      <ul><li>任务报告　<code>taskReport</code></li><li>截图证据　<code>screenshotEvidence</code></li>
        <li>设备日志　<code>deviceLogEvidence</code></li></ul>
      <p>即使合成实报匹配，也无法证明真机行为或云端入库。</p>`, 'data-wsp-review')}
  </section>`
}

const apiModes = {
  write: '仅收到写入回执',
  identity: '推送缺少 number',
  content: '回读断言错误',
  pending: '回读正确，尚未实跑',
  clone: '误跑克隆用例',
  steps: '实跑步骤不同',
  assertion: '实跑断言不同',
  task: '缺少 taskId',
  result: '实跑 result 非零',
  invalid: 'result 为 false',
  cause: '存在失败原因',
  logs: '缺少实跑日志',
  complete: '完整演练',
}

function apiFixture(view) {
  const { api, item, sample } = view
  const identity = { tcId: 'SIM-TC-' + item.id, number: 'API-' + item.id }
  const step = (aw_instance, property, value) => ({
    aw_instance, check_point_list: [{ property, comparison: 'eq', value }],
  })
  const [name, field, value, next, key, count] = sample.api
  const target = { ...identity, steps: [step(name, field, value), step(next, key, count)] }
  const push = { ...identity }
  const read = structuredClone(target)
  const run = { ...structuredClone(target), result: 0, failureCause: '', logs: ['SIM · 步骤 1', 'SIM · 步骤 2'] }
  const task = { taskId: 'SIM-RUN-' + item.id, caseResults: [run] }
  switch (api) {
    case 'identity': delete push.number
      return { target, push }
    case 'write': return { target, push }
    case 'pending': return { target, push, read }
    case 'content': read.steps[1].check_point_list[0].value = 2; break
    case 'clone': Object.assign(run, { tcId: 'SIM-CLONE', number: 'API-CLONE' }); break
    case 'steps': run.steps.reverse(); break
    case 'assertion': run.steps[1].check_point_list[0].comparison = 'gt'; break
    case 'task': delete task.taskId; break
    case 'result': run.result = 1; run.failureCause = '模拟请求超时'; break
    case 'invalid': run.result = false; break
    case 'cause': run.failureCause = '模拟断言失败'; break
    case 'logs': run.logs = []; break
    case 'complete': run.result = '0'; break
  }
  return { target, push, read, task }
}

function sameIdentity(target, candidate) {
  return target.tcId === candidate?.tcId && target.number === candidate?.number
}

function sameSteps(target, candidate) {
  return Array.isArray(candidate?.steps) && candidate.steps.length === target.steps.length &&
    target.steps.every((step, i) => {
      const actual = candidate.steps[i]
      const checks = actual?.check_point_list
      return step.aw_instance === actual?.aw_instance && Array.isArray(checks) &&
        checks.length === step.check_point_list.length && step.check_point_list.every((check, j) => {
          const recorded = checks[j]
          return check.property === recorded?.property && check.comparison === recorded?.comparison &&
            check.value === recorded?.value
        })
    })
}

function checkContent({ target, push, read }) {
  if (!sameIdentity(target, push)) return ['UNVERIFIED', '推送未确认', '需同时取得目标用例的 tcId 和 number。']
  if (!read) return ['UNVERIFIED', '已推送，待回读', '仅有写入回执，尚未核对步骤和断言。']
  if (!sameIdentity(target, read)) return ['ALERT', '回读身份不符', '回读的 tcId 或 number 与推送目标不一致。']
  if (!sameSteps(target, read)) return ['ALERT', '回读内容不符', '回读步骤或断言与推送目标不一致。']
  return ['MATCH', '回读一致', '已推送，目标身份、步骤顺序和断言字段均一致。']
}

function checkRun({ target, read, task }) {
  if (typeof task?.taskId !== 'string' || !task.taskId.trim()) {
    return ['UNVERIFIED', '缺少任务证据', '没有 taskId，无法核实目标用例是否实际执行。']
  }
  if (!Array.isArray(task.caseResults) || !task.caseResults.length) {
    return ['UNVERIFIED', '缺少实跑结果', '未取得 caseResults。']
  }
  const matches = task.caseResults.filter(row => sameIdentity(target, row))
  if (!matches.length) return ['ALERT', '用例身份错误', '未找到目标 tcId 和 number。克隆用例即使成功也不能代替目标。']
  if (matches.length !== 1) return ['UNVERIFIED', '结果不唯一', '同一用例有多条结果，需人工确认本次执行记录。']
  const [row] = matches
  if (!sameSteps(target, row) || !sameIdentity(target, read) || !sameSteps(target, read)) {
    return ['ALERT', '执行内容不符', '目标、回读与实跑的身份、步骤和断言必须一致。']
  }
  if (row.result !== 0 && row.result !== '0') return ['ALERT', '结果不符合', 'result 仅接受数字 0 或字符串 "0"。']
  if (row.failureCause !== '') return ['ALERT', '失败原因非空', '即使 result 为 0，也须核对 failureCause。']
  if (!Array.isArray(row.logs) || !row.logs.some(line => typeof line === 'string' && line.trim())) {
    return ['UNVERIFIED', '证据不完整', '缺少可回溯的实跑日志 logs。']
  }
  return ['MATCH', '实跑一致', '目标用例与回读一致，结果、失败原因和日志均已核对。']
}

function receipt(view, fixture) {
  const { esc } = view
  const { target, push, read, task } = fixture
  const actual = task?.caseResults?.[0]
  const identity = row => row ? esc(row.tcId || '缺 tcId') + ' / ' + esc(row.number || '缺 number') : '未取得'
  const steps = row => row?.steps.map(step => `
    <div class="wsp-step">${esc(step.aw_instance)}${step.check_point_list.map(check =>
      `<code>${esc(check.property)} ${esc(check.comparison)} ${esc(JSON.stringify(check.value))}</code>`).join('')}</div>`).join('') || '—'
  const fields = [
    ['推送 tcId / number', identity(push)], ['taskId', esc(task?.taskId ?? '未取得')],
    ['caseResults[0].result', esc(JSON.stringify(actual?.result) ?? '未取得')],
    ['failureCause', esc(JSON.stringify(actual?.failureCause) ?? '未取得')],
    ['logs', esc(actual?.logs?.join(' · ') || '未取得')],
  ]
  return disclosure(view, 'receipt', '对照目标与回执', '合成证据', `
    <dl class="wsp-receipts">${fields.map(([key, value]) => `<dt>${key}</dt><dd>${value}</dd>`).join('')}</dl>
    <p>逐步核对 <code>aw_instance</code>，再核对 <code>check_point_list</code> 中的 <code>property</code>、<code>comparison</code>、<code>value</code>。</p>
    <table class="wsp-table wsp-comparison" aria-label="目标、回读和实跑内容">
      <thead><tr><th>阶段</th><th>tcId / number　·　步骤与断言</th></tr></thead>
      <tbody>${[['目标', target], ['回读', read], ['实跑', actual]].map(([label, row]) =>
        `<tr ${row && (!sameIdentity(target, row) || !sameSteps(target, row)) ? 'data-wsp-mismatch' : ''}>
          <td>${label}</td><td><code>${identity(row)}</code>${steps(row)}</td></tr>`).join('')}</tbody>
    </table>`, 'data-wsp-receipt')
}

function cloud(view) {
  const { api, icon } = view
  const fixture = apiFixture(view)
  const content = checkContent(fixture)
  const run = checkRun(fixture)
  const complete = content[0] === 'MATCH' && run[0] === 'MATCH'
  const part = (key, name, [code, title, reason]) => `
    <div class="wsp-part" data-wsp-${key}="${code}">
      <div class="wsp-heading"><b>${name}</b>${status(code, title, icon)}</div>
      <p>${reason}</p>
    </div>`
  return `<section class="wsp-cloud" data-wsp-complete="${complete}" data-wsp-push="${sameIdentity(fixture.target, fixture.push)}">
    <header class="wsp-heading"><strong>${icon('server', 17)}API 测试</strong>
      <select class="pg-input" aria-label="API 演练场景" data-wsp-api>
        ${Object.entries(apiModes).map(([id, label]) => `<option value="${id}" ${id === api ? 'selected' : ''}>${label}</option>`).join('')}
      </select></header>
    <div aria-live="polite">
      ${part('read', '01　推送与内容回读', content)}
      ${part('run', '02　实跑核验', run)}
    </div>
    ${receipt(view, fixture)}
    <p class="wsp-caption">${complete ? '两段合成证据均匹配，仍待人工复核。' : '推送与实跑两段须同时满足，当前证据不足以签收。'}</p>
  </section>`
}

function evidence(view) {
  return `<div class="wsp-notice">${view.icon('shield', 16)}
    <span><b>离线演练</b>　仅使用合成数据。最终由人工复核，不写入真实验收结果。</span></div>
    ${device(view)}${cloud(view)}`
}

/**
 * Mount the requirement's offline working set or synthetic evidence comparison.
 * @param {HTMLElement} host Empty region inside the requirement drawer.
 * @param {object} ctx PaymentGo state, persistence, navigation and UI helpers.
 * @param {object} item Requirement currently shown in the drawer.
 * @param {'work'|'evidence'} tab Active drawer section.
 */
export function renderWorkspace(host, ctx, item, tab) {
  const { state, icon } = ctx
  const esc = value => ctx.esc(String(value ?? ''))
  const views = ctx.ui.workspace ??= {}
  const ui = views[item.id] ??= { expanded: {} }
  const data = state.workspaces?.[item.id] ?? initialBindings(item.id)
  // The studio creates the seeded project lazily on first visit.
  const project = state.studio?.projects?.[item.id] ?? (item.id === 'PG-251' ? { bound: true } : undefined)
  const view = {
    ui, data, item, icon, esc, project, revision: project?.versions?.at(-1),
    sample: Object.hasOwn(examples, item.id) ? examples[item.id] : generalExample,
    mode: ui.mode ?? (item.id === 'PG-253' ? 'duplicate' : 'match'), api: ui.api ?? 'clone',
  }
  host.innerHTML = `<div class="wsp-root" data-wsp-item="${esc(item.id)}">${tab === 'work' ? work(view) : evidence(view)}</div>`
  const root = host.firstElementChild
  const active = () => host.firstElementChild === root && ctx.ui.workspace?.[item.id] === ui
  function repaint(selector) {
    for (const detail of root.querySelectorAll('[data-wsp-detail]')) {
      ui.expanded[detail.dataset.wspDetail] = detail.open
    }
    renderWorkspace(host, ctx, item, tab)
    host.querySelector(selector)?.focus({ preventScroll: true })
  }
  function save(message, selector) {
    const resources = state.workspaces ??= {}
    resources[item.id] = data
    ctx.save()
    repaint(selector)
    ctx.toast(message)
  }
  for (const detail of root.querySelectorAll('[data-wsp-detail]')) {
    detail.ontoggle = () => {
      if (active()) ui.expanded[detail.dataset.wspDetail] = detail.open
    }
  }
  const input = root.querySelector('[data-wsp-alias]')
  if (input) {
    input.oninput = () => {
      if (!active()) return
      ui.alias = input.value
      input.setCustomValidity('')
    }
    root.querySelector('[data-wsp-form]').onsubmit = event => {
      event.preventDefault()
      if (!active()) return
      const alias = input.value.trim()
      if (!/^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,31}$/u.test(alias)) {
        input.setCustomValidity('请填 1 至 32 个字的目录别名，可使用文字、数字、空格、下划线或短横线，请勿粘贴路径。')
        input.reportValidity()
        return
      }
      data.alias = alias
      delete ui.alias
      save('工作目录别名已保存', '[data-wsp-alias]')
    }
  }
  root.onchange = event => {
    if (!active() || !event.target.matches('[data-wsp-api]')) return
    ui.api = event.target.value
    repaint('[data-wsp-api]')
  }
  root.onclick = event => {
    const button = event.target.closest('button')
    if (!active() || !button || !root.contains(button)) return
    if (button.hasAttribute('data-wsp-open')) return ctx.go('studio', { id: item.id, tab: 'preview' })
    if (button.hasAttribute('data-wsp-clear')) {
      data.alias = ''
      delete ui.alias
      return save('已解除目录关联', '[data-wsp-alias]')
    }
    const { wspBind: key, wspMode: mode } = button.dataset
    if (mode && Object.hasOwn(scenarios, mode)) {
      ui.mode = mode
      return repaint(`[data-wsp-mode="${mode}"]`)
    }
    if (!key) return
    if (key === 'prototype') {
      data.prototype = data.prototype === false
      return save(data.prototype ? '已关联原型' : '已解除展示关联，工坊版本保留', '[data-wsp-bind="prototype"]')
    }
    for (const [, , group, options] of resourceGroups) {
      const selected = options.find(([id]) => id === key)
      if (!selected) continue
      const on = data[group].includes(key)
      data[group] = on ? data[group].filter(id => id !== key) : [...data[group], key]
      return save((on ? '已解除关联 · ' : '已绑定 · ') + selected[1], `[data-wsp-bind="${key}"]`)
    }
  }
}
