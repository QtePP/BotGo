/** Manual exchange of one synthetic scenario. No imported text is executable. */
import { addNote, seed } from '../ui/data.mjs'

const sample = structuredClone(seed().items.find(row => row.id === 'PG-251'))
const stories = ['首发卡片展示', '预约与取消', '开服提醒及下载', '状态切换与验收']
const pair = /^[0-9a-f]{8}-[0-9a-f]{4}$/
const ticket = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const day = 24 * 60 * 60 * 1000
const errors = {
  format: '格式不正确。这里只接受完整的 PGX1 固定样本码。',
  pair: '请输入对端显示的 13 位配对码。',
  self: '不能向本机发起委托，也不能接收自己生成的码。',
  target: '目标配对码与本机不一致。',
  time: '交接码已过期或时间异常，请核对两端时钟。有效期为 24 小时。',
  unknown: '没有找到发给该端的对应委托。',
  duplicate: '这份交接已登记，未重复处理。',
  conflict: '本机已有同名需求、修改中的原型或其他委托。为保留现有工作，已停止接收。',
  review: '内容已变更，请重新预览并确认。',
  trace: '尚未看到本次接收会话中匹配的工具调用和成功返回。请先手动发送核对请求，再检查记录。',
  save: '本机保存失败，请刷新并核对记录。暂时不要传递任何码。',
}
const actions = {
  issue: '生成委托码，等待手工转交',
  accept: '本人已接收，生成 SE-251 和 4 条 Story',
  receipt: '本机工具已返回，生成合成回执码',
  received: '本人已登记对端自报，未自动更新需求',
}

export function makeTransfer() {
  return { installation: crypto.randomUUID(), offers: [], accepted: null, history: [] }
}

export function pairingCode(data) {
  return data.installation.slice(0, 13)
}

// A UUIDv7 carries the creation time without adding an arbitrary data field to the code.
function newTicket(now) {
  const ms = now.toString(16).padStart(12, '0')
  return ms.slice(0, 8) + '-' + ms.slice(8) + '-7' + crypto.randomUUID().slice(15)
}

function validTime(id, now) {
  const issued = parseInt(id.slice(0, 13).replace('-', ''), 16)
  return issued <= now && now < issued + day
}

function code(kind, from, to, id) {
  if (!['H', 'R'].includes(kind) || !pair.test(from) || !pair.test(to) || !ticket.test(id)) return ''
  return ['PGX1', kind, sample.id, from, to, id].join('.')
}

function update(state, change, kind, id, now, extra = {}) {
  const history = [{ kind, id, at: now }, ...state.transfer.history]
  return { patch: { ...extra, transfer: { ...state.transfer, ...change, history } } }
}

/** A repeated issue for the same active destination reuses the original ticket. */
export function issueTransfer(state, to, now = Date.now()) {
  const data = state.transfer
  if (typeof to !== 'string' || !pair.test(to)) return { error: 'pair' }
  if (to === pairingCode(data)) return { error: 'self' }
  const previous = data.offers.find(row => row.to === to && validTime(row.id, now))
  if (previous) return { existing: previous.id }
  const row = { id: newTicket(now), to }
  return update(state, { offers: [row, ...data.offers] }, 'issue', row.id, now)
}

function sameValue(left, right) {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  return Array.isArray(left) === Array.isArray(right) && Object.keys(left).length === Object.keys(right).length &&
    Object.keys(left).every(key => Object.hasOwn(right, key) && sameValue(left[key], right[key]))
}

function available(state) {
  const rows = state.items.filter(item => item.id === sample.id || item.title === sample.title)
  if (rows.length > 1 || state.transfer.accepted) return false
  if (state.studio?.cards?.some(card => card.issueId === sample.id &&
      (card.status === 'accepted' || card.status === 'pending' || card.receiverSessionId))) return false
  const project = state.studio?.projects?.[sample.id]
  if (project && (project.draft || project.edits?.length || project.versions?.length !== 1 ||
      !sameValue(project.versions[0], { version: 1, copy: {
        title: '逐星山谷', blurb: '穿过极光，点亮沉睡的星图。', idle: '立即预约', reserved: '已预约', released: '立即下载',
      } }))) return false
  if (!rows.length) return true
  const item = rows[0]
  const expected = { ...sample, sessionId: item.sessionId }
  if (typeof item.sessionId !== 'string') return false
  if (item.sessionId && item.notes?.length === 1 && Number.isFinite(Date.parse(item.modified))) {
    expected.modified = item.modified
    expected.notes = [{ at: item.modified, note: '已绑定独立的本机会话' }]
  }
  return sameValue(item, expected)
}

/** Decode only the exact finite protocol. Preview never mutates the board. */
export function inspectTransfer(state, raw, now = Date.now()) {
  if (typeof raw !== 'string' || raw.length !== 78) return { error: 'format' }
  const [, kind, , from, to, id] = raw.split('.')
  if (code(kind, from, to, id) !== raw) return { error: 'format' }
  const data = state.transfer
  const local = pairingCode(data)
  if (from === local || from === to) return { error: 'self' }
  if (to !== local) return { error: 'target' }
  if (!validTime(id, now)) return { error: 'time' }
  if (kind === 'H') {
    if (data.accepted?.id === id && data.accepted.from === from) return { error: 'duplicate' }
    if (!available(state)) return { error: 'conflict' }
  } else {
    const offer = data.offers.find(row => row.id === id && row.to === from)
    if (!offer) return { error: 'unknown' }
    if (offer.received) return { error: 'duplicate' }
  }
  return { kind, from, to, id }
}

/** Recheck the preview on confirmation. Only local constants populate Studio objects. */
export function acceptTransfer(state, raw, preview, live, now = Date.now()) {
  if (!preview || raw !== preview) return { error: 'review' }
  const decoded = inspectTransfer(state, raw, now)
  if (decoded.error) return decoded
  const { id, from, kind } = decoded
  if (kind === 'R') {
    const offers = state.transfer.offers.map(row => row.id === id ? { ...row, received: true } : row)
    return update(state, { offers }, 'received', id, now)
  }
  const card = {
    id: 'H-' + crypto.randomUUID(), issueId: sample.id, kind: 'delegate', status: 'accepted', version: 1,
    from: '联调发起方', to: '本机接收方 · 研发负责人', message: '核对首发卡片固定样本。仅本地演练。',
    seId: 'SE-251', receiverSessionId: '',
  }
  const original = state.items.find(row => row.id === sample.id) || sample
  const item = {
    ...original, notes: [...original.notes], criteria: [...original.criteria], owner: '本机接收方', stage: 'build', health: 'active',
    se: { id: card.seId, title: sample.title }, next: '已生成合成方案和 4 条 Story，待本人核对交接',
    stories: stories.map((title, index) => ({ id: 'ST-251-' + (index + 1), title, stage: 'build' })),
  }
  const items = state.items.includes(original) ? state.items.map(row => row === original ? item : row) : [item, ...state.items]
  const studio = { ...state.studio, cards: [...(state.studio?.cards || []), card] }
  const board = { items, studio, activities: [...(state.activities || [])] }
  addNote(board, item, '本人已确认接收双端演练样本，独立接收会话待创建')
  const after = Math.max(0, ...(live?.trace || []).map(event => event.id).filter(Number.isSafeInteger))
  return update(state, { accepted: { id, from, cardId: card.id, after } }, 'accept', id, now, board)
}

function localCard(state) {
  const accepted = state.transfer.accepted
  const cards = state.studio?.cards?.filter(row => row.id === accepted?.cardId)
  const card = cards?.length === 1 && cards[0]
  return card?.kind === 'delegate' && card.status === 'accepted' && card.issueId === sample.id ? card : null
}

/** The latest handoff call must have exactly one later success in its own receiver session. */
export function transferEvidence(state, live) {
  const card = localCard(state)
  const sid = card?.receiverSessionId
  if (typeof sid !== 'string' || !sid.trim() || live?.connected === false || !Array.isArray(live?.trace) || sid === state.personal ||
      state.items.some(item => item.sessionId === sid) ||
      state.studio.cards.some(row => row !== card && row.receiverSessionId === sid)) return null
  const rows = live.trace.filter(row => row.session === sid && Number.isSafeInteger(row.id) &&
    row.id > state.transfer.accepted.after && (row.type === 'tool/call' || row.type === 'tool/result'))
  const call = rows.filter(row => row.type === 'tool/call' && row.tool === 'paymentgo_handoff')
    .sort((a, b) => b.id - a.id)[0]
  if (typeof call?.correlation !== 'string' || !call.correlation.trim()) return null
  const related = rows.filter(row => row.correlation === call.correlation)
  const result = related.find(row => row.type === 'tool/result')
  if (related.length !== 2 || result?.status !== 'returned' || result.id <= call.id ||
      (result.tool && result.tool !== call.tool) || result.seq <= call.seq) return null
  return { call: call.id, result: result.id }
}

export function draftReceipt(state, live, now = Date.now()) {
  const accepted = state.transfer.accepted
  const evidence = transferEvidence(state, live)
  if (!accepted || !evidence) return { error: 'trace' }
  if (!validTime(accepted.id, now)) return { error: 'time' }
  if (sameValue(evidence, accepted.evidence)) return { existing: accepted.id }
  return update(state, { accepted: { ...accepted, evidence } }, 'receipt', accepted.id, now)
}

/** Mount the manual exercise in Studio. Navigation opens a draft and never submits it. */
export function renderTransfer(host, ctx) {
  const { state, esc, icon } = ctx
  const ui = ctx.ui.transfer ??= {}
  const failure = () => {
    ui.failed = true
    ui.error = 'save'
    ctx.render()
  }
  if (!state.transfer) {
    state.transfer = makeTransfer()
    Promise.resolve(ctx.save()).then(ok => { if (ok === false) failure() }, failure)
  }
  const data = state.transfer
  const local = pairingCode(data)
  const accepted = data.accepted
  const card = localCard(state)
  const live = ctx.live()
  const evidence = transferEvidence(state, live)
  const offer = data.offers.find(row => row.id === ui.offer) || data.offers[0]
  const preview = ui.preview ? inspectTransfer(state, ui.preview) : null
  const ready = accepted?.evidence && evidence && sameValue(accepted.evidence, evidence)
  const lastReceived = data.offers.find(row => row.received)
  const button = (key, title, primary = false) => `<button type="button" data-xfer="${key}"
    class="pg-btn ${primary ? 'primary' : ''}" ${ui.failed ? 'disabled' : ''}>${title}</button>`
  const output = (key, title, value) => `<label class="xfer-code">${title}
    <textarea class="pg-input" data-xfer="${key}" readonly rows="3" spellcheck="false">${esc(value)}</textarea></label>`
  const history = data.history.map(entry => `<li>
    <time>${esc(new Date(entry.at).toLocaleString('zh-CN', { hour12: false }))}</time>
    <span>${esc(actions[entry.kind])}</span><code>${esc(entry.id.slice(-8))}</code>
  </li>`).join('')
  host.innerHTML = `<section class="xfer-root">
    <div class="xfer-intro">
      <div><h3>${icon('shield', 18)} 固定样本 · PG-251</h3>
        <p>两个独立工作台手工传码。配对码只用于区分安装，不能证明身份或授权。</p>
        <p>只交换首发卡片演练编号，24 小时有效。内容不可信，须本人核对。</p>
      </div>
      <label class="xfer-pair">本机配对码
        <input class="pg-input" data-xfer="pair" value="${ui.failed ? '' : esc(local)}" readonly>
      </label>
    </div>
    ${ui.error ? `<p class="xfer-error" role="alert">${esc(errors[ui.error])}</p>` : ''}
    <div class="xfer-grid">
      <section class="pg-card xfer-box">
        <h3>${icon('send')} 发起委托</h3>
        <p>向接收方索取配对码。只生成样本码，不传输文档、会话或个人信息。</p>
        <label>对端配对码
          <input class="pg-input" data-xfer="target" autocomplete="off" spellcheck="false" maxlength="64"
            placeholder="输入接收方的 13 位配对码" value="${esc(ui.target || offer?.to || '')}">
        </label>
        <div class="xfer-line">${button('issue', '生成委托码', !offer)}</div>
        ${offer && !ui.failed ? validTime(offer.id, Date.now()) ?
          output('outgoing', '委托码 · 交给 ' + esc(offer.to), code('H', local, offer.to, offer.id)) :
          '<p>上一份委托已过期，请重新生成。</p>' : ''}
        ${lastReceived && !ui.failed ? `<div class="xfer-note" data-xfer="received">
          <strong>已登记合成回执 · ${esc(lastReceived.to)}</strong>
          <p>对端自报 SE-251 和 4 条 Story 已核对。来源未经验证，未变更需求或审批状态。</p>
        </div>` : ''}
      </section>
      <section class="pg-card xfer-box">
        <h3>${icon('file')} 收到委托或回执</h3>
        <p>请使用本页生成的完整演练码。只有确认后才会在本机登记。</p>
        <label>收到的码
          <textarea class="pg-input" data-xfer="incoming" autocomplete="off" spellcheck="false" maxlength="768"
            rows="3" placeholder="输入以 PGX1 开头的码">${esc(ui.preview || '')}</textarea>
        </label>
        <div class="xfer-line">${button('preview', '预览来码')}</div>
        ${preview && !preview.error ? `<div class="xfer-note" data-xfer-review>
          <strong>${preview.kind === 'H' ? '接收首发卡片样本' : '登记合成回执'} · PG-251</strong>
          <p>${esc(preview.from)} → ${esc(local)}</p>
          <p>${preview.kind === 'H' ?
            '将在本机把默认样本转入开发，创建委托卡、SE-251 和 4 条 Story。核对时另建接收会话。' :
            '对端自报已核对样本。确认只登记这份声明，无法证明对端实际执行。'}</p>
          <div class="xfer-line">${button('accept', '本人确认接收', true)}${button('cancel', '取消')}</div>
        </div>` : ''}
      </section>
    </div>
    ${accepted && card && !ui.failed ? `<section class="pg-card xfer-box xfer-verify">
      <div class="xfer-line"><h3>${icon('checklist')} 本机接收方 · PG-251</h3>
        <span class="pg-pill" data-xfer="accepted">已接收</span></div>
      <p>SE-251 · 首发卡片展示、预约与取消、开服提醒及下载、状态切换与验收。</p>
      <p>${evidence ? '<strong data-xfer="verified">本机接收会话已记录对应的工具调用和成功返回。</strong>' :
        '在 SuperAgent 手动发送「核对交接 PG-251」，完成后回到这里检查本机工具记录。'}</p>
      <div class="xfer-line">${button('verify', '在本机核对', !evidence)}
        ${button('receipt', '检查记录并生成回执码', !!evidence)}</div>
      ${ready && validTime(accepted.id, Date.now()) ?
        output('reply', '合成回执码 · 交回 ' + esc(accepted.from), code('R', local, accepted.from, accepted.id)) : ''}
    </section>` : ''}
    <section class="pg-card xfer-box xfer-history"><h3>${icon('log')} 本机轨迹</h3>
      ${history ? '<ol>' + history + '</ol>' : '<p>生成或确认演练码后，此处按时间记录进度。不会自动发送或审批。</p>'}
    </section>
  </section>`

  const root = host.firstElementChild
  const field = key => root.querySelector('[data-xfer="' + key + '"]')
  const redraw = (error, focus) => {
    ui.error = error
    ui.focus = focus
    ctx.render()
  }
  if (ui.focus) {
    field(ui.focus)?.focus()
    ui.focus = null
  }
  root.oninput = event => {
    if (event.target.dataset.xfer === 'incoming') {
      ui.preview = ''
      root.querySelector('[data-xfer-review]')?.remove()
    }
  }
  root.onclick = async event => {
    const target = event.target.closest('[data-xfer]')
    if (!target || ui.failed || ui.saving || root !== host.firstElementChild || data !== state.transfer) return
    if (target.readOnly) return target.select()
    const action = target.dataset.xfer
    const raw = field('incoming').value
    let result
    if (action === 'issue') {
      const to = field('target').value
      result = issueTransfer(state, to)
      if (!result.error) {
        ui.target = to
        ui.offer = result.existing || result.patch.transfer.offers[0].id
      }
    } else if (action === 'preview') {
      const checked = inspectTransfer(state, raw)
      ui.preview = checked.error ? '' : raw
      return redraw(checked.error, checked.error ? 'incoming' : 'accept')
    } else if (action === 'cancel') {
      ui.preview = ''
      return redraw('', 'incoming')
    } else if (action === 'accept') {
      result = acceptTransfer(state, raw, ui.preview, ctx.live())
      ui.preview = ''
    } else if (action === 'verify' && card && localCard(state) === card) {
      return ctx.go('agent', { id: sample.id, assignment: card.id, draft: '核对交接 PG-251' })
    } else if (action === 'receipt') {
      result = draftReceipt(state, ctx.live())
    } else return
    if (result.error) return redraw(result.error)
    if (result.patch) {
      ui.saving = true
      const previous = new Map(Object.keys(result.patch).map(key => [key, state[key]]))
      Object.assign(state, result.patch)
      let saved
      try {
        saved = await ctx.save()
      } catch (error) {
        saved = false
      } finally {
        ui.saving = false
      }
      if (saved === false) {
        for (const [key, value] of previous) {
          if (state[key] !== result.patch[key]) continue
          if (value === undefined) delete state[key]
          else state[key] = value
        }
        return failure()
      }
    }
    redraw('', action === 'issue' ? 'outgoing' : action === 'receipt' ? 'reply' : 'verify')
  }
}
