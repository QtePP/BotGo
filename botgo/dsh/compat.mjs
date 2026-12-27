/** Zero-dependency DSH 0.3 -> 0.4 capability probe and compatibility adapter.
 * Probes runtime surfaces dynamically without coupling to private internals. */
import { randomUUID } from 'node:crypto'
import { problem } from './protocol.mjs'

function serviceOf(ctx, name) {
  if (!ctx || typeof ctx !== 'object') return undefined
  if (typeof ctx.get === 'function') {
    const svc = ctx.get(name)
    if (svc !== undefined) return svc
  }
  return ctx[name]
}

function extractEnvironmentPath(environments) {
  if (!environments || typeof environments !== 'object') return null
  if (typeof environments.active?.path === 'string' && environments.active.path) return environments.active.path
  if (typeof environments.default?.path === 'string' && environments.default.path) return environments.default.path
  if (typeof environments.cwd === 'string' && environments.cwd) return environments.cwd
  if (typeof environments.path === 'string' && environments.path) return environments.path
  if (typeof environments.get === 'function') {
    const entry = environments.get('default') ?? environments.get('active')
    if (typeof entry?.path === 'string' && entry.path) return entry.path
    if (typeof entry?.cwd === 'string' && entry.cwd) return entry.cwd
  }
  if (Array.isArray(environments)) {
    for (const item of environments) {
      if (typeof item?.path === 'string' && item.path) return item.path
      if (typeof item?.cwd === 'string' && item.cwd) return item.cwd
    }
  }
  return null
}

/** Resolve workspace path preferring DSH 0.4 `registry.environments` over 0.3 `workspace.path`. */
export function resolveWorkspacePath(ctx, fallback = process.cwd()) {
  const registry = serviceOf(ctx, 'registry')
  const envPath = extractEnvironmentPath(registry?.environments)
  if (envPath) return envPath
  const workspace = serviceOf(ctx, 'workspace')
  if (typeof workspace?.path === 'string' && workspace.path) return workspace.path
  return fallback
}

/** Probe DSH 0.3 vs 0.4 runtime capabilities on a Cordis context and optional agent. */
export function probeCapabilities(ctx, agent = null) {
  const registry = serviceOf(ctx, 'registry')
  const workspace = serviceOf(ctx, 'workspace')
  const subagents = serviceOf(ctx, 'subagents')

  const hasRegistryEnvironments = Boolean(registry && typeof registry === 'object' && registry.environments != null)
  const hasWorkspacePath = typeof workspace?.path === 'string' && workspace.path.length > 0
  const workspaceMode = hasRegistryEnvironments ? 'registry.environments' : hasWorkspacePath ? 'workspace.path' : 'cwd'

  const hasStartActivation = typeof subagents?.startActivation === 'function'
  const hasLegacySubagent = typeof subagents?.start === 'function' || typeof subagents?.spawn === 'function'
  const subagentsMode = hasStartActivation ? 'startActivation' : hasLegacySubagent ? 'legacy' : 'none'

  const hasFollowup = typeof agent?.followup === 'function'
  const hasSendMessage = typeof agent?.sendMessage === 'function'
  const messagingMode = hasFollowup ? 'followup' : hasSendMessage ? 'sendMessage' : 'none'

  const hasOwnEvents = typeof agent?.ownEvents === 'function'
    || typeof agent?.session?.ownEvents === 'function'
    || typeof ctx?.ownEvents === 'function'
  const hasSessionEvent = typeof agent?.ctx?.on === 'function' || typeof ctx?.on === 'function'
  const eventsMode = hasOwnEvents ? 'ownEvents' : hasSessionEvent ? 'session/event' : 'none'

  const v4Signals = hasRegistryEnvironments || hasStartActivation || hasFollowup || hasOwnEvents
  const v3Signals = hasWorkspacePath || hasSendMessage
  const dshGeneration = v4Signals ? '0.4' : v3Signals ? '0.3' : 'unknown'

  return {
    dshGeneration,
    workspace: {
      mode: workspaceMode,
      hasRegistryEnvironments,
      hasWorkspacePath,
    },
    subagents: {
      mode: subagentsMode,
      hasStartActivation,
      hasDispose: hasStartActivation || typeof subagents?.dispose === 'function',
    },
    messaging: {
      mode: messagingMode,
      hasFollowup,
      hasSendMessage,
    },
    events: {
      mode: eventsMode,
      hasOwnEvents,
      hasSessionEvent,
    },
  }
}

async function disposeHandle(handle) {
  if (!handle || typeof handle !== 'object') return false
  if (typeof handle.dispose === 'function') {
    await handle.dispose()
    return true
  }
  if (typeof handle[Symbol.asyncDispose] === 'function') {
    await handle[Symbol.asyncDispose]()
    return true
  }
  if (typeof handle[Symbol.dispose] === 'function') {
    handle[Symbol.dispose]()
    return true
  }
  return false
}

/** Track subagent activation handles and guarantee deterministic disposal. */
export function createActivationTracker() {
  const handles = new Map()
  const disposed = new Set()

  async function dispose(id) {
    if (disposed.has(id)) return false
    const handle = handles.get(id)
    if (!handle) return false
    handles.delete(id)
    disposed.add(id)
    await disposeHandle(handle)
    return true
  }

  function track(handle, id = 'act-' + randomUUID().slice(0, 12)) {
    if (!handle || typeof handle !== 'object') throw problem('DSH_INVALID_ACTIVATION')
    handles.set(id, handle)
    return {
      id,
      handle,
      dispose: () => dispose(id),
    }
  }

  async function start(ctxOrSubagents, ...args) {
    const subagents = typeof ctxOrSubagents?.startActivation === 'function'
      ? ctxOrSubagents
      : serviceOf(ctxOrSubagents, 'subagents')
    if (typeof subagents?.startActivation !== 'function') {
      throw problem('DSH_SUBAGENTS_UNAVAILABLE')
    }
    const handle = await subagents.startActivation(...args)
    return track(handle)
  }

  async function disposeAll() {
    const ids = [...handles.keys()]
    const results = await Promise.allSettled(ids.map(id => dispose(id)))
    return results.filter(r => r.status === 'fulfilled' && r.value).length
  }

  return Object.freeze({
    start,
    track,
    dispose,
    disposeAll,
    get size() { return handles.size },
    list() { return [...handles.keys()] },
  })
}

/** Send a user message to a DSH agent, preferring 0.4 `followup` over 0.3 `sendMessage`. */
export function dispatchAgentMessage(agent, message) {
  if (typeof agent?.followup === 'function') {
    return { mode: 'followup', result: agent.followup(message) }
  }
  if (typeof agent?.sendMessage === 'function') {
    return { mode: 'sendMessage', result: agent.sendMessage(message) }
  }
  throw problem('DSH_MESSAGE_UNSUPPORTED')
}

/** Subscribe to agent/session events, preferring `ownEvents()` over `session/event`. */
export function subscribeAgentEvents(agent, ctx, handler) {
  if (typeof handler !== 'function') throw problem('DSH_INVALID_HANDLER')
  const ownSource = typeof agent?.ownEvents === 'function'
    ? () => agent.ownEvents(handler)
    : typeof agent?.session?.ownEvents === 'function'
      ? () => agent.session.ownEvents(handler)
      : typeof ctx?.ownEvents === 'function'
        ? () => ctx.ownEvents(handler)
        : null

  if (ownSource) {
    const sub = ownSource()
    if (typeof sub === 'function') return { mode: 'ownEvents', dispose: sub }
    if (typeof sub?.dispose === 'function') return { mode: 'ownEvents', dispose: () => sub.dispose() }
    if (typeof sub?.[Symbol.dispose] === 'function') return { mode: 'ownEvents', dispose: () => sub[Symbol.dispose]() }
    if (sub && typeof sub[Symbol.asyncIterator] === 'function') {
      let stopped = false
      const iter = sub[Symbol.asyncIterator]()
      void (async () => {
        try {
          while (!stopped) {
            const next = await iter.next()
            if (stopped || next.done) break
            handler(agent?.session ?? null, next.value)
          }
        } catch {}
      })()
      return {
        mode: 'ownEvents',
        dispose: () => {
          stopped = true
          if (typeof iter.return === 'function') void iter.return()
        },
      }
    }
    return { mode: 'ownEvents', dispose: () => {} }
  }

  const emitter = typeof agent?.ctx?.on === 'function' ? agent.ctx : ctx
  if (typeof emitter?.on === 'function') {
    const off = emitter.on('session/event', handler)
    return { mode: 'session/event', dispose: typeof off === 'function' ? off : () => {} }
  }
  return { mode: 'none', dispose: () => {} }
}
