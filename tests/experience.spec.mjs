import assert from 'node:assert/strict'
import test from 'node:test'
import { listCases, recommend, renderCases } from '../modules/cases.mjs'
import { acceptsSummary, axes, counterexample, inspection, reviewExperience } from '../modules/experience.mjs'
import { esc } from '../ui/icons.mjs'

const low = Object.freeze({ tool: '1.9.0', os: '5.0.0', hop: '2.3.0' })
const high = Object.freeze({ tool: '1.10.0', os: '5.1.0', hop: '2.4.0' })

test('only two of eight combinations at inclusive bounds have synthetic evidence', () => {
  for (const tool of [low.tool, high.tool]) for (const os of [low.os, high.os]) for (const hop of [low.hop, high.hop]) {
    const selection = { tool, os, hop }
    const result = reviewExperience(selection)
    assert.equal(result.grade, 'L2')
    const index = [low, high].findIndex(row => row.tool === tool && row.os === os && row.hop === hop)
    if (index === -1) {
      assert.match(result.reason, /组合未验证/)
      assert.equal(result.summary, null)
      assert.equal(acceptsSummary(reviewExperience(low).summary, selection), false)
    } else {
      assert.deepEqual(JSON.parse(result.summary), {
        schema: 1, leaf: 'hop.ai-card.inspect', tool, os, hop, outcome: 'same-game-id', proof: 'SIM-CARD-0' + (index + 1),
      })
      assert.equal(acceptsSummary(result.summary, selection), true)
      assert.equal(acceptsSummary(result.summary, [low, high][1 - index]), false)
    }
  }
  assert.match(reviewExperience({ ...low, tool: '1.9.99' }).reason, /组合未验证/)
})

test('out-of-range, missing and malformed versions pause only this use without mutating knowledge', () => {
  const before = reviewExperience(low)
  for (const { key, label, outside } of axes) {
    for (const value of [outside, '0.0.0', '99.0.0', '', undefined, null, 5, ['5.0.0'], '1.09.0', '1.9.0-beta', '1.9.0\n']) {
      const selected = { ...low, [key]: value }
      const result = reviewExperience(selected)
      assert.equal(result.summary, null)
      assert.equal(result.grade, before.grade)
      assert.ok(result.reason.startsWith(label))
      assert.match(result.reason, value === outside || value === '0.0.0' || value === '99.0.0' ? /超出范围/ : /版本未知/)
      assert.equal(acceptsSummary(before.summary, selected), false)
    }
  }
  assert.deepEqual(reviewExperience(low), before)
})

test('client rejects non-version input and receiver rejects extra fields, free text and forged outcomes independently', () => {
  const { summary } = reviewExperience(low)
  const packet = JSON.parse(summary)
  for (const key of ['userId', 'sessionId', 'private', 'text', 'token', 'cookie', 'rawLog', 'chainOfThought', 'reasoning', '__proto__']) {
    assert.equal(reviewExperience({ ...low, [key]: 'synthetic' }).summary, null)
    assert.equal(acceptsSummary(JSON.stringify({ ...packet, [key]: '' }), low), false)
  }
  const accessor = Object.defineProperty({ ...low }, 'os', { get: () => assert.fail('unexpected read') })
  for (const value of [null, [], {}, Object.create(low), accessor, { ...low, [Symbol()]: 1 }, { ...low, tool: 'free text' }]) {
    assert.equal(reviewExperience(value).summary, null)
    assert.equal(acceptsSummary(summary, value), false)
  }
  for (const key of Object.keys(packet)) {
    for (const value of [undefined, 'synthetic', { rawLog: 'synthetic' }, [packet[key]]]) {
      assert.equal(acceptsSummary(JSON.stringify({ ...packet, [key]: value }), low), false)
    }
  }
  for (const message of [null, packet, [summary], '', summary + ' ', summary.replace('{', '{"leaf":"free text",')]) {
    assert.equal(acceptsSummary(message, low), false)
  }
})

test('the manual counterexample and synthetic leaf never enter the searchable catalog', () => {
  const catalog = listCases()
  assert.equal(catalog.length, 3)
  for (const text of [inspection.leaf, ...Object.values(counterexample)]) {
    assert.ok(!JSON.stringify(catalog).includes(text))
    assert.ok(!JSON.stringify(recommend(text)).includes(text))
  }
  assert.deepEqual(recommend('首屏固定坐标'), [])
  assert.equal(recommend('PG-251')[0].id, 'CASE-251')
})

test('folded rehearsal only appears on the sample and its verification leaf, leaving forms and navigation intact', () => {
  const host = { contains: () => true }
  const ctx = {
    state: { items: [{ id: 'PG-251', title: '首发卡片' }] }, ui: {}, icon: () => '', esc,
    render: () => renderCases(host, ctx), save: () => assert.fail('unexpected write'),
  }
  const click = dataset => host.onclick({ target: { closest: () => ({ dataset }) } })
  const change = (cseSelect, value) => host.onchange({ target: { dataset: { cseSelect }, value } })
  ctx.render()
  assert.match(host.innerHTML, /<details class="cse-inset cse-review" data-cse-review>/)
  assert.match(host.innerHTML, /真机未实测.*不上传.*不参与自动推荐/)
  assert.match(host.innerHTML, /已证伪路径.*触发条件.*可行替代/s)
  assert.equal(host.innerHTML.match(/data-cse-axis=/g).length, 3)
  change('version', '1')
  assert.doesNotMatch(host.innerHTML, /data-cse-review/)
  click({ cseTab: 'tree' })
  assert.doesNotMatch(host.innerHTML, /data-cse-review/)
  click({ cse: 'node', value: 'N2' })
  assert.match(host.innerHTML, /data-cse-form="summary".*data-cse-review/s)
  const before = structuredClone(ctx.state)
  const verdict = {}, extra = { checked: false }
  const controls = Object.fromEntries(axes.map(({ key }) => ['[data-cse-axis="' + key + '"]', { value: low[key] }]))
  const panel = { querySelector: selector => ({ ...controls, '[data-cse-extra]': extra, '[data-cse-verdict]': verdict })[selector] }
  const update = () => host.onchange({ target: { dataset: { cseSelect: 'review' }, closest: () => panel } })
  controls['[data-cse-axis="tool"]'].value = high.tool
  update()
  assert.match(verdict.innerHTML, /暂停本次复用.*组合未验证.*L2.*人工查阅/s)
  assert.doesNotMatch(verdict.innerHTML, /<code>/)
  controls['[data-cse-axis="tool"]'].value = low.tool
  extra.checked = true
  update()
  assert.match(verdict.innerHTML, /本地接收端拒绝摘要/)
  extra.checked = false
  update()
  assert.match(verdict.innerHTML, /本地接收端复核通过/)
  assert.deepEqual(ctx.state, before)
  click({ cseTab: 'ontology' })
  assert.match(host.innerHTML, /cse-graph/)
  assert.doesNotMatch(host.innerHTML, /data-cse-review/)
})
