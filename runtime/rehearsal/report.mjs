/** Read aggregate counts and a bounded list of public workbench actions. Never export freeform fields. */
import { DatabaseSync } from 'node:sqlite'
import { lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { checkHandoff } from './handoff.mjs'
import { checkPortal } from './portal.mjs'
import {
  briefingFields, displayLimit as limit, extraQueries, formatBriefing, issuePattern as idPattern, readApprovals, recordWait,
} from './briefing.mjs'

export const REPORT = 'paymentgo_report'
const statuses = ['attention', 'waiting', 'active', 'done']
const reasons = [
  '选定首发卡片原型', '确认券后价默认方案', '复核缓存失效边界', '等待云侧幂等回执',
  '等待展示实例回执', '等待异常状态定义', '等待异步回执', '确认首发卡片原型',
  '待我处理', '等待协作',
]
const unavailable = () => new Error('无法读取隔离工作台，请在工作台确认数据已保存。')

function samePath(actual, expected) {
  return process.platform === 'win32'
    ? actual.toLowerCase() === expected.toLowerCase()
    : actual === expected
}

function verifyPath(path, directory, optional = false) {
  const info = lstatSync(path, { throwIfNoEntry: false })
  if (!info && optional) return
  if (!info || info.isSymbolicLink() || !samePath(realpathSync.native(path), path)
    || (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1)) throw unavailable()
}

function reviewRoot() {
  const root = process.env.PG_REVIEW_ROOT
  if (!root || !isAbsolute(root) || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(root))
    || resolve(root) !== root || join(root, 'dsh') !== process.env.DSH_HOME) return undefined
  verifyPath(root, true)
  verifyPath(join(root, 'dsh'), true)
  return root
}

// A custom next value may be a private note. Only a duration query projects a possible wait start.
const projection = `
  WITH source AS MATERIALIZED (
    SELECT CASE
      WHEN body IS NULL THEN '[]'
      WHEN length(CAST(body AS BLOB)) <= 3145728
        AND json_type(body, '$.schema') = 'integer' AND json_extract(body, '$.schema') = 1
        AND json_type(body, '$.items') = 'array' THEN json_extract(body, '$.items')
    END AS items FROM workspace WHERE id = 1
  )
  SELECT items IS NOT NULL AS valid, item.key AS position,
    CASE WHEN item.type = 'object' THEN json_extract(item.value, '$.id') END AS id,
    CASE WHEN item.type = 'object' THEN json_extract(item.value, '$.health') END AS health,
    CASE WHEN ? = 1 AND item.type = 'object' AND json_extract(item.value, '$.health') = 'waiting'
      AND json_type(item.value, '$.waitingSince') = 'text'
      AND length(json_extract(item.value, '$.waitingSince')) BETWEEN 20 AND 29
      THEN json_extract(item.value, '$.waitingSince') END AS since,
    CASE WHEN item.type = 'object' AND json_extract(item.value, '$.next') IN (${reasons.map(() => '?').join(',')})
      THEN json_extract(item.value, '$.next') END AS reason
  FROM source LEFT JOIN json_each(items) AS item ON 1`

function prepareReader(db) {
  db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY')
  const table = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='workspace' AND type='table' AND sql LIKE 'CREATE TABLE%'").get()
  if (!table) throw unavailable()
}

function summarize(db, focus) {
  if (focus !== undefined && !extraQueries.includes(focus)) throw unavailable()
  const now = Date.now()
  const result = { operation: REPORT, total: 0, attention: 0, waiting: 0, active: 0, done: 0, pending: [] }
  if (focus === 'wait30') result.wait30 = { count: 0, unknown: 0, overdue: [], unknownIds: [] }
  const ids = new Set()
  for (const row of db.prepare(projection).iterate(Number(focus === 'wait30'), ...reasons)) {
    if (!row.valid) throw unavailable()
    if (row.position === null) continue
    const { id, health, reason } = row
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id) || !statuses.includes(health)) throw unavailable()
    ids.add(id)
    result.total++
    result[health]++
    if (result.wait30 && health === 'waiting') recordWait(result.wait30, id, row.since, now)
    if ((health === 'attention' || health === 'waiting') && result[health] <= limit) {
      result.pending.push({ id, health, reason: reason ?? (health === 'waiting' ? '等待协作' : '待我处理') })
    }
  }
  if (focus === 'approvals') result.approvals = readApprovals(db, ids)
  return result
}

/** Bind a synchronous projection to the verified workbench. Each call opens a fresh read-only snapshot. */
export function createReader(query) {
  let root
  try {
    root = reviewRoot()
  } catch (error) {
    // An invalid runtime directory means the tool is not offered.
    return undefined
  }
  if (!root) return undefined
  const file = join(root, 'workbench.sqlite')
  return (...args) => {
    try {
      if (reviewRoot() !== root) throw unavailable()
      verifyPath(file, false)
      for (const suffix of ['-wal', '-shm', '-journal']) verifyPath(file + suffix, false, true)
      const db = new DatabaseSync(file, { readOnly: true })
      try {
        db.exec('BEGIN')
        prepareReader(db)
        return query(db, ...args)
      } finally {
        db.close()
      }
    } catch (error) {
      // Filesystem and SQLite diagnostic strings may disclose local names or invalid input.
      throw unavailable()
    }
  }
}

/** Bind aggregate reporting to the verified workbench. */
export function createReportReader() {
  return createReader(summarize)
}

/** Bind receiver-only handoff verification to the same read-only storage policy. */
export function createHandoffReader() {
  return createReader(checkHandoff)
}

/** Bind the active portal check to the same verified read-only workspace. */
export function createPortalReader() {
  return createReader(checkPortal)
}

export const reportSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    operation: { type: 'string', const: REPORT, required: true },
    ...briefingFields,
    ...Object.fromEntries(['total', ...statuses].map(key => [key, { type: 'integer', required: true }])),
    pending: {
      type: 'array', required: true, items: {
        type: 'object', additionalProperties: false, properties: {
          id: { type: 'string', required: true },
          health: { type: 'string', enum: ['attention', 'waiting'], required: true },
          reason: { type: 'string', enum: reasons, required: true },
        },
      },
    },
  },
}

/** Validate a tool receipt before rendering any of its contents into the Session. */
export function formatReport(value, input) {
  const invalid = '无法核实工作台进度回执，请查看工具记录。'
  if (value?.operation !== REPORT || !['total', ...statuses].every(key => Number.isSafeInteger(value[key]) && value[key] >= 0)
    || value.total !== statuses.reduce((sum, key) => sum + value[key], 0)
    || !Array.isArray(value.pending) || value.pending.length > limit * 2
    || !value.pending.every(item => typeof item?.id === 'string' && idPattern.test(item.id)
      && ['attention', 'waiting'].includes(item.health) && reasons.includes(item.reason))
    || new Set(value.pending.map(item => item.id)).size !== value.pending.length) return invalid
  const groups = [['attention', '待我处理'], ['waiting', '等待协作']]
  if (groups.some(([key]) => value.pending.filter(item => item.health === key).length !== Math.min(limit, value[key]))) return invalid
  const specific = formatBriefing(value, input)
  if (specific !== undefined) return specific
  if (!value.total) return '本地工作台暂无已保存的需求。请先在工作台创建或导入需求。'
  const lines = [`本地工作台共 **${value.total}** 项需求，已完成 ${value.done} 项，执行中 ${value.active} 项，待我处理 ${value.attention} 项，等待协作 ${value.waiting} 项。`]
  if (/阻塞|卡住|卡点|阻碍/.test(input)) groups.reverse()
  for (const [key, label] of groups) {
    if (!value[key]) continue
    lines.push('', '**' + label + '**')
    for (const item of value.pending.filter(entry => entry.health === key)) lines.push('- ' + item.id + '　' + item.reason)
    if (value[key] > limit) lines.push('- 另有 ' + (value[key] - limit) + ' 项，请在工作台查看。')
  }
  if (!value.attention && !value.waiting) lines.push('', '目前没有待处理或等待协作的需求。')
  return lines.join('\n')
}
