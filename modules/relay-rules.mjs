import {
  answerText, currentQuestion, matchedAnswer, matchesSession, peer, questions, questionText,
} from '../runtime/plugins/desk/reply.mjs'

export { questions }
export const samples = [
  ['plain', '“可以” · 无引用'],
  ['PG-251', '引用 PG-251 · 详情返回曝光'],
  ['PG-253', '引用 PG-253 · 两个卡位计数'],
  ['stale', '引用旧版本'],
  ['stranger', '其他同事回复'],
  ['echo', '本人消息回声'],
  ['bot', '对方的自动回复'],
]

const replyBy = { [peer]: '林然', self: '我', other: '其他同事' }

export function newRelay() {
  return { manual: false, offline: false, events: [], backlog: [] }
}

function isRead(relay, id) {
  return relay.events.some(event => event.kind === 'read' && event.ref === id)
}

/** Match only the current issue version. A version change requires a fresh preview. */
export function threadFor(relay, items, id) {
  const current = currentQuestion(relay.events, items, id)
  const answer = matchedAnswer(relay, current)
  const receipt = answer && relay.events.find(event => event.kind === 'receipt' && event.ref === answer.id)
  return { ...current, answer, receipt, read: !!answer && isRead(relay, answer.id) }
}

export function inboxFor(relay) {
  return relay.events.filter(event => event.route === 'inbox' && !isRead(relay, event.id))
}

export function getRelaySummary(state) {
  const relay = state.relay
  if (!relay || (!relay.backlog.length && relay.events.every(e => e.kind === 'cancel-preview'))) {
    return { pending: 0, resolved: 0, latest: '' }
  }
  const threads = questions.map(q => threadFor(relay, state.items, q.id))
  const pending = inboxFor(relay).length + threads.filter(t =>
    !t.inactive && !t.closed && (!t.sent || (t.answer && !t.read))).length
  const resolved = threads.filter(t => t.answer).length
  const latest = relay.events.findLast(event => threads.some(t => t.answer === event) || event.route === 'inbox')
  return { pending, resolved, latest: latest?.detail || (relay.backlog.length ? '离线消息待补读' : '') }
}

function nextId(relay) {
  const seen = new Set([...relay.events, ...relay.backlog].map(event => event.id))
  let key, offset = relay.events.length + relay.backlog.length
  do { key = 'WL-' + String(++offset).padStart(3, '0') } while (seen.has(key))
  return key
}

/** Freeze the full recipient, reference and wording before asking the user to confirm. */
export function previewFor(relay, items, id, wording = 'specific') {
  const { question, item, sent, answer, receipt, closed, inactive } = threadFor(relay, items, id)
  if (!question || !item?.version || relay.offline || closed || inactive || !['specific', 'same'].includes(wording)) return null
  const common = { id: nextId(relay), issue: id, version: item.version, to: peer, sessionId: item.sessionId || '' }
  if (!sent) {
    return { ...common, kind: 'question', ref: '', wording,
      text: questionText(question, item.version, wording) }
  }
  if (!answer || receipt || relay.manual) return null
  return { ...common, kind: 'receipt', ref: answer.id,
    text: '收到，谢谢！' + id + ' 的这条回复我会再核对。' }
}

/** Produce a selectable example. The error cases quote the most recent confirmed question. */
export function makeSample(relay, items, key) {
  if (!samples.some(([value]) => value === key)) return null
  const selected = questions.find(q => q.id === key)
  const sent = key === 'plain' ? undefined : selected ? threadFor(relay, items, key).sent :
    relay.events.findLast(event => event.kind === 'question')
  if (key !== 'plain' && !sent) return null
  const from = key === 'echo' ? 'self' : key === 'stranger' ? 'other' : peer
  const ref = sent?.id || ''
  const version = key === 'stale' ? '旧版 ' + sent.version : ref ? sent.version : ''
  return {
    id: nextId(relay), from, author: key === 'bot' ? 'automatic' : 'human',
    name: replyBy[from], ref, version, issue: ref ? sent.issue : '', sessionId: ref ? sent.sessionId : '',
    text: selected ? answerText(selected, sent.wording) : key === 'bot' ? '自动回复，已收到。' : key === 'echo' ? sent.text : '可以',
  }
}

function classify(relay, items, message) {
  const hold = detail => ({ route: 'held', detail })
  const inbox = detail => ({ route: 'inbox', detail })
  if (message.from === 'self') return hold('本人回声已忽略')
  if (message.from !== peer) return hold('发件人不符，已隔离')
  if (message.author !== 'human') return hold('自动消息已拦截，不触发回执')
  if (!message.ref) return inbox('无引用，仅放入我的待办')
  const originals = relay.events.filter(event => event.id === message.ref)
  const original = originals.length === 1 && originals[0].kind === 'question' && originals[0]
  if (!original || original.to !== message.from || original.issue !== message.issue) {
    return hold('引用与原问题不符，已隔离')
  }
  const current = threadFor(relay, items, original.issue)
  if (current.inactive || current.closed || relay.events.some(e => e.ref === original.id && (e.kind === 'close' || e.kind === 'reset'))) {
    return hold('原问题已关闭，已隔离，不会转给其他会话')
  }
  if (!matchesSession(original, message) || original.sessionId !== (current.item.sessionId || '') ||
      (original.sessionId && items.some(item => item !== current.item && item.sessionId === original.sessionId))) {
    return hold('原会话绑定不符，已隔离')
  }
  if (original.version !== message.version || current.sent?.id !== original.id) {
    return hold('版本已过期，已隔离')
  }
  if (current.answer) return inbox('同一问题有后续回复，待本人核对')
  if (message.text !== answerText(current.question, original.wording)) return inbox('回复内容待本人核对')
  return { route: 'matched', detail: original.issue + ' 已收到结论，待人工续接' }
}

function append(relay, event, at) {
  return { ...relay, events: [...relay.events, { ...event, at }] }
}

/** New deliveries and offline replays share the same message-ID check. */
export function receive(relay, items, message, at) {
  if (typeof message?.id !== 'string' || !message.id || message.id.trim() !== message.id ||
    message.id.length > 180 || relay.events.some(e => e.id === message.id) ||
    relay.backlog.some(e => e.id === message.id)) {
    return { relay, notice: '已跳过重复消息，未新增待办' }
  }
  if (relay.offline) {
    return { relay: { ...relay, backlog: [...relay.backlog, message] }, notice: '已留在离线队列，恢复后补读' }
  }
  const result = classify(relay, items, message)
  const event = { ...message, kind: 'incoming', ...result }
  return { relay: append(relay, event, at), notice: result.detail }
}

/** A transition only returns local state. It cannot send text, approve work or alter an issue. */
export function stepRelay(relay, items, action, at) {
  const record = (change, event) => ({
    relay: append({ ...relay, ...change }, event, at), notice: event.detail,
  })
  switch (action.type) {
    case 'cancel':
    case 'confirm': {
      const draft = previewFor(relay, items, action.preview?.issue, action.preview?.wording)
      if (!draft || (action.id && action.id !== draft.issue) || Object.keys(draft).some(key => draft[key] !== action.preview[key])) {
        return { relay, notice: '预览已失效，请重新预览' }
      }
      if (action.type === 'cancel') {
        return record({}, { kind: 'cancel-preview', id: draft.id, issue: draft.issue, detail: '本人取消预览，未发送' })
      }
      const detail = draft.issue + (draft.kind === 'question' ? ' 已模拟发问，等林然回复' : ' 已模拟发送回执')
      return record({}, { ...draft, detail })
    }
    case 'close':
    case 'reset': {
      const { sent, closed, inactive } = threadFor(relay, items, action.id)
      if (!sent || sent.id !== action.ref || inactive || closed !== (action.type === 'reset')) {
        return { relay, notice: '原问题已变更，请核对问题编号' }
      }
      return record({}, {
        kind: action.type, ref: sent.id, issue: sent.issue, version: sent.version, sessionId: sent.sessionId,
        detail: closed ? '此题已重置，重新发问将使用新编号' : '此题已关闭，原引用不再有效',
      })
    }
    case 'simulate': {
      const message = makeSample(relay, items, action.key)
      if (!message) return { relay, notice: '请先预览并确认对应的模拟私聊' }
      return receive(relay, items, message, at)
    }
    case 'manual':
      return record({ manual: !relay.manual }, {
        kind: 'mode', detail: relay.manual ? '已交回自动回复，仅自动拟稿' : '本人已接管，暂停自动拟稿',
      })
    case 'offline': {
      if (!relay.offline) {
        return record({ offline: true }, { kind: 'mode', detail: '开始模拟离线，暂停收发' })
      }
      const messages = relay.backlog
      const result = record({ offline: false, backlog: [] }, {
        kind: 'mode', detail: '模拟恢复，补读 ' + messages.length + ' 条消息',
      })
      for (const message of messages) {
        result.relay = receive(result.relay, items, message, at).relay
      }
      return result
    }
    case 'replay': {
      const last = relay.backlog.at(-1) || relay.events.findLast(event => event.kind === 'incoming')
      return last ? receive(relay, items, last, at) : { relay, notice: '暂时没有消息可补读' }
    }
    case 'read': {
      const message = relay.events.find(event => event.id === action.id)
      if (!['matched', 'inbox'].includes(message?.route) || isRead(relay, action.id)) {
        return { relay, notice: '没有可标记的消息' }
      }
      return record({}, { kind: 'read', ref: action.id, detail: '本人已查看，仅移出未读待办' })
    }
    default:
      return { relay, notice: '未识别的演练操作' }
  }
}
