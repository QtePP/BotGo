/** Read-only verification of a local studio delegation. Only the current receiver can check it. */
export const HANDOFF = 'paymentgo_handoff'
export const handoffCommand = /^核对交接(?:\s+(PG-[0-9]{1,9}))?$/
export const handoffRefusal = '未能核对交接。请在唯一绑定的接收方会话中确认需求编号、接收状态、合成方案和 4 条 Story。'
const issuePattern = /^PG-[0-9]{1,9}$/
const titles = ['首发卡片展示', '预约与取消', '开服提醒及下载', '状态切换与验收']

// Count every receiver binding before checking the unique card’s type, status or requested issue.
// Only a public PG number and aggregate verification fields cross the SQLite result boundary.
const handoffQuery = `
  WITH document AS MATERIALIZED (
    SELECT body, ? AS receiver FROM workspace
    WHERE id = 1 AND length(CAST(body AS BLOB)) <= 3145728 AND json_valid(body)
      AND json_type(body,'$.schema') = 'integer' AND json_extract(body,'$.schema') = 1
      AND json_type(body,'$.studio.cards') = 'array' AND json_type(body,'$.items') = 'array'
  ), bindings AS MATERIALIZED (
    SELECT json_extract(card.value,'$.issueId') AS issue,
      json_extract(card.value,'$.status') = 'accepted' AND json_extract(card.value,'$.kind') = 'delegate' AS accepted
    FROM document, json_each(document.body,'$.studio.cards') AS card
    WHERE card.type = 'object' AND json_extract(card.value,'$.receiverSessionId') = document.receiver
  ), target AS MATERIALIZED (
    SELECT bindings.issue AS issue, item.value AS payload
    FROM document, bindings, json_each(document.body,'$.items') AS item
    WHERE (SELECT count(*) FROM bindings) = 1 AND bindings.accepted
      AND json_extract(document.body,'$.personal') IS NOT document.receiver
      AND NOT EXISTS (
        SELECT 1 FROM json_each(document.body,'$.items') AS main
        WHERE main.type = 'object' AND json_extract(main.value,'$.sessionId') = document.receiver
      )
      AND (? IS NULL OR bindings.issue = ?)
      AND bindings.issue GLOB 'PG-[0-9]*' AND length(bindings.issue) BETWEEN 4 AND 12
      AND substr(bindings.issue,4) NOT GLOB '*[^0-9]*'
      AND item.type = 'object' AND json_extract(item.value,'$.id') = bindings.issue
  ), required(ordinal, title) AS (VALUES (1, ?), (2, ?), (3, ?), (4, ?))
  SELECT issue AS id, json_extract(payload,'$.se.id') = ('SE-' || substr(issue,4)) AS scheme,
    json_type(payload,'$.stories') = 'array' AND json_array_length(payload,'$.stories') = 4 AS exact,
    (SELECT count(DISTINCT ordinal)
       FROM json_each(payload,'$.stories') AS story, required
       WHERE story.type = 'object'
         AND json_extract(story.value,'$.id') = ('ST-' || substr(issue,4) || '-' || ordinal)
         AND json_extract(story.value,'$.title') = required.title) AS count
  FROM target WHERE (SELECT count(*) FROM target) = 1`

/** SQL compares an optional issue only after resolving the Session's own unique delegation. */
export function checkHandoff(db, sessionId, issueId) {
  const refused = { ok: false, id: '', count: 0 }
  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.includes('\0')) return refused
  if (issueId !== undefined && (typeof issueId !== 'string' || !issuePattern.test(issueId))) return refused
  const desired = issueId ?? null
  const row = db.prepare(handoffQuery).get(sessionId, desired, desired, ...titles)
  if (!row || typeof row.id !== 'string' || !issuePattern.test(row.id) || (desired && row.id !== desired)) return refused
  return { ok: row.scheme === 1 && row.exact === 1 && row.count === 4, id: row.id, count: row.count }
}

export const handoffSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    ok: { type: 'boolean', required: true },
    id: { type: 'string', required: true },
    count: { type: 'integer', required: true },
  },
}

/** Never claim completion for an error, malformed receipt or an issue other than the requested one. */
export function formatHandoff(value, input) {
  const request = handoffCommand.exec(input)
  if (!request || value?.ok !== true || value.count !== 4 || typeof value.id !== 'string'
    || !issuePattern.test(value.id) || (request[1] && request[1] !== value.id)
    || Object.keys(value).length !== 3) return handoffRefusal
  return '已核对 ' + value.id + ' 交接。合成方案 SE-' + value.id.slice(3) + ' 和 4 条 Story 齐备。'
}
