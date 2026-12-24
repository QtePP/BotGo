/** All participants and messages in this module belong to a local rehearsal. */
export const questions = [
  {
    id: 'PG-251',
    subject: '详情返回曝光',
    ask: '从详情页返回推荐页时，原卡片是否需要重新上报曝光？',
    answer: '从详情页返回时，同一轮展示不重复上报曝光。',
  },
  {
    id: 'PG-253',
    subject: '两个卡位计数',
    ask: '同一游戏同时出现在两个卡位时，曝光次数是否按卡位分别统计？',
    answer: '两个卡位分别统计，同时展示一次就计两次曝光。',
  },
]

export const peer = 'demo-product-lin'

const sharedQuestion = '林然你好，这个需求的卡片曝光规则按原方案执行，可以吗？'

export function questionText(question, version, wording) {
  if (wording === 'same') return sharedQuestion
  return '林然你好，想确认一下 ' + question.id + '（' + version + '）的口径。' + question.ask
}

export function answerText(question, wording) {
  return wording === 'same' ? '可以' : question.answer
}

function unique(rows) {
  return rows.length === 1 ? rows[0] : undefined
}

const format = /^WL-[0-9]{3,12}$/

/** Closing and resetting are permanent for that question ID, even after a new question is sent. */
export function currentQuestion(events, items, issueId) {
  const item = unique(items.filter(i => i?.id === issueId))
  const question = questions.find(q => q.id === issueId)
  const inactive = !item || item.health === 'done' || ['closed', 'cancelled', 'canceled'].includes(item.status)
  const info = { item, question, inactive }
  const sent = events.findLast(e => e.kind === 'question' && e.issue === issueId)
  if (!question || !item || !sent || sent.version !== item.version ||
      sent.sessionId !== (item.sessionId || '') || sent.to !== peer || sent.ref !== '' ||
      typeof sent.id !== 'string' || !format.test(sent.id) ||
      ![undefined, 'specific', 'same'].includes(sent.wording) ||
      sent.text !== questionText(question, item.version, sent.wording) ||
      events.some(e => e.kind === 'reset' && e.ref === sent.id)) return info
  const closed = inactive || events.some(e => e.kind === 'close' && e.ref === sent.id)
  return { ...info, sent, closed }
}

/** Older rehearsal records stored the session only on the referenced question. */
export function matchesSession(sent, answer) {
  return answer.sessionId === sent.sessionId || (sent.wording === undefined && !Object.hasOwn(answer, 'sessionId'))
}

/** Revalidate stored matches before offering either a simulated receipt or a DSH draft. */
export function matchedAnswer(relay, { sent, closed, question }) {
  if (!sent || closed) return
  const { events } = relay
  const answer = unique(events.filter(e => e.route === 'matched' && e.ref === sent.id))
  if (!answer || answer.kind !== 'incoming' || events.indexOf(answer) <= events.indexOf(sent) ||
      answer.from !== peer || answer.author !== 'human' || answer.issue !== sent.issue ||
      answer.version !== sent.version || !matchesSession(sent, answer) ||
      answer.text !== answerText(question, sent.wording) ||
      typeof answer.id !== 'string' || !format.test(answer.id)) return
  const occurrences = events.filter(e => e.id === sent.id || e.id === answer.id)
  if (occurrences.length !== 2 || sent.id === answer.id ||
      relay.backlog?.some(e => e.id === sent.id || e.id === answer.id)) return
  return answer
}

/**
 * The browser and host independently derive the same fixed, synthetic draft.
 * Never interpolate arbitrary incoming text or follow an issue to a new session.
 */
export function replyDraft(state, issueId) {
  const items = state?.items
  const events = state?.relay?.events
  if (!Array.isArray(items) || !Array.isArray(events)) return
  const current = currentQuestion(events, items, issueId)
  const answer = matchedAnswer(state.relay, current)
  if (!answer) return
  const { item, question, sent } = current
  const { sessionId, version } = item
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 180 || sessionId.trim() !== sessionId ||
      typeof version !== 'string' || !/^v[0-9]+(?:\.[0-9]+){0,3}$/.test(version) || version.length > 32 ||
      items.some(i => i !== item && i?.sessionId === sessionId) || state.personal === sessionId ||
      state.studio?.cards?.some(c => c.receiverSessionId === sessionId)) return
  const resume = { source: peer, messageId: answer.id, questionId: sent.id, issueId, version, sessionId }
  const text = [
    '以下是离线演练的合成材料，待本人核对。请仅整理影响，不执行审批或发送消息。',
    issueId + '（' + version + '）' + question.subject,
    '问题：' + (sent.wording === 'same' ? sharedQuestion : question.ask),
    '林然的模拟回复（引用 ' + sent.id + '，消息 ' + answer.id + '）：' + answerText(question, sent.wording),
  ].join('\n')
  return { resume, text }
}

const resumeFields = ['source', 'messageId', 'questionId', 'issueId', 'version', 'sessionId']

export function matchesReply(resume, row) {
  return resume?.source === peer && !!row && Object.keys(resume).length === resumeFields.length &&
    resumeFields.every(key => typeof resume[key] === 'string' && !!resume[key] && row[key] === resume[key])
}
