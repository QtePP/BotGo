import assert from 'node:assert/strict'
import test from 'node:test'
import { latestPipeline, selectLatestPipeline } from '../runtime/rehearsal/pipeline.mjs'

const query = { issueId: 'PG-252', project: 'demo-project' }
const binding = { ...query, repositoryId: 'REPO-2', repository: 'transit-service', branch: 'feature/PG-252', canRead: true }
const expected = {
  ...query, repository: 'transit-service', pipelineId: 'DEMO-25202', startedAt: '2026-12-23T09:20:00.000Z',
  status: 'failed', failureReason: '重试用例未通过', evidenceId: 'EVID-25202',
}
const current = { ...binding, ...expected, logs: 'private-log', link: 'private-url' }
const previous = {
  ...current, pipelineId: 'DEMO-90000', startedAt: '2026-12-23T08:20:00.000Z',
  status: 'success', failureReason: '', evidenceId: 'EVID-90000',
}

function select(runs, evidence = runs, bindings = [binding]) {
  return selectLatestPipeline(query, { bindings, runs, evidence })
}

test('the three fixed demo queries return only the latest eight public strings', () => {
  assert.deepEqual(latestPipeline(query), expected)
  for (const [id, repository, time, status] of [
    ['251', 'game-card', '09:10', 'success'],
    ['253', 'event-tracker', '09:30', 'running'],
  ]) {
    const input = { ...query, issueId: 'PG-' + id }
    assert.deepEqual(latestPipeline(input), {
      ...input, repository, pipelineId: 'DEMO-' + id + '02', startedAt: '2026-12-23T' + time + ':00.000Z',
      status, failureReason: '', evidenceId: 'EVID-' + id + '02',
    })
  }
  const first = latestPipeline(query)
  first.status = 'success'
  assert.deepEqual(latestPipeline(query), expected)
})

test('missing or out-of-scope requests and snapshots have no result', () => {
  for (const input of [
    null, undefined, {}, { issueId: 'PG-252' }, { ...query, project: 'other' },
    ...['PG-999', 'PG-0252', 'PG-252 ', 'pg-252', 252, ['PG-252']].map(issueId => ({ ...query, issueId })),
  ]) assert.equal(latestPipeline(input), null)
  for (const data of [null, {}, { bindings: [], runs: [] }, { bindings: [], runs: {}, evidence: [] }]) {
    assert.equal(selectLatestPipeline(query, data), null)
  }
  assert.equal(select([]), null)
})

test('count ambiguous bindings before checking read access or branch', () => {
  for (const bindings of [
    [], [binding, binding], [binding, { ...binding, canRead: false }], [binding, { ...binding, branch: 'main' }],
  ]) assert.equal(select([current], [current], bindings), null)
  for (const patch of [
    { canRead: false }, { canRead: undefined }, { canRead: 'true' }, { project: 'other' }, { issueId: 'PG-251' },
    { repository: '' }, { repository: 'bad/path' }, { repositoryId: '' }, { branch: '' }, { branch: 'feature/PG-251' },
  ]) {
    const run = { ...current, ...patch }
    assert.equal(select([run], [run], [{ ...binding, ...patch }]), null)
  }
})

test('require exact project, issue, repository identity and branch before ordering by time', () => {
  for (const patch of [
    { project: 'other' }, { issueId: 'PG-251' }, { repositoryId: 'REPO-9' },
    { repository: 'other' }, { branch: 'release/PG-252' },
  ]) {
    const unrelated = { ...previous, ...patch, pipelineId: 'DEMO-3', evidenceId: 'EVID-3', startedAt: '2026-12-23T10:20:00.000Z' }
    assert.equal(select([unrelated]), null)
    const runs = Object.freeze([unrelated, current, previous])
    assert.deepEqual(select(runs), expected)
    assert.deepEqual(select(runs.toReversed()), expected)
  }
})

test('a tie, duplicate run ID, invalid time or unsafe latest result cannot fall back to earlier success', () => {
  assert.equal(select([current, { ...previous, startedAt: current.startedAt }]), null)
  assert.equal(select([current, { ...previous, pipelineId: current.pipelineId }]), null)
  for (const patch of [
    { startedAt: undefined }, { startedAt: '2026-02-30T09:20:00.000Z' }, { startedAt: '2026-12-23T11:20:00' },
    { startedAt: '2026-13-23T09:20:00.000Z' }, { pipelineId: 'real-25202' }, { pipelineId: 'DEMO-x' },
    { evidenceId: '' }, { evidenceId: 'EVID-90000' }, { status: 'unknown' }, { failureReason: '' },
    { failureReason: 'private-log' }, { status: 'success' }, { status: 'running' },
  ]) assert.equal(select([previous, { ...current, ...patch }]), null)
})

test('the evidence must uniquely identify this run and agree with its target and result', () => {
  const runs = [current, previous]
  for (const evidence of [
    [], [previous], [current, current], [current, { ...current, evidenceId: 'EVID-2' }],
    [current, { ...current, pipelineId: 'DEMO-2' }],
  ]) assert.equal(select(runs, evidence), null)
  for (const patch of [
    { issueId: 'PG-253' }, { project: 'other' }, { repository: 'other' }, { repositoryId: 'REPO-3' },
    { branch: 'main' }, { pipelineId: 'DEMO-4' }, { evidenceId: 'EVID-4' }, { startedAt: previous.startedAt },
    { status: 'success' }, { failureReason: 'private-log' },
  ]) assert.equal(select(runs, [previous, { ...current, ...patch }]), null)
})
