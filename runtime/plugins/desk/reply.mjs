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

export function questionText(question, version) {
  return '林然你好，想确认一下 ' + question.id + '（' + version + '）的口径。' + question.ask
}

function unique(rows) {
  return rows.length === 1 ? rows[0] : undefined
}

const format = /^WL-[0-9]{3,12}$/

/**
 * The browser and host independently derive the same fixed, synthetic draft.
 * Never interpolate arbitrary incoming text or follow an issue to a new session.
 */
export function replyDraft(state, issueId) {
  const question = questions.find(q => q.id === issueId)
  const items = state?.items
  const events = state?.relay?.events
  if (!question || !Array.isArray(items) || !Array.isArray(events)) return
  const item = unique(items.filter(i => i?.id === issueId))
  const sessionId = item?.sessionId
  const version = item?.version
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 180 || sessionId.trim() !== sessionId ||
      typeof version !== 'string' || !/^v[0-9]+(?:\.[0-9]+){0,3}$/.test(version) || version.length > 32 ||
      items.some(i => i !== item && i?.sessionId === sessionId) || state.personal === sessionId ||
      state.studio?.cards?.some(c => c.receiverSessionId === sessionId)) return
  const qi = events.findLastIndex(e => e.kind === 'question' && e.issue === issueId &&
    e.version === version && e.sessionId === sessionId)
  const sent = events[qi]
  if (!sent || sent.to !== peer || sent.text !== questionText(question, version) ||
      typeof sent.id !== 'string' || !format.test(sent.id) || sent.ref !== '') return
  const answer = unique(events.filter(e => e.route === 'matched' && e.ref === sent.id))
  if (!answer || answer.kind !== 'incoming' || events.indexOf(answer) <= qi || answer.from !== peer ||
      answer.author !== 'human' || answer.issue !== issueId || answer.version !== version ||
      answer.text !== question.answer || typeof answer.id !== 'string' || !format.test(answer.id)) return
  const occurrences = events.filter(e => e.id === sent.id || e.id === answer.id)
  if (occurrences.length !== 2 || sent.id === answer.id ||
      state.relay.backlog?.some(e => e.id === sent.id || e.id === answer.id)) return
  const resume = { source: peer, messageId: answer.id, questionId: sent.id, issueId, version, sessionId }
  const text = [
    '以下是离线演练的合成材料，待本人核对。请仅整理影响，不执行审批或发送消息。',
    issueId + '（' + version + '）' + question.subject,
    '问题：' + question.ask,
    '林然的模拟回复（引用 ' + sent.id + '，消息 ' + answer.id + '）：' + question.answer,
  ].join('\n')
  return { resume, text }
}

export function matchesReply(resume, row) {
  return !!resume && !!row && Object.entries(resume).every(([key, value]) => row[key] === value)
}
