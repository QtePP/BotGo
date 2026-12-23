import assert from 'node:assert/strict'
import test from 'node:test'
import { seed } from '../ui/data.mjs'
import { planReply, streamReply } from '../runtime/rehearsal/engine.mjs'
import { REPORT, createReportReader, formatReport } from '../runtime/rehearsal/report.mjs'
import { recordWait } from '../runtime/rehearsal/briefing.mjs'
import { isolatedBoard, traceFixture } from './rehearsal.fixture.mjs'

const active = '我现在有多少个需求在跑？'
const confirm = '哪些问题需要我确认？'
const wait = '哪些任务已经卡了半个小时？'
const approvals = '有哪些待处理的审批？'
const tools = [{ name: REPORT }]
const prompt = text => ({ role: 'user', id: 'ask', source: { kind: 'user' }, content: [{ type: 'text', text }] })
const plan = input => planReply({ messages: [prompt(input)], tools })

test('four question types route to the report, with extra aggregates only on request', async () => {
  for (const [input, args] of [
    [active, '{}'], ['项目里有几个任务正在执行？', '{}'], [confirm, '{}'], ['哪些需求等我拍板', '{}'],
    [wait, '{"focus":"wait30"}'], ['卡住 30 分钟的需求', '{"focus":"wait30"}'],
    ['等待了三十分钟的任务', '{"focus":"wait30"}'], [approvals, '{"focus":"approvals"}'],
    ['还有多少审批没处理？', '{"focus":"approvals"}'], ['汇报进度', '{}'], ['我的待办', '{}'],
  ]) {
    const chunks = await Array.fromAsync(streamReply({ messages: [prompt(input)], tools }))
    assert.equal(chunks[1].name, REPORT, input)
    assert.equal(chunks[1].argumentsDelta, args, input)
    assert.equal(chunks[2].block.arguments, args, input)
    assert.equal(chunks[3].reason.kind, 'tool-calls')
  }
  assert.equal(plan('不要查询现在有多少个需求在跑').tool, undefined)
  assert.equal(plan('取消审批').tool, undefined)
  assert.equal(plan('写入演练').tool, undefined)
  assert.match(planReply({ messages: [prompt(wait)], tools: [] }).text, /未连接/)
})

test('saved board counts, decisions and unverified sample waits are distinct', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  fixture.save(seed().items)
  const read = createReportReader()
  const report = read()
  assert.ok(!Object.hasOwn(report, 'wait30') && !Object.hasOwn(report, 'approvals'))
  assert.match(formatReport(report, active), /34.*在跑.*执行中.*51/)
  const decisions = formatReport(report, confirm)
  assert.match(decisions, /3.*需要你确认/)
  assert.match(decisions, /PG-251.*选定首发卡片原型/)
  assert.doesNotMatch(decisions, /PG-245|等待协作/)
  const waits = read('wait30')
  assert.deepEqual(waits.wait30, { count: 0, unknown: 4, overdue: [], unknownIds: ['PG-245', 'PG-253', 'PG-229', 'PG-213'] })
  assert.match(formatReport(waits, wait), /没有可确认.*30 分钟[\s\S]*4 项.*时长未知/)
  assert.match(formatReport(report, wait), /无法核实/)
  assert.match(formatReport(report, approvals), /无法核实/)
  assert.throws(() => read('unsupported'), /无法读取/)
})

test('a half-hour is inclusive; only valid ISO wait starts on currently waiting items contribute', t => {
  const summary = { count: 0, unknown: 0, overdue: [], unknownIds: [] }
  const fixed = Date.parse('2026-01-12T12:00:00Z')
  recordWait(summary, 'PG-1', '2026-01-12T11:30:00.000Z', fixed)
  recordWait(summary, 'PG-2', '2026-01-12T11:30:00.001Z', fixed)
  recordWait(summary, 'PG-3', '2026-01-12T19:30:00+08:00', fixed)
  assert.deepEqual(summary.overdue, [{ id: 'PG-1', minutes: 30 }, { id: 'PG-3', minutes: 30 }])
  const fixture = isolatedBoard(t)
  fixture.open()
  const early = new Date(Date.now() - 3600000).toISOString()
  fixture.save([
    { id: 'PG-1', health: 'active', waitingSince: early },
    { id: 'PG-2', health: 'attention', waitingSince: early },
    { id: 'PG-3', health: 'done', waitingSince: early },
    ...Array.from({ length: 9 }, (_, i) => ({ id: 'PG-' + (i + 4), health: 'waiting', modified: early })),
    { id: 'PG-15', health: 'waiting', waitingSince: early, next: 'private-reason' },
    { id: 'PG-16', health: 'waiting', waitingSince: new Date(Date.now() - 30000).toISOString() },
    { id: 'PG-17', health: 'waiting', waitingSince: '2099-01-01T00:00:00.000Z' },
    { id: 'PG-18', health: 'waiting', waitingSince: '2021-02-30T12:00:00Z' },
    { id: 'PG-19', health: 'waiting', waitingSince: '2021-02-03T12:00:00' },
    { id: 'PG-20', health: 'waiting', waitingSince: 'private-long-time-record' },
  ])
  const result = createReportReader()('wait30')
  assert.equal(result.wait30.count, 1)
  assert.deepEqual(result.wait30.overdue, [{ id: 'PG-15', minutes: 60 }])
  assert.equal(result.wait30.unknown, 13)
  assert.equal(result.wait30.unknownIds.length, 8)
  assert.doesNotMatch(JSON.stringify(result), /private|T\d+:\d+:\d+/)
  assert.match(formatReport(result, wait), /PG-15.*60 分钟/)
  result.wait30.overdue[0].minutes = 29
  assert.match(formatReport(result, wait), /无法核实/)
})

test('approval pairs require matching Session, correlation, order and a known terminal outcome', t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  fixture.save([
    { id: 'PG-1', sessionId: 'private-a', health: 'active' },
    { id: 'PG-2', sessionId: 'private-b', health: 'done' },
    { id: 'PG-3', sessionId: 'private-c', health: 'waiting' },
  ], [{ kind: 'delegate', status: 'accepted', receiverSessionId: 'private-d', issueId: 'PG-3' }])
  const read = createReportReader()
  assert.equal(read('approvals').approvals.available, false)
  assert.match(formatReport(read('approvals'), approvals), /暂无可核实/)
  const append = traceFixture(db)
  assert.match(formatReport(read('approvals'), approvals), /暂无可核实/)
  for (const [index, status] of ['allowed-once', 'rejected', 'cancelled', 'unavailable'].entries()) {
    const id = 'private-approval-' + index
    append('private-a', 2 * index, 'approval/asked', id)
    append('private-a', 2 * index + 1, 'approval/decided', id, status)
  }
  assert.deepEqual(read('approvals').approvals, { available: true, requests: 4, unverified: 0, ids: [] })
  assert.match(formatReport(read('approvals'), approvals), /都找到了对应决定/)
  append('private-b', 1, 'approval/asked', 'private-approval-0')
  append('private-b', 2, 'approval/decided', 'private-other', 'allowed-once')
  append('private-d', 4, 'approval/decided', 'private-old', 'rejected')
  append('private-d', 5, 'approval/asked', 'private-old')
  append('private-extra', 6, 'approval/asked', 'private-obsolete')
  append('private-extra', 7, 'approval/decided', 'private-obsolete', 'decided')
  append('private-extra', 8, 'approval/asked', '')
  append('private-extra', 9, 'approval/decided', '', 'cancelled')
  append('private-extra', 10, 'assistant/message', 'private-hidden')
  const aggregate = read('approvals')
  assert.deepEqual(aggregate.approvals, { available: true, requests: 8, unverified: 4, ids: ['PG-2', 'PG-3'] })
  assert.match(formatReport(aggregate, approvals), /4.*待核实.*PG-2、PG-3.*重启/)
  assert.doesNotMatch(JSON.stringify(aggregate), /private/)
  append('private-b', 3, 'approval/decided', 'private-approval-0', 'rejected')
  assert.deepEqual(read('approvals').approvals.ids, ['PG-3'])
  aggregate.approvals.ids[0] = 'private-replacement'
  assert.match(formatReport(aggregate, approvals), /无法核实/)
})
