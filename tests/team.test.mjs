import assert from 'node:assert/strict'
import test from 'node:test'
import { renderTeam, resolveTeamAlias, teamPlan } from '../modules/team.mjs'
import { seed } from '../ui/data.mjs'
import { esc, icon } from '../ui/icons.mjs'

// These delegated clicks use the same data attributes as the mounted operations page.
function desk() {
  const state = seed()
  const host = {}
  const live = { connected: true, sessions: [], trace: [] }
  const drafts = [], sessions = [], notices = []
  const ctx = {
    state, ui: {}, icon, esc, live: () => live,
    render: () => renderTeam(host, ctx),
    chat: (...args) => drafts.push(args),
    openDsh: sid => sessions.push(sid),
    start: () => assert.fail('The team page must not send a prompt'),
    toast: text => notices.push(text),
    save: () => { JSON.stringify(state) },
  }
  const click = (teamAction, values = {}) => host.onclick({
    target: { closest: () => ({ dataset: { teamAction, ...values } }) },
  })
  const type = (dataset, value) => host.oninput({ target: { dataset, value } })
  const change = (dataset, value, checked = false) => host.onchange({ target: { dataset, value, checked } })
  const focus = teamKey => click('focus', { teamKey })
  const inspect = key => teamPlan(state, state.items.find(row => row.id === ctx.ui.team.id)).find(row => row.key === key)
  const record = (key, message, blocked = false) => {
    focus(key)
    type({ teamNote: '' }, message)
    click(blocked ? 'block' : 'record')
  }
  ctx.render()
  return { host, ctx, state, live, click, type, change, record, inspect, drafts, sessions, notices }
}

test('bind a synthetic member to multiple roles and locate a requirement using its own aliases', () => {
  const { state, host, ctx, click, change, type, inspect } = desk()
  assert.equal(ctx.ui.team.id, 'PG-251')
  assert.equal(resolveTeamAlias(state, '查一下 AR251 和 SR-251'), 'PG-251')
  assert.equal(resolveTeamAlias(state, 'ARTICLE 相关的 AR-251'), 'PG-251')
  assert.equal(resolveTeamAlias(state, 'SR-251，PG-252'), '')
  assert.equal(resolveTeamAlias(state, 'SR-251，AR-999999'), '')
  const original = structuredClone(state.items)
  click('edit')
  change({ teamMember: 'se' }, '林然')
  type({ teamIndex: 'sr' }, 'SR-252')
  click('bind')
  assert.match(host.innerHTML, /已属于 PG-252/)
  assert.equal(state.team, undefined)
  type({ teamIndex: 'sr' }, 'sr-251A，SR-251B SR-251B')
  type({ teamTask: 'qa' }, '对照 <样例> 验收')
  click('bind')
  assert.equal(inspect('product').member, inspect('se').member)
  assert.equal(resolveTeamAlias(state, '以 sr-251b 的需求为准'), 'PG-251')
  assert.equal(resolveTeamAlias(state, 'sr-251'), '')
  assert.deepEqual(state.team['PG-251'].aliases, ['AR-251', 'SR-251A', 'SR-251B'])
  change({ teamIssue: '' }, 'PG-252')
  assert.equal(inspect('se').member, '顾川')
  type({ teamQuery: '' }, 'SR-251A')
  host.onsubmit({ preventDefault() {} })
  assert.equal(ctx.ui.team.id, 'PG-251')
  click('focus', { teamKey: 'qa' })
  assert.match(host.innerHTML, /对照 &lt;样例&gt; 验收/)
  assert.deepEqual(state.items, original)
})

test('a blocker prevents downstream progress until the missing local evidence is supplied', () => {
  const { state, ctx, record, inspect, click, change, drafts } = desk()
  record('se', 'too soon')
  record('product', '   ')
  assert.equal(state.team, undefined)
  record('product', '待确认展示条件', true)
  assert.equal(inspect('product').status, 'blocked')
  assert.equal(inspect('se').available, false)
  record('product', '范围已记在本机附件 A')
  record('se', '接口说明 B')
  assert.equal(inspect('device').status, 'ready')
  assert.equal(inspect('cloud').status, 'ready')
  assert.equal(inspect('qa').status, 'waiting')
  change({ teamPick: 'device' }, '', false)
  change({ teamCriteria: '' }, '', true)
  click('draft')
  assert.equal(drafts.length, 1)
  assert.equal(drafts[0][0], 'PG-251')
  assert.match(drafts[0][1], /云侧（沈越）/)
  assert.match(drafts[0][1], /预告状态预留首发时间/)
  assert.doesNotMatch(drafts[0][1], /端侧（李沐）|接口说明 B|本机附件 A/)
  assert.equal(state.team['PG-251'].records.length, 3)
  assert.equal(inspect('cloud').status, 'ready')
  record('device', '端侧说明')
  assert.equal(inspect('qa').status, 'waiting')
  record('cloud', '云侧说明')
  record('qa', '验收记录')
  assert.equal(inspect('qa').status, 'recorded')
  assert.deepEqual(inspect('qa').last.requires, [4, 5])
  click('serial')
  assert.equal(inspect('cloud').status, 'stale')
  assert.equal(inspect('qa').status, 'waiting')
  record('cloud', '依次核对后补证')
  assert.equal(inspect('qa').status, 'stale')
  state.items[0].version = 'v4.0'
  ctx.render()
  assert.equal(inspect('product').status, 'stale')
  assert.equal(inspect('se').status, 'waiting')
  assert.equal(inspect('qa').history.length, 1)
})

test('serial mode requires device evidence before cloud and only accepts synthetic actors', () => {
  const { click, change, record, inspect, state } = desk()
  click('serial')
  record('product', '范围')
  record('se', '方案')
  assert.equal(inspect('cloud').status, 'waiting')
  record('device', '本机复核')
  assert.equal(inspect('cloud').status, 'ready')
  click('edit')
  change({ teamMember: 'device' }, '外部人员')
  click('bind')
  assert.equal(inspect('device').status, 'unbound')
  assert.equal(inspect('cloud').status, 'waiting')
  assert.doesNotMatch(JSON.stringify(state.team), /外部人员/)
  click('edit')
  change({ teamMember: 'device' }, '顾川')
  click('bind')
  assert.equal(inspect('device').status, 'stale')
})

test('a pre-existing SuperAgent draft must be reviewed before replacement', () => {
  const { ctx, drafts, click, host } = desk()
  ctx.ui.agent = { id: 'PG-252', draft: '已有草稿' }
  click('draft')
  assert.equal(drafts.length, 0)
  assert.match(host.innerHTML, /已有未发送的草稿/)
  click('keep')
  assert.deepEqual(ctx.ui.agent, { id: 'PG-252', draft: '已有草稿' })
  click('draft')
  ctx.ui.agent.draft = '更新后的内容'
  click('replace')
  assert.equal(drafts.length, 0)
  click('replace')
  assert.equal(drafts.length, 1)
  assert.equal(drafts[0][0], 'PG-251')
})

test('unsaved notes require renewed review after the role assignment changes', () => {
  const { click, type, change, notices, inspect } = desk()
  type({ teamNote: '' }, '之前的结论')
  click('edit')
  change({ teamMember: 'product' }, '宋宁')
  click('bind')
  click('record')
  assert.match(notices.at(-1), /分工已有变化/)
  assert.equal(inspect('product').status, 'ready')
  type({ teamNote: '' }, '由新负责人复核后的结论')
  click('record')
  assert.equal(inspect('product').last.member, '宋宁')
})

test('only local handoff recipients and explicitly linked sessions contribute metadata', () => {
  const { state, host, live, click, sessions, inspect, change, record, ctx, notices } = desk()
  state.items[0].sessionId = 'main'
  state.items[0].owner = '陈屿'
  state.studio = { cards: [
    { issueId: 'PG-251', kind: 'delegate', status: 'accepted', from: '林然', to: '陈屿 · 研发负责人', receiverSessionId: 'receiver' },
    { issueId: 'PG-251', kind: 'delegate', status: 'pending', receiverSessionId: 'pending' },
  ] }
  live.sessions = [
    { id: 'main', bound: 'PG-251', title: '<需求会话>', running: true },
    { id: 'receiver', bound: 'PG-251', title: '委托确认' },
    { id: 'pending', title: '未接受的委托', bound: 'PG-251', receiver: true },
    { id: 'other', bound: 'PG-252', title: '其他需求' },
  ]
  live.trace = [
    { id: 5, session: 'other', type: 'agent/error' },
    { id: 4, session: 'main', type: 'assistant/message', body: '不应显示的会话内容' },
  ]
  ctx.render()
  assert.equal(inspect('product').member, '林然')
  assert.equal(inspect('se').member, '陈屿')
  assert.equal(inspect('product').status, 'ready')
  assert.match(host.innerHTML, /&lt;需求会话&gt;/)
  assert.match(host.innerHTML, /委托确认/)
  assert.match(host.innerHTML, /有 1 条助手回复/)
  assert.doesNotMatch(host.innerHTML, /未接受的委托|其他需求|运行异常|不应显示的会话内容/)
  click('session', { teamSid: 'other' })
  click('session', { teamSid: 'receiver' })
  assert.deepEqual(sessions, ['receiver'])
  change({ teamRef: '' }, 'main')
  record('product', '手工复核')
  assert.equal(inspect('product').last.sid, 'main')
  live.sessions = []
  click('session', { teamSid: 'main' })
  assert.match(notices.at(-1), /不可用/)
  assert.deepEqual(sessions, ['receiver'])
  click('refresh')
  assert.doesNotMatch(host.innerHTML, /委托确认/)
})
