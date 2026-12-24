/** In-memory rehearsal only. No external connector or caller-supplied data enters latestPipeline. */
const project = 'demo-project'
const retryFailure = '重试用例未通过'
const bindings = [
  { issueId: 'PG-251', project, repositoryId: 'REPO-1', repository: 'game-card', branch: 'feature/PG-251', canRead: true },
  { issueId: 'PG-252', project, repositoryId: 'REPO-2', repository: 'transit-service', branch: 'feature/PG-252', canRead: true },
  { issueId: 'PG-253', project, repositoryId: 'REPO-3', repository: 'event-tracker', branch: 'feature/PG-253', canRead: true },
]

function sample(binding, number, time, status, failureReason = '') {
  const { issueId, project, repositoryId, repository, branch } = binding
  return {
    issueId, project, repositoryId, repository, branch,
    pipelineId: 'DEMO-' + number, startedAt: '2026-12-23T' + time + ':00.000Z',
    status, failureReason, evidenceId: 'EVID-' + number,
  }
}

const runs = [
  sample(bindings[0], 25101, '08:10', 'running'),
  sample(bindings[0], 25102, '09:10', 'success'),
  sample(bindings[1], 25202, '09:20', 'failed', retryFailure),
  sample(bindings[1], 25201, '08:20', 'success'),
  sample({ ...bindings[1], repositoryId: 'REPO-4' }, 25203, '10:20', 'success'),
  sample({ ...bindings[1], branch: 'release/PG-252' }, 25204, '11:20', 'success'),
  sample(bindings[2], 25301, '08:30', 'success'),
  sample(bindings[2], 25302, '09:30', 'running'),
]
const demo = { bindings, runs, evidence: runs.map(run => ({ ...run })) }

function sameTarget(row, binding) {
  return row?.issueId === binding.issueId && row.project === binding.project
    && row.repositoryId === binding.repositoryId && row.repository === binding.repository
    && row.branch === binding.branch
}

function validStart(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}

/** Select by canonical UTC time within one readable binding. A bad latest run cannot expose a stale success. */
export function selectLatestPipeline(query, snapshot) {
  if (query?.project !== project || typeof query.issueId !== 'string' || !/^PG-[1-9]\d{0,8}$/.test(query.issueId)
    || !Array.isArray(snapshot?.bindings) || !Array.isArray(snapshot.runs) || !Array.isArray(snapshot.evidence)) return null

  const { issueId } = query
  const matches = snapshot.bindings.filter(row => row?.issueId === issueId && row.project === project)
  const binding = matches[0]
  if (matches.length !== 1 || binding.canRead !== true
    || typeof binding.repositoryId !== 'string' || !/^REPO-[1-9]\d{0,8}$/.test(binding.repositoryId)
    || typeof binding.repository !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(binding.repository)
    || binding.branch !== 'feature/' + issueId) return null

  const candidates = snapshot.runs.filter(run => sameTarget(run, binding))
  if (!candidates.length || candidates.some(run => !validStart(run.startedAt))) return null
  const latest = candidates.reduce((a, b) => a.startedAt > b.startedAt ? a : b)
  const { pipelineId, startedAt, status, failureReason, evidenceId } = latest
  if (candidates.filter(run => run.startedAt === startedAt).length !== 1
    || typeof pipelineId !== 'string' || !/^DEMO-[1-9]\d{0,8}$/.test(pipelineId)
    || snapshot.runs.filter(run => run?.pipelineId === pipelineId).length !== 1
    || !['success', 'failed', 'running'].includes(status)
    || failureReason !== (status === 'failed' ? retryFailure : '')
    || evidenceId !== 'EVID-' + pipelineId.slice(5)) return null

  const proofs = snapshot.evidence.filter(row => row?.evidenceId === evidenceId || row?.pipelineId === pipelineId)
  const proof = proofs[0]
  if (proofs.length !== 1 || !sameTarget(proof, binding) || proof.evidenceId !== evidenceId
    || proof.pipelineId !== pipelineId || proof.startedAt !== startedAt
    || proof.status !== status || proof.failureReason !== failureReason) return null

  return { issueId, project, repository: binding.repository, pipelineId, startedAt, status, failureReason, evidenceId }
}

/** Return eight public strings from the fixed local demo or null when the lookup is unverified. */
export function latestPipeline(query) {
  return selectLatestPipeline(query, demo)
}
