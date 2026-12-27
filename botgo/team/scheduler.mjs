/** Multi-agent DAG task scheduler with bounded concurrency, retry limit,
 * stall guard (no concurrency=1 deadlock), and separation-of-duties acceptance. */
import { randomUUID } from 'node:crypto'
import { checkId, problem } from '../store.mjs'

const TERMINAL_BAD = new Set(['failed', 'cancelled', 'interrupted', 'rejected'])

function cleanTitle(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) {
    throw problem('任务标题无效', 400)
  }
  return value.trim()
}

export function createTeamScheduler({
  ledger,
  mailbox = null,
  maxConcurrency = 2,
  maxRetries = 2,
  stallTimeoutMs = 30000,
  executor = null,
  onEvent = null,
} = {}) {
  if (!ledger?.db) throw problem('需要有效的账本实例', 500)
  if (!Number.isSafeInteger(maxConcurrency) || maxConcurrency < 1) throw problem('无效的并发上限', 400)
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) throw problem('无效的重试次数', 400)
  if (!Number.isSafeInteger(stallTimeoutMs) || stallTimeoutMs < 10) throw problem('无效的超时阈值', 400)

  const db = ledger.db
  const active = new Map() // taskId -> { abort, timer, runToken, startedAt }
  let currentExecutor = executor
  let closed = false

  function emit(type, task, detail = '') {
    const ev = {
      type,
      taskId: task.taskId,
      status: task.status,
      version: task.version,
      assignee: task.assignee,
      executorId: task.executorId,
      acceptorId: task.acceptorId,
      attempts: task.attempts,
      detail,
      at: task.updatedAt,
    }
    ledger.recordStreamEvent('team', task.taskId, type, ev)
    if (typeof onEvent === 'function') {
      try { onEvent(type, task, ev) } catch {}
    }
  }

  function get(taskId) {
    const row = db.prepare('SELECT body FROM botgo_team_tasks WHERE id=?').get(checkId(taskId))
    return row ? JSON.parse(row.body) : null
  }

  function list() {
    return db.prepare('SELECT body FROM botgo_team_tasks ORDER BY created ASC, rowid ASC')
      .all().map(r => JSON.parse(r.body))
  }

  function save(task) {
    db.prepare('INSERT INTO botgo_team_tasks(id,created,updated,body) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated, body=excluded.body')
      .run(task.taskId, task.createdAt, task.updatedAt, JSON.stringify(task))
    return task
  }

  function hasCycle(newTaskId, newDeps) {
    const tasks = new Map(list().map(t => [t.taskId, t.deps]))
    tasks.set(newTaskId, newDeps)
    const visiting = new Set()
    const visited = new Set()

    function dfs(id) {
      if (visiting.has(id)) return true
      if (visited.has(id)) return false
      visiting.add(id)
      for (const dep of tasks.get(id) ?? []) {
        if (dfs(dep)) return true
      }
      visiting.delete(id)
      visited.add(id)
      return false
    }
    return dfs(newTaskId)
  }

  function depsSatisfied(task, byId) {
    return task.deps.every(depId => byId.get(depId)?.status === 'accepted')
  }

  function failedDep(task, byId) {
    return task.deps.find(depId => TERMINAL_BAD.has(byId.get(depId)?.status))
  }

  function addTask({
    taskId = 'tm-' + randomUUID().slice(0, 12),
    title,
    deps = [],
    assignee,
    acceptor = null,
    maxRetries: taskMaxRetries = maxRetries,
    context = null,
  } = {}) {
    checkId(taskId)
    const clean = cleanTitle(title)
    checkId(assignee)
    if (acceptor != null) {
      checkId(acceptor)
      if (acceptor === assignee) throw problem('验收者不能与执行者相同', 400)
    }
    if (!Array.isArray(deps)) throw problem('依赖列表格式错误', 400)
    const uniqueDeps = [...new Set(deps.map(d => checkId(d)))]
    if (uniqueDeps.includes(taskId)) throw problem('任务不能依赖自身', 400)
    if (!Number.isSafeInteger(taskMaxRetries) || taskMaxRetries < 0) throw problem('无效的重试次数', 400)
    if (get(taskId)) throw problem('团队任务编号已存在', 409)
    if (hasCycle(taskId, uniqueDeps)) throw problem('检测到任务依赖环', 400)

    const byId = new Map(list().map(t => [t.taskId, t]))
    const now = Date.now()
    const ready = uniqueDeps.length === 0 || uniqueDeps.every(d => byId.get(d)?.status === 'accepted')
    const task = {
      taskId,
      title: clean,
      deps: uniqueDeps,
      assignee,
      executorId: null,
      acceptor: acceptor ?? null,
      acceptorId: null,
      status: ready ? 'ready' : 'pending',
      version: 1,
      baseVersion: null,
      attempts: 0,
      maxRetries: taskMaxRetries,
      context: context ?? null,
      result: null,
      error: null,
      acceptanceNote: null,
      stalledAt: null,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
    }
    save(task)
    emit('team.task.created', task, ready ? '任务已就绪' : '等待前置依赖完成')
    if (currentExecutor) void tick()
    return task
  }

  function handleExecutionFailure(taskId, runToken, reason, stalled = false) {
    const entry = active.get(taskId)
    if (entry && entry.runToken !== runToken) return
    if (entry) {
      clearTimeout(entry.timer)
      active.delete(taskId)
    }
    const task = get(taskId)
    if (!task || task.status !== 'running') return

    const now = Date.now()
    const canRetry = task.attempts <= task.maxRetries
    const next = {
      ...task,
      status: canRetry ? 'ready' : 'failed',
      version: task.version + 1,
      error: reason || (stalled ? '执行超时已触发防卡死保护' : '执行失败'),
      stalledAt: stalled ? now : task.stalledAt,
      updatedAt: now,
      finishedAt: canRetry ? null : now,
    }
    save(next)
    emit(canRetry ? 'team.task.retry' : 'team.task.failed', next, next.error)
    if (!closed) queueMicrotask(() => { void tick() })
  }

  function launch(task) {
    const now = Date.now()
    const runToken = randomUUID()
    const running = {
      ...task,
      status: 'running',
      executorId: task.assignee,
      attempts: task.attempts + 1,
      version: task.version + 1,
      error: null,
      startedAt: now,
      updatedAt: now,
    }
    save(running)
    emit('team.task.running', running, `第 ${running.attempts} 次执行`)

    const abort = new AbortController()
    const timer = setTimeout(() => {
      abort.abort(new Error('STALL_TIMEOUT'))
      handleExecutionFailure(task.taskId, runToken, `执行超时 (${stallTimeoutMs}ms)，已释放并发槽位`, true)
    }, stallTimeoutMs)
    timer.unref?.()

    active.set(task.taskId, { abort, timer, runToken, startedAt: now })

    Promise.resolve()
      .then(() => currentExecutor(running, { signal: abort.signal, attempt: running.attempts }))
      .then(output => {
        const entry = active.get(task.taskId)
        if (!entry || entry.runToken !== runToken || abort.signal.aborted) return
        clearTimeout(entry.timer)
        active.delete(task.taskId)
        const latest = get(task.taskId)
        if (!latest || latest.status !== 'running') return
        const doneAt = Date.now()
        const nextVersion = latest.version + 1
        const awaiting = {
          ...latest,
          status: 'awaiting_acceptance',
          version: nextVersion,
          baseVersion: nextVersion,
          result: output ?? { ok: true },
          error: null,
          updatedAt: doneAt,
          finishedAt: doneAt,
        }
        save(awaiting)
        emit('team.task.awaiting_acceptance', awaiting, '执行完成，等待独立验收')
        if (mailbox && awaiting.acceptor) {
          try {
            mailbox.send({
              from: awaiting.executorId,
              to: awaiting.acceptor,
              topic: 'acceptance_requested',
              deliveryKey: `accept-${awaiting.taskId}-v${awaiting.version}`,
              taskId: awaiting.taskId,
              payload: { taskId: awaiting.taskId, version: awaiting.version },
            })
          } catch {}
        }
        if (!closed) queueMicrotask(() => { void tick() })
      })
      .catch(err => {
        if (abort.signal.aborted) return
        handleExecutionFailure(task.taskId, runToken, err?.message || '执行异常', false)
      })
  }

  function tick() {
    if (closed) return { dispatched: [] }
    const now = Date.now()
    // 1. Stall guard check on active runs (also catches manual/clock-driven checks)
    for (const [taskId, entry] of [...active.entries()]) {
      if (now - entry.startedAt >= stallTimeoutMs) {
        entry.abort.abort(new Error('STALL_TIMEOUT'))
        handleExecutionFailure(taskId, entry.runToken, `执行超时 (${stallTimeoutMs}ms)，已释放并发槽位`, true)
      }
    }

    // 2. Promote pending tasks whose dependencies are all accepted, or fail if a dependency failed
    const all = list()
    const byId = new Map(all.map(t => [t.taskId, t]))
    for (const task of all) {
      if (task.status !== 'pending') continue
      const badDep = failedDep(task, byId)
      if (badDep) {
        const failed = {
          ...task,
          status: 'failed',
          version: task.version + 1,
          error: `前置依赖 ${badDep} 未通过`,
          updatedAt: Date.now(),
          finishedAt: Date.now(),
        }
        save(failed)
        byId.set(task.taskId, failed)
        emit('team.task.failed', failed, failed.error)
      } else if (depsSatisfied(task, byId)) {
        const ready = {
          ...task,
          status: 'ready',
          version: task.version + 1,
          updatedAt: Date.now(),
        }
        save(ready)
        byId.set(task.taskId, ready)
        emit('team.task.ready', ready, '前置依赖已验收，任务就绪')
      }
    }

    // 3. Dispatch ready tasks up to maxConcurrency when an executor is configured
    const dispatched = []
    if (currentExecutor) {
      const readyTasks = [...byId.values()].filter(t => t.status === 'ready')
      for (const task of readyTasks) {
        if (active.size >= maxConcurrency) break
        launch(task)
        dispatched.push(task.taskId)
      }
    }
    return { dispatched }
  }

  /** Manually record execution completion (for UI or external worker flows). */
  function completeExecution(taskId, { executorId, result = { ok: true } } = {}) {
    checkId(executorId)
    const task = get(taskId)
    if (!task) throw problem('找不到团队任务', 404)
    if (!['ready', 'running'].includes(task.status)) throw problem('当前状态无法提交执行结果', 409)
    const entry = active.get(taskId)
    if (entry) {
      clearTimeout(entry.timer)
      active.delete(taskId)
    }
    const now = Date.now()
    const nextVersion = task.version + 1
    const next = {
      ...task,
      status: 'awaiting_acceptance',
      executorId,
      attempts: task.status === 'ready' ? task.attempts + 1 : task.attempts,
      version: nextVersion,
      baseVersion: nextVersion,
      result,
      error: null,
      updatedAt: now,
      finishedAt: now,
    }
    save(next)
    emit('team.task.awaiting_acceptance', next, '已提交执行结果，等待独立验收')
    return next
  }

  /** Mutate task context and bump version so stale acceptances are rejected. */
  function bumpContext(taskId, { context = null, reason = '上下文已变更' } = {}) {
    const task = get(taskId)
    if (!task) throw problem('找不到团队任务', 404)
    if (['accepted', 'cancelled'].includes(task.status)) throw problem('任务已终结，无法更新上下文', 409)
    const next = {
      ...task,
      context,
      version: task.version + 1,
      updatedAt: Date.now(),
    }
    save(next)
    emit('team.task.context_updated', next, reason)
    return next
  }

  function verifyAcceptor(task, acceptorId, expectedVersion) {
    checkId(acceptorId)
    if (task.status !== 'awaiting_acceptance') {
      throw problem('任务当前不处于待验收状态', 409)
    }
    // Separation of duties: executor cannot self-accept.
    if (acceptorId === task.executorId || acceptorId === task.assignee) {
      throw problem('执行者不能自验收自己的任务', 403)
    }
    // Stale-context / version guard.
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion !== task.version || task.baseVersion !== task.version) {
      throw problem('上下文版本已过期，请刷新后重新验收', 409)
    }
  }

  function acceptTask(taskId, { acceptorId, expectedVersion, note = null } = {}) {
    const task = get(taskId)
    if (!task) throw problem('找不到团队任务', 404)
    verifyAcceptor(task, acceptorId, expectedVersion)
    if (note != null && (typeof note !== 'string' || note.length > 240)) {
      throw problem('验收备注过长', 400)
    }
    const now = Date.now()
    const next = {
      ...task,
      status: 'accepted',
      acceptorId,
      acceptanceNote: note ? note.trim() : null,
      version: task.version + 1,
      updatedAt: now,
      acceptedAt: now,
    }
    save(next)
    emit('team.task.accepted', next, `已由 ${acceptorId} 验收通过`)
    tick()
    return next
  }

  function rejectTask(taskId, { acceptorId, expectedVersion, reason = '验收未通过' } = {}) {
    const task = get(taskId)
    if (!task) throw problem('找不到团队任务', 404)
    verifyAcceptor(task, acceptorId, expectedVersion)
    if (typeof reason !== 'string' || !reason.trim() || reason.length > 240) {
      throw problem('驳回原因无效', 400)
    }
    const now = Date.now()
    const next = {
      ...task,
      status: 'rejected',
      acceptorId,
      acceptanceNote: reason.trim(),
      version: task.version + 1,
      updatedAt: now,
    }
    save(next)
    emit('team.task.rejected', next, reason.trim())
    tick()
    return next
  }

  function stats() {
    const all = list()
    const counts = {
      total: all.length,
      pending: 0,
      ready: 0,
      running: 0,
      awaiting_acceptance: 0,
      accepted: 0,
      rejected: 0,
      failed: 0,
      interrupted: 0,
      maxConcurrency,
      maxRetries,
      activeCount: active.size,
    }
    for (const t of all) {
      if (Object.hasOwn(counts, t.status)) counts[t.status]++
    }
    return counts
  }

  function snapshot() {
    return {
      tasks: list(),
      mailbox: mailbox ? mailbox.list() : [],
      stats: stats(),
    }
  }

  function setExecutor(fn) {
    currentExecutor = fn
    if (fn) tick()
  }

  function close() {
    closed = true
    for (const [taskId, entry] of active.entries()) {
      clearTimeout(entry.timer)
      entry.abort.abort(new Error('SCHEDULER_CLOSED'))
      const t = get(taskId)
      if (t && t.status === 'running') {
        save({
          ...t,
          status: 'interrupted',
          version: t.version + 1,
          error: '宿主退出，原团队任务已停止，未自动重试',
          updatedAt: Date.now(),
          finishedAt: Date.now(),
        })
      }
    }
    active.clear()
  }

  return Object.freeze({
    addTask,
    get,
    list,
    tick,
    completeExecution,
    bumpContext,
    acceptTask,
    rejectTask,
    stats,
    snapshot,
    setExecutor,
    close,
  })
}
