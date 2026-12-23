/** Narrow workbench questions. Only counts, approved PG numbers and elapsed minutes enter a receipt. */
export const issuePattern = /^PG-[0-9]{1,9}$/
export const displayLimit = 8
export const extraQueries = ['wait30', 'approvals']

/** Return the requested subset. Ordinary progress and to-do reports retain their existing presentation. */
export function briefingFocus(input) {
  const question = input.replace(/\s+/g, '')
  if (/不要|不用|无需|取消|不查|别查/.test(question)) return
  if (/审批/.test(question) && /哪些|多少|几(?:个|条|项|笔)|待|未处理|未决|需要我|还没|有没有|查看|查询/.test(question)) return 'approvals'
  if (/卡|等|阻塞|阻碍|停滞|堵|超时|没动/.test(question)
    && /半个?小时|半个?钟头|三十分钟|(?<!\d)30(?:分钟?|min)/i.test(question)) return 'wait30'
  if (/(?:需(?:要)?我|等我|待我|让我)(?:来)?(?:确认|拍板|定夺|决策)|哪些(?:问题|需求|任务|事项).{0,8}待确认/.test(question)) return 'attention'
  if (/需求|任务|项目/.test(question) && /在跑|跑着|执行中|正在执行|正在做|进行中|在进行|在执行/.test(question)) return 'active'
}

/** The writer uses ISO timestamps. Require an explicit timezone, calendar-valid values and a nonfuture instant. */
function waitingMinutes(value, now) {
  if (typeof value !== 'string') return
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,3}))?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(value)
  if (!match || /^[+-]14:(?!00)/.test(match[3])) return
  const local = match[1] + '.' + (match[2] ?? '').padEnd(3, '0') + 'Z'
  const time = Date.parse(value)
  if (!Number.isFinite(time) || time <= 0 || time > now || new Date(local).toISOString() !== local) return
  return Math.floor((now - time) / 60000)
}

export function recordWait(summary, id, since, now) {
  const minutes = waitingMinutes(since, now)
  if (minutes === undefined) {
    summary.unknown++
    if (summary.unknownIds.length < displayLimit) summary.unknownIds.push(id)
  } else if (minutes >= 30) {
    summary.count++
    if (summary.overdue.length < displayLimit) summary.overdue.push({ id, minutes })
  }
}

// A historical request closes only on one subsequent, recognized verdict in its own Session.
// A personal or multiply-bound Session contributes to counts without naming any requirement.
const approvalQuery = `
  WITH records AS MATERIALIZED (
    SELECT session, correlation,
      count(*) FILTER (WHERE type = 'approval/asked') AS asks,
      count(*) FILTER (WHERE type = 'approval/decided') AS answers,
      max(seq) FILTER (WHERE type = 'approval/asked' AND typeof(seq) = 'integer') AS askedAt,
      max(seq) FILTER (WHERE type = 'approval/decided' AND typeof(seq) = 'integer'
        AND status IN ('allowed-once','rejected','cancelled','unavailable')) AS decidedAt
    FROM trace WHERE type IN ('approval/asked','approval/decided')
    GROUP BY session, correlation
  ), requests AS (
    SELECT session, asks, CASE WHEN asks = 1 AND answers = 1 AND decidedAt > askedAt
      AND typeof(session) = 'text' AND trim(session) <> ''
      AND typeof(correlation) = 'text' AND trim(correlation) <> '' THEN 0 ELSE asks END AS unresolved
    FROM records WHERE asks > 0
  ), board AS MATERIALIZED (
    SELECT body FROM workspace WHERE id = 1
  ), bindings AS (
    SELECT json_extract(body,'$.personal') AS sid, NULL AS issue FROM board
    UNION ALL
    SELECT json_extract(i.value,'$.sessionId'), json_extract(i.value,'$.id')
      FROM board, json_each(body,'$.items') AS i WHERE i.type = 'object'
    UNION ALL
    SELECT json_extract(c.value,'$.receiverSessionId'),
      CASE WHEN json_extract(c.value,'$.kind') = 'delegate' AND json_extract(c.value,'$.status') = 'accepted'
        THEN json_extract(c.value,'$.issueId') END
      FROM board, json_each(body,'$.studio.cards') AS c WHERE c.type = 'object'
  ), uniqueBinding AS (
    SELECT sid, min(issue) AS issue FROM bindings
    WHERE typeof(sid) = 'text' AND trim(sid) <> '' GROUP BY sid HAVING count(*) = 1
  )
  SELECT CASE WHEN sum(unresolved) > 0 THEN issue END AS issueId,
    sum(asks) AS requests, sum(unresolved) AS unverified
  FROM requests LEFT JOIN uniqueBinding ON session = sid GROUP BY issue ORDER BY issue`

/** No table means no evidence. Only the projection's aggregate counts and known public issue IDs leave SQLite. */
export function readApprovals(db, knownIssues) {
  const available = !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='trace' AND sql LIKE 'CREATE TABLE%'").get()
  const result = { available, requests: 0, unverified: 0, ids: [] }
  if (!available) return result
  for (const row of db.prepare(approvalQuery).iterate()) {
    result.requests += row.requests
    result.unverified += row.unverified
    if (result.ids.length < displayLimit && knownIssues.has(row.issueId)) result.ids.push(row.issueId)
  }
  return result
}

const countField = { type: 'integer', required: true }
const idsField = { type: 'array', required: true, items: { type: 'string' } }
export const briefingFields = {
  wait30: {
    type: 'object', additionalProperties: false,
    properties: {
      count: countField, unknown: countField, unknownIds: idsField,
      overdue: {
        type: 'array', required: true, items: {
          type: 'object', additionalProperties: false,
          properties: { id: { type: 'string', required: true }, minutes: countField },
        },
      },
    },
  },
  approvals: {
    type: 'object', additionalProperties: false,
    properties: { available: { type: 'boolean', required: true }, requests: countField, unverified: countField, ids: idsField },
  },
}

const isCount = value => Number.isSafeInteger(value) && value >= 0
const validIds = ids => Array.isArray(ids) && ids.length <= displayLimit && new Set(ids).size === ids.length
  && ids.every(id => typeof id === 'string' && issuePattern.test(id))
const invalid = '无法核实工作台查询回执，请查看工具记录。'

function formatApprovals(value) {
  if (typeof value?.available !== 'boolean' || !isCount(value.requests) || !isCount(value.unverified)
    || value.unverified > value.requests || !validIds(value.ids) || value.ids.length > value.unverified) return invalid
  if (!value.available || !value.requests) return '本地工作台暂无可核实的审批请求记录。请在原会话查看实时审批状态。'
  if (!value.unverified) return '保留的 ' + value.requests + ' 条审批请求都找到了对应决定。请在原会话确认实时状态。'
  const issues = value.ids.length ? '涉及的需求包括 ' + value.ids.join('、') + '。' : ''
  return '保留的审批记录中有 **' + value.unverified + '** 条请求未找到唯一有效的决定，待核实。' + issues
    + '重启或记录不完整可能使请求失效，请在原会话确认是否仍需处理。'
}

function formatWait(value, waiting) {
  if (!isCount(value?.count) || !isCount(value.unknown) || value.count + value.unknown > waiting
    || !validIds(value.unknownIds) || value.unknownIds.length !== Math.min(displayLimit, value.unknown)
    || !Array.isArray(value.overdue) || value.overdue.length !== Math.min(displayLimit, value.count)
    || !validIds(value.overdue.map(row => row?.id))
    || !value.overdue.every(row => isCount(row.minutes) && row.minutes >= 30 && !value.unknownIds.includes(row.id))) return invalid
  const lines = [value.count
    ? '已确认 **' + value.count + '** 项需求等待协作至少 30 分钟。'
    : '目前没有可确认已等待至少 30 分钟的需求。']
  for (const row of value.overdue) lines.push('- ' + row.id + '　已等待 ' + row.minutes + ' 分钟')
  if (value.count > displayLimit) lines.push('- 另有 ' + (value.count - displayLimit) + ' 项，请在工作台查看。')
  if (value.unknown) lines.push('', value.unknownIds.join('、') + (value.unknown > displayLimit ? ' 等' : '')
    + ' 共 ' + value.unknown + ' 项缺少可信起点，等待时长未知，未计入上述数量。')
  return lines.join('\n')
}

/** Answer only the requested question; other topics use the standard progress renderer. */
export function formatBriefing(value, input) {
  const focus = briefingFocus(input)
  if (focus === 'approvals') return formatApprovals(value.approvals)
  if (!value.total) return
  if (focus === 'wait30') return formatWait(value.wait30, value.waiting)
  if (focus === 'active') return '当前有 **' + value.active + '** 项需求在跑。按本地工作台的“执行中”状态统计，共 ' + value.total + ' 项需求。'
  if (focus === 'attention') {
    if (!value.attention) return '当前工作台没有标为“待我处理”的需求。'
    const lines = ['当前有 **' + value.attention + '** 项需求需要你确认。']
    for (const row of value.pending) if (row.health === 'attention') lines.push('- ' + row.id + '　' + row.reason)
    if (value.attention > displayLimit) lines.push('- 另有 ' + (value.attention - displayLimit) + ' 项，请在工作台查看。')
    return lines.join('\n')
  }
}
