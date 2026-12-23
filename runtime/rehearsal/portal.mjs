/** Metadata-only check of the active, built-in synthetic portal in a requirement's own Session. */
import { issuePattern } from './briefing.mjs'

export const PORTAL = 'paymentgo_portal'
export const portalCommand = /^核对门户\s+(PG-[0-9]{1,9})$/
export const portalRefusal = '未能核对门户。请在对应需求的主会话中核对当前内置合成页，确认未接管、未暂停、在线且草稿版本一致。'

const advice = Object.freeze({
  issues: '补充本轮验证结论和待办。',
  repo: '确认分支关联的需求与回归用例。',
  cases: '逐项记录验收结果和未覆盖场景。',
  logs: '标记页面出现异常的时间点与操作步骤。',
  devices: '记录系统版本与设备日志的采集时段。',
  cloud: '确认发布范围和回滚条件。',
  events: '核对实际事件顺序及缺失项。',
  db: '核对需求编号与版本字段。',
  bot: '补充验收范围和下一位跟进人。',
})
const builtins = Object.keys(advice)

export const portalSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    tabId: { type: 'string', required: true },
    issueId: { type: 'string', required: true },
    portalId: { type: 'string', enum: builtins, required: true },
    revision: { type: 'integer', required: true },
  },
}

/** Require exactly the four public values that DSH stores on tool/result.data.meta. */
export function validPortalReceipt(value, issueId) {
  return typeof value?.tabId === 'string' && /^[1-9][0-9]{0,15}$/.test(value.tabId)
    && Number.isSafeInteger(Number(value.tabId)) && typeof issueId === 'string' && issuePattern.test(issueId)
    && value.issueId === issueId && typeof value.portalId === 'string' && Object.hasOwn(advice, value.portalId)
    && Number.isSafeInteger(value.revision) && value.revision >= 0 && Object.keys(value).length === 4
}

// Count all matching IDs before applying filters. A second, ineligible tab or conflicting
// session assignment must not be hidden by a successful match on the first one.
const activeTab = `
  WITH params(sessionId, issueId) AS (VALUES (?, ?))
  SELECT json_extract(tab.value, '$.id') AS tabId, issueId,
    json_extract(tab.value, '$.portal') AS portalId,
    json_extract(tab.value, '$.revision') AS revision
  FROM workspace AS board, params, json_each(board.body, '$.portals.tabs') AS tab
  WHERE board.id = 1 AND length(CAST(board.body AS BLOB)) <= 3145728 AND json_valid(board.body)
    AND json_type(board.body,'$.schema') = 'integer' AND json_extract(board.body,'$.schema') = 1
    AND json_type(board.body,'$.items') = 'array'
    AND json_extract(board.body,'$.personal') IS NOT sessionId
    AND coalesce(json_type(board.body,'$.studio.cards'),'array') = 'array'
    AND NOT EXISTS (SELECT 1 FROM json_each(board.body,'$.studio.cards') AS card
      WHERE card.type = 'object' AND json_extract(card.value,'$.receiverSessionId') = sessionId)
    AND (SELECT count(*) FROM json_each(board.body,'$.items') AS item
      WHERE item.type = 'object' AND (json_extract(item.value,'$.id') = issueId
        OR json_extract(item.value,'$.sessionId') = sessionId)) = 1
    AND EXISTS (SELECT 1 FROM json_each(board.body,'$.items') AS item
      WHERE item.type = 'object' AND json_extract(item.value,'$.id') = issueId
        AND json_extract(item.value,'$.sessionId') = sessionId)
    AND json_type(board.body,'$.portals.tabs') = 'array' AND json_type(board.body,'$.portals.active') = 'text'
    AND tab.type = 'object' AND json_extract(tab.value,'$.id') = json_extract(board.body,'$.portals.active')
    AND (SELECT count(*) FROM json_each(board.body,'$.portals.tabs') AS other
      WHERE other.type = 'object' AND json_extract(other.value,'$.id') = json_extract(board.body,'$.portals.active')) = 1
    AND json_extract(tab.value,'$.selected') = issueId
    AND json_extract(tab.value,'$.portal') IN (${builtins.map(() => '?').join(',')})
    AND coalesce(json_type(board.body,'$.portals.custom'),'array') = 'array'
    AND NOT EXISTS (SELECT 1 FROM json_each(board.body,'$.portals.custom') AS custom
      WHERE custom.type = 'object' AND json_extract(custom.value,'$.id') = json_extract(tab.value,'$.portal'))
    AND coalesce(json_type(tab.value,'$.custom'),'false') = 'false'
    AND json_type(tab.value,'$.manual') = 'false' AND json_type(tab.value,'$.paused') = 'false'
    AND json_type(tab.value,'$.offline') = 'false' AND coalesce(json_type(tab.value,'$.conflict'),'false') = 'false'
    AND json_type(tab.value,'$.revision') = 'integer'
    AND json_extract(tab.value,'$.revision') BETWEEN 0 AND 9007199254740991`

// A never-saved portal record has version zero. Missing drafts and malformed versions are unverified.
const matchingVersion = `
  WITH paths(tabId, draft, record) AS (VALUES (?, ?, ?))
  SELECT 1 FROM workspace AS board, paths, json_each(board.body,'$.portals.tabs') AS tab
  WHERE board.id = 1 AND tab.type = 'object' AND json_extract(tab.value,'$.id') = tabId
    AND json_type(tab.value, draft) = 'object'
    AND json_type(tab.value, draft || '.version') = 'integer'
    AND json_extract(tab.value, draft || '.version') BETWEEN 0 AND 9007199254740991
    AND (json_type(tab.value, draft || '.base') IS NULL OR (
      json_type(tab.value, draft || '.base.version') = 'integer'
      AND json_extract(tab.value, draft || '.base.version') = json_extract(tab.value, draft || '.version')))
    AND coalesce(json_type(board.body, '$.portals.records'),'object') = 'object'
    AND (CASE WHEN json_type(board.body, record) IS NULL THEN json_extract(tab.value, draft || '.version') = 0
      ELSE json_type(board.body, record || '.version') = 'integer'
        AND json_extract(board.body, record || '.version') = json_extract(tab.value, draft || '.version') END)`

/** Both reads use the same read-only snapshot. No editable portal fields enter the tool process. */
export function checkPortal(db, sessionId, issueId) {
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 180 || sessionId.trim() !== sessionId
    || sessionId.includes('\0') || typeof issueId !== 'string' || !issuePattern.test(issueId)) return undefined
  const row = db.prepare(activeTab).get(sessionId, issueId, ...builtins)
  if (!validPortalReceipt(row, issueId)) return undefined
  const key = JSON.stringify(row.portalId + '/' + issueId)
  if (!db.prepare(matchingVersion).get(row.tabId, '$.drafts.' + key, '$.portals.records.' + key)) return undefined
  return { tabId: row.tabId, issueId, portalId: row.portalId, revision: row.revision }
}

/** Render only a fixed suggestion belonging to the verified portal type. */
export function formatPortal(value, input) {
  const issueId = portalCommand.exec(input)?.[1]
  if (!validPortalReceipt(value, issueId)) return portalRefusal
  return '已核对 ' + issueId + ' 的本地合成门户。建议' + advice[value.portalId] + '未修改页面或草稿。'
}
