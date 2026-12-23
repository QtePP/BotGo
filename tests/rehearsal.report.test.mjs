import assert from 'node:assert/strict'
import { existsSync, linkSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { planReply } from '../runtime/rehearsal/engine.mjs'
import { REPORT, createReportReader, formatReport } from '../runtime/rehearsal/report.mjs'
import { seed } from '../ui/data.mjs'
import { isolatedBoard } from './rehearsal.fixture.mjs'

const prompt = input => ({ role: 'user', id: 'test', source: { kind: 'user' }, content: [{ type: 'text', text: input }] })
const plan = (input, tools = [{ name: REPORT }]) => planReply({ tools, messages: [prompt(input)] })

test('report routing requires an advertised reader and an explicit user query', () => {
  for (const input of ['汇报进度', '我的待办', '当前需求进度如何？', '有哪些阻塞', '目前哪些需求卡住了？', '项目进展如何']) {
    assert.equal(plan(input).tool, REPORT)
    assert.match(plan(input, []).text, /未连接本地工作台/)
  }
  assert.equal(plan('不要汇报进度').tool, undefined)
  const external = prompt('汇报进度')
  external.source.principal = { kind: 'viewer' }
  assert.match(planReply({ tools: [{ name: REPORT }], messages: [external] }).text, /所有者/)
  assert.equal(planReply({ tools: [{ name: REPORT }], messages: [{ ...prompt('我的待办'), source: { kind: 'runtime-context' } }] }).tool, undefined)
})

test('isolated WAL reader projects the seeded board and observes committed updates without mutation', t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  const read = createReportReader()
  assert.match(formatReport(read(), '我的待办'), /暂无已保存/)
  fixture.save([])
  assert.equal(read().total, 0)
  fixture.save(seed().items)
  const revision = db.prepare('SELECT rev FROM workspace WHERE id=1')
  const snapshot = revision.get().rev
  const report = read()
  const { pending, ...totals } = report
  assert.deepEqual(totals, { operation: REPORT, total: 51, attention: 3, waiting: 4, active: 34, done: 10 })
  assert.equal(pending.length, 7)
  assert.match(formatReport(report, '我的待办'), /PG-251.*选定首发卡片原型/)
  assert.match(formatReport(report, '阻塞'), /PG-245.*等待云侧幂等回执/)
  assert.equal(revision.get().rev, snapshot)
  db.exec('BEGIN')
  fixture.save([{ id: 'PG-19', health: 'active' }])
  assert.equal(read().total, 51)
  db.exec('COMMIT')
  assert.equal(read().active, 1)
  assert.equal(read().total, 1)
})

test('private free text and other fields never enter the report or generated summary', t => {
  const fixture = isolatedBoard(t)
  fixture.open()
  fixture.save([
    { id: 'PG-1', health: 'attention', title: 'private-title', next: 'private-note', sessionId: 'private-conversation', notes: ['private-text'] },
    { id: 'PG-2', health: 'waiting', next: '等待云侧幂等回执 /private/path' },
    { id: 'PG-3', health: 'done', next: 'private-hidden' },
    ...Array.from({ length: 10 }, (_, index) => ({ id: 'PG-' + (index + 4), health: 'attention' })),
  ])
  const report = createReportReader()()
  assert.doesNotMatch(JSON.stringify(report), /private|PG-3"/)
  assert.equal(report.pending.length, 9)
  assert.match(formatReport(report, '我的待办'), /另有 3 项/)
  report.pending[0].reason = 'private-substitution'
  assert.match(formatReport(report, '我的待办'), /无法核实/)
})

test('missing database, changed home and invalid roots fail closed without creating storage', t => {
  const fixture = isolatedBoard(t)
  const read = createReportReader()
  assert.throws(read, /无法读取隔离工作台/)
  assert.equal(existsSync(fixture.file), false)
  process.env.DSH_HOME = fixture.root
  assert.throws(read, /无法读取隔离工作台/)
  assert.equal(createReportReader(), undefined)
  process.env.PG_REVIEW_ROOT = '.'
  process.env.DSH_HOME = 'dsh'
  assert.equal(createReportReader(), undefined)
  delete process.env.PG_REVIEW_ROOT
  assert.equal(createReportReader(), undefined)
})

test('a database hard link cannot alias another file', t => {
  const fixture = isolatedBoard(t)
  const unrelated = join(fixture.root, 'unrelated')
  writeFileSync(unrelated, 'private-placeholder')
  const read = createReportReader()
  linkSync(unrelated, fixture.file)
  assert.throws(read, /无法读取隔离工作台/)
})

test('a redirected sidecar is rejected before opening the reader', { skip: process.platform === 'win32' }, t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  db.close()
  symlinkSync(join(fixture.root, 'absent'), fixture.file + '-wal')
  assert.throws(createReportReader(), /无法读取隔离工作台/)
})

test('unsupported schema, malformed records and duplicate ids produce no partial counts', t => {
  const fixture = isolatedBoard(t)
  const db = fixture.open()
  const read = createReportReader()
  for (const body of ['invalid-private-value', '{"schema":2,"items":[]}', '{"schema":1,"items":"private"}']) {
    db.prepare('UPDATE workspace SET body=?').run(body)
    assert.throws(read, { message: '无法读取隔离工作台，请在工作台确认数据已保存。' })
  }
  const valid = { id: 'PG-5', health: 'active' }
  for (const item of [valid, null, { id: 'private', health: 'waiting' }, { id: 'PG-2', health: 'invalid' }]) {
    fixture.save([valid, item])
    assert.throws(read, /无法读取隔离工作台/)
  }
})
