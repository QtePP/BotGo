import { replyDraft, matchesReply } from '../runtime/plugins/desk/reply.mjs'
import {
  getRelaySummary, inboxFor, makeSample, newRelay, previewFor,
  questions, samples, stepRelay, threadFor,
} from './relay-rules.mjs'

export { getRelaySummary }

function historyOf(ctx,id) {
  const draft=replyDraft(ctx.state,id)
  const runs=ctx.live?.().replyRuns ?? []
  return {draft,run:runs.find(r=>matchesReply(draft?.resume,r))}
}

function renderDestination(ctx,id) {
  const {esc,icon}=ctx
  const {draft,run}=historyOf(ctx,id)
  if(!draft)return '<small>发问时没有唯一会话，或关联已失效。结论只保留在本机。</small>'
  if(!run)return `<button type="button" class="pg-btn primary" data-rly="continue" data-id="${esc(id)}" data-ref="${esc(draft.resume.questionId)}">
    ${icon('chat',15)}在原会话继续</button>
    <small>只打开已绑定的 DSH 草稿，需本人确认发送。</small>`
  const complete=run.status==='completed'&&run.runReceiptId
  const status=complete?'本机 DSH 已完成此回合':run.status==='running'?'DSH 正在执行':
    run.status==='reserved'?'等待 DSH 记录本次输入':'未能核实执行结果'
  return `<div data-rly-run="${esc(run.status)}">
    <b>${esc(status)}</b>
    <button type="button" class="pg-btn quiet" data-rly="open-run" data-id="${esc(id)}" data-ref="${esc(run.questionId)}">${icon('chat',15)}查看原会话</button>
    <small>${complete?'本地回执 '+esc(run.runReceiptId.slice(0,17))+'… · 仅证实该会话回合结束':'请核对原会话，不会再次提交。'}</small>
    <details><summary>消息与回合凭据</summary>
      <small>原问题 ${esc(run.questionId)} · 回复 ${esc(run.messageId)} · ${esc(run.issueId)} ${esc(run.version)}</small>
      <small>DSH 请求 ${esc(run.requestId)}</small>
      ${complete?`<small>回合 ${run.turn} · 开始 #${run.startSeq} → 用户 #${run.userSeq} → 助手 #${run.assistantSeq} → 结束 #${run.endSeq}</small>
      <small>本地派生 runReceiptId</small><code style="overflow-wrap:anywhere;white-space:normal">${esc(run.runReceiptId)}</code>`:''}
    </details></div>`
}

/** Only refresh the receipt slot. Do not reset a preview or move the active input. */
export function refreshReplyRuns(host,ctx) {
  for(const slot of host.querySelectorAll('[data-rly-destination]')){
    const id=slot.dataset.rlyDestination
    const {run}=historyOf(ctx,id)
    const state=run?.status||''
    if((slot.querySelector('[data-rly-run]')?.dataset.rlyRun||'')===state)continue
    slot.innerHTML=renderDestination(ctx,id)
    const badge=slot.closest('[data-rly-thread]')?.querySelector('.rly-status')
    if(badge)badge.textContent=badgeFor(run)
  }
}

function badgeFor(run) {
  return run?.status==='completed'?'本轮已结束':run?.status==='running'?'续接中':run?'待核对':'待人工续接'
}

/** Render the local rehearsal in the existing to-do view. */
export function renderRelay(host, ctx) {
  const { esc, icon, state } = ctx
  const ui = ctx.ui.relay ??= { sample: 'plain' }
  const relay = state.relay || newRelay()
  const items = state.items
  const inbox = inboxFor(relay)
  const sample = makeSample(relay, items, ui.sample)
  const canReplay = relay.backlog.length || relay.events.some(event => event.kind === 'incoming')

  function button(action, label, { id = '', ref = '', glyph = '', style = '', disabled = false } = {}) {
    return `<button type="button" class="pg-btn ${style}" data-rly="${action}" data-id="${esc(id)}"
      ${ref ? `data-ref="${esc(ref)}"` : ''} ${disabled ? 'disabled' : ''}>${glyph ? icon(glyph, 15) : ''}${esc(label)}</button>`
  }

  function preview(draft) {
    return `<div class="rly-preview" role="group" aria-label="本人预览">
      <strong>我 → 林然（产品）</strong><span>团队普通私聊 · 仅本机演练</span>
      <small>${esc(draft.issue)} ${esc(draft.version)} · 会话 ${esc(draft.sessionId || '未绑定，仅保留本机结论')}</small>
      ${draft.ref ? `<small>引用林然的回复 ${esc(draft.ref)}</small>` : ''}
      <p>${esc(draft.text)}</p>
      <div class="rly-line rly-end">
        ${button('cancel', '取消', { id: draft.issue, ref: draft.id, style: 'quiet' })}
        ${button('confirm', '本人确认，模拟发送', { id: draft.issue, ref: draft.id, glyph: 'send', style: 'primary' })}
      </div>
    </div>`
  }

  function thread({ id, subject, ask }) {
    const { item, sent, answer, receipt, read, closed, inactive } = threadFor(relay, items, id)
    if (!item) return ''
    const draft = previewFor(relay, items, id, ui.preview?.issue === id ? ui.preview.wording : undefined)
    const showPreview = draft && ui.preview && Object.keys(draft).every(key => ui.preview[key] === draft[key])
    const badge = inactive ? '需求已结束' : closed ? '问题已关闭' : answer ? badgeFor(historyOf(ctx,id).run) : sent ? '等林然回复' : '待本人确认'
    const bound = item.sessionId?.trim()
    const session = bound ? `<code title="${esc(bound)}">${esc(bound)}</code>` : '待绑定'
    return `<article class="rly-thread" data-rly-thread="${esc(id)}">
      <div class="rly-line">
        <button class="rly-jump" type="button" data-rly="issue" data-id="${esc(id)}">${esc(id)} ${icon('right', 13)}</button>
        <strong>${esc(subject)}</strong><span class="rly-muted">${esc(item.version)}</span>
        <span class="rly-status ${answer ? 'rly-received' : ''}">${badge}</span>
      </div>
      <p>${esc(sent?.wording === 'same' ? sent.text : ask)}</p>
      ${sent ? `<div class="rly-ref">${icon('link', 13)} 林然 · 已模拟发问 ${esc(sent.id)}</div>` : ''}
      ${answer ? `<div class="rly-conclusion">
        <div class="rly-line"><strong>林然的结论</strong><small>引用 ${esc(answer.ref)} → ${esc(id)}</small></div>
        <p>${esc(answer.text)}</p>
        <div class="rly-line">
          <div data-rly-destination="${esc(id)}">${renderDestination(ctx,id)}</div>
          ${read ? '<small>已查看</small>' : button('read', '标为已查看', { id: answer.id, style: 'quiet' })}
        </div>
      </div>` : ''}
      <div class="rly-line rly-footer">
        <span class="rly-session">${icon('chat', 14)} 原会话 ${session}</span>
        ${sent && !inactive ? button(closed ? 'reset' : 'close', closed ? '重置此题' : '关闭问题',
          { id, ref: sent.id, style: 'quiet' }) : ''}
        ${draft && !sent && !showPreview ? button('preview-same', '预览同文提问', { id, style: 'quiet' }) : ''}
        ${receipt ? '<small>已模拟回执</small>' :
          answer && relay.manual ? '<small>本人已接管，暂停拟稿</small>' :
          relay.offline && (!sent || answer) ? '<small>离线中，暂停发送</small>' :
          draft && !showPreview ? button('preview', answer ? '预览回执' : '预览私聊',
            { id, glyph: 'send', style: answer ? 'quiet' : '' }) : ''}
      </div>
      ${closed ? '<small>原引用已停用。迟来的回复只保留在处理记录中。</small>' : ''}
      ${showPreview ? preview(ui.preview) : ''}
    </article>`
  }

  function simulation() {
    const options = samples.map(([key, label]) => {
      const disabled = !makeSample(relay, items, key)
      const closed = questions.some(q => q.id === key) && threadFor(relay, items, key).closed
      return `<option value="${esc(key)}" ${ui.sample === key ? 'selected' : ''} ${disabled ? 'disabled' : ''}>
        ${esc(label)}${disabled ? '（待发问）' : closed ? '（已关闭）' : ''}</option>`
    }).join('')
    const sender = sample?.author === 'automatic' ? '林然的助手' : sample?.name
    return `<section class="pg-card rly-side">
      <div class="rly-line">
        <h3>模拟收件</h3>
        ${button('offline', relay.offline ? '恢复并补读（' + relay.backlog.length + '）' : '模拟离线',
          { glyph: relay.offline ? 'refresh' : 'pause', style: 'quiet' })}
      </div>
      <label class="rly-select">选择同事的回复
        <select class="pg-input" data-rly="sample">${options}</select>
      </label>
      ${sample ? `<div class="rly-message">
        <small>${esc(sender)} · ${sample.ref ? '引用 ' + esc(sample.ref) + ' · ' + esc(sample.issue) + ' ' + esc(sample.version) : '未引用任何消息'}</small>
        <p>${esc(sample.text)}</p>
      </div>` : ''}
      <div class="rly-line">
        ${button('simulate', relay.offline ? '放入离线队列' : '模拟收到', { glyph: 'chat', style: 'primary', disabled: !sample })}
        ${button('replay', '重复补读', { glyph: 'refresh', style: 'quiet', disabled: !canReplay })}
      </div>
      <small>${relay.offline ? '模拟离线中，恢复后按消息编号去重。' : '先确认私聊，再选择引用。重复补读不会新增待办。'}</small>
      <div class="rly-inbox">
        <div class="rly-line"><h3>待我分拣</h3><span class="rly-count">${inbox.length}</span></div>
        ${inbox.length ? inbox.map(event => `<div class="rly-inbox-row">
          <small>${esc(event.name)} · ${esc(event.id)}</small>
          <p>${esc(event.text)}</p><small>${esc(event.detail)}</small>
          ${button('read', '标为已查看', { id: event.id, style: 'quiet' })}
        </div>`).join('') : '<small>没有待分拣的消息。无引用的回复留在这里，助手不会猜测归属。</small>'}
      </div>
    </section>`
  }

  function history(event) {
    const incoming = event.kind === 'incoming'
    const outbound = event.kind === 'question' || event.kind === 'receipt'
    const who = incoming ? (event.author === 'automatic' ? '林然的助手' : event.name) + ' → 我' :
      outbound ? '我 → 林然' : '我的汇报助手'
    const info = [event.id, event.ref && '引用 ' + event.ref, event.issue, event.version].filter(Boolean)
    const glyph = event.route === 'held' ? 'shield' : incoming ? 'chat' : outbound ? 'send' : 'bot'
    return `<li class="rly-event" data-rly-route="${esc(event.route || event.kind)}">
      <span class="rly-marker">${icon(glyph, 14)}</span>
      <div><div class="rly-line"><strong>${esc(who)}</strong><span>${esc(event.detail)}</span></div>
        ${event.text ? `<p>${esc(event.text)}</p>` : ''}
        ${info.length ? `<small>${esc(info.join(' · '))}</small>` : ''}
      </div>
      <time>${esc(event.at)}</time>
    </li>`
  }

  host.innerHTML = `<div class="rly-root">
    <div class="rly-top">
      <div class="rly-identity">${icon('bot', 22)}</div>
      <div>
        <div class="rly-line"><strong>我的汇报助手</strong><span class="rly-tag">离线演练 · 不会实发</span></div>
        <p>汇报只留在本人设备。团队私聊仅用于模拟与同事的普通私聊。</p>
        <small>${relay.manual ? '本人已接管，自动回复已暂停。' : '自动回复只拟回执，每条都需本人预览确认。'}助手不会审批或自动续接。</small>
      </div>
      ${button('manual', relay.manual ? '交回自动回复' : '本人接管', { glyph: relay.manual ? 'play' : 'pause' })}
    </div>
    <div class="rly-grid">
      <section class="pg-card rly-threads">
        <div class="rly-line rly-heading"><h3>我与林然的私聊</h3><span class="rly-muted">产品 · 同一位联系人</span></div>
        <small>先在 SuperAgent 分别绑定两条需求，再逐条确认同文提问。关闭问题后仍可模拟迟到回复。</small>
        ${questions.map(thread).join('')}
      </section>
      ${simulation()}
    </div>
    <section class="pg-card rly-history">
      <div class="rly-line"><h3>本机处理记录</h3><span class="rly-muted">最近在前 · ${relay.events.length} 条</span></div>
      ${relay.events.length ? `<ol>${relay.events.slice().reverse().map(history).join('')}</ol>` :
        '<p>确认私聊或模拟收件后，可在这里查看每条消息的引用和去向。</p>'}
    </section>
  </div>`
  const root = host.querySelector('.rly-root')

  function redraw(action, id = '') {
    ui.focus = { action, id }
    renderRelay(host, ctx)
  }
  if (ui.focus) {
    const target = Array.from(root.querySelectorAll('[data-rly]')).find(node =>
      node.dataset.rly === ui.focus.action && (node.dataset.id || '') === ui.focus.id)
    target?.focus()
    ui.focus = null
  }
  const attached = () => root.isConnected !== false && host.querySelector('.rly-root') === root

  root.onchange = event => {
    if (!attached() || event.target.dataset.rly !== 'sample') return
    ui.sample = event.target.value
    redraw('sample')
  }
  root.onkeydown = event => {
    if (event.key === 'Escape' && ui.preview) {
      event.stopPropagation()
      act('cancel', ui.preview.issue, ui.preview.id)
    }
  }
  root.onclick = event => {
    const control = event.target.closest('button[data-rly]')
    if (!control || control.disabled) return
    const { rly: type, id, ref } = control.dataset
    act(type, id, ref)
  }
  function act(type, id, ref) {
    if (!attached()) return
    const current = state.relay || newRelay()
    if (type === 'issue') return ctx.issue(id)
    if (type === 'continue' || type === 'open-run') {
      const { draft, run } = historyOf(ctx,id)
      if (!draft || (ref && ref !== draft.resume.questionId)) return ctx.toast('请先核对原会话、引用及需求版本')
      if (run) return ctx.openDsh(run.sessionId)
      if (type === 'open-run') return ctx.toast('原回执暂不可用，请核对运行中心')
      return ctx.chat(id, draft.text, draft.resume)
    }
    if (type === 'preview' || type === 'preview-same') {
      ui.preview = previewFor(current, state.items, id, type === 'preview-same' ? 'same' : 'specific')
      if (!ui.preview) return ctx.toast('暂时无法预览，请核对当前状态')
      return redraw('cancel', id)
    }
    if (['confirm', 'cancel'].includes(type) && (ui.preview?.issue !== id || (ref && ref !== ui.preview.id))) return
    const action = { type, id, ref, key: ui.sample, preview: ui.preview }
    const result = stepRelay(current, state.items, action, new Date().toLocaleTimeString('zh-CN', { hour12: false }))
    const previewAction = ui.preview?.wording === 'same' ? 'preview-same' : 'preview'
    ui.preview = null
    if (result.relay !== current) {
      state.relay = result.relay
      if (type === 'close' && ctx.ui.agent?.resume?.questionId === ref && ctx.ui.agent.resume.issueId === id) {
        ctx.ui.agent = { id: '', draft: '' }
      }
      ctx.save()
    }
    if (type === 'confirm' && result.relay !== current) ui.sample = id
    if (type === 'reset' && ui.sample === id) ui.sample = 'plain'
    ui.focus = type === 'cancel' ? { action: previewAction, id } :
      type === 'close' ? { action: 'reset', id } : type === 'reset' ? { action: 'preview-same', id } :
      { action: type === 'confirm' || type === 'read' ? 'sample' : type, id: '' }
    ctx.render()
    ctx.toast(result.notice)
  }
}
