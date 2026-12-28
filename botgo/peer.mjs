/** BotGo's stdio entry for a locally provisioned PeerNode command.
 * No shell expansion, address supplied by the caller, or implicit node selection. */
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { isAbsolute } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { checkId, correlation, finished } from './store.mjs'
import { failure, isSupportedProtocol, peerName, peerProtocolV2 } from './peer-contract.mjs'

export { createPeerAdapter } from './peer-contract.mjs'

const maxBytes = 4096
const decoder = new TextDecoder('utf-8', { fatal: true })
const plain = new Map([['汇报进度', 'report'], ['读取演练', 'inspect']])
const valueFlags = new Set(['--profile', '--node', '--delivery', '--after', '--interval'])
const boolFlags = new Set(['--stream'])

function parseNonNegInt(raw, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) throw Error('Invalid integer')
  const n = Number(raw)
  if (!Number.isSafeInteger(n) || n < min || n > max) throw Error('Out of range')
  return n
}

function options(argv, defaultProfile) {
  const flags = new Map()
  for (let i = 0; i < argv.length;) {
    const flag = argv[i]
    if (boolFlags.has(flag)) {
      if (flags.has(flag)) throw Error('Duplicate flag')
      flags.set(flag, true)
      i += 1
      continue
    }
    if (valueFlags.has(flag)) {
      const value = argv[i + 1]
      if (flags.has(flag) || !value) throw Error('Invalid flags')
      flags.set(flag, value)
      i += 2
      continue
    }
    throw Error('Invalid flags')
  }
  const nodeId = peerName(flags.get('--node'))
  const profile = flags.get('--profile') ?? defaultProfile()
  if (!isAbsolute(profile)) throw Error('Absolute profile required')
  const delivery = flags.has('--delivery') ? checkId(flags.get('--delivery')) : null
  const stream = flags.get('--stream') === true
  if (stream && delivery) throw Error('Invalid flags')
  const after = flags.has('--after') ? parseNonNegInt(flags.get('--after'), 0) : null
  const intervalMs = flags.has('--interval') ? parseNonNegInt(flags.get('--interval'), 20, 30000) : 250
  return { nodeId, profile, delivery, stream, after, intervalMs }
}

// Resynchronise at the next newline without keeping an unbounded partial frame.
export async function* frames(input) {
  const buffer = Buffer.alloc(maxBytes)
  let overflow = false, n = 0
  const frame = () => {
    if (overflow) return null
    try { return decoder.decode(buffer.subarray(0, n)).trim() } catch { return null }
  }
  for await (const bytes of input) {
    const chunk = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
    let start = 0
    while (start < chunk.length) {
      const newline = chunk.indexOf(10, start)
      const stop = newline < 0 ? chunk.length : newline
      if (stop - start > maxBytes - n) overflow = true
      if (!overflow) n += chunk.copy(buffer, n, start, stop)
      if (newline < 0) break
      yield frame()
      n = 0
      overflow = false
      start = newline + 1
    }
  }
  if (overflow || n) yield frame()
}

function validateSubscribeMessage(msg, nodeId) {
  if (!msg || typeof msg !== 'object' || Object.getPrototypeOf(msg) !== Object.prototype) return null
  const allowed = ['protocol', 'op', 'nodeId', 'after', 'intervalMs', 'includeSnapshot', 'maxEvents']
  if (Object.keys(msg).some(k => !allowed.includes(k))) return null
  if (Object.hasOwn(msg, 'protocol') && msg.protocol !== peerProtocolV2) return null
  if (Object.hasOwn(msg, 'nodeId') && msg.nodeId !== nodeId) return null
  if (Object.hasOwn(msg, 'after') && (!Number.isSafeInteger(msg.after) || msg.after < 0)) return null
  if (Object.hasOwn(msg, 'intervalMs') && (!Number.isSafeInteger(msg.intervalMs) || msg.intervalMs < 20 || msg.intervalMs > 30000)) return null
  if (Object.hasOwn(msg, 'includeSnapshot') && typeof msg.includeSnapshot !== 'boolean') return null
  if (Object.hasOwn(msg, 'maxEvents') && (!Number.isSafeInteger(msg.maxEvents) || msg.maxEvents < 1 || msg.maxEvents > 10000)) return null
  return {
    after: Object.hasOwn(msg, 'after') ? msg.after : null,
    intervalMs: msg.intervalMs ?? 250,
    includeSnapshot: msg.includeSnapshot !== false,
    maxEvents: msg.maxEvents ?? Infinity,
  }
}

async function runPlazaStream({ cfg, control, write, signal, after = null, intervalMs = 250, includeSnapshot = true, maxEvents = Infinity }) {
  const request = msg => control(cfg.profile, { op: 'peer', nodeId: cfg.nodeId, message: msg })
  let cursor = after ?? 0
  if (includeSnapshot) {
    let snap
    try {
      snap = await request({ protocol: peerProtocolV2, op: 'plaza_snapshot', nodeId: cfg.nodeId })
    } catch {
      await write(failure('HOST_UNAVAILABLE', peerProtocolV2))
      return 2
    }
    if (!snap?.ok || snap.protocol !== peerProtocolV2) {
      await write(isSupportedProtocol(snap?.protocol) ? snap : failure('HOST_PROTOCOL', peerProtocolV2))
      return 2
    }
    if (after === null && Number.isSafeInteger(snap.snapshot?.seq)) {
      cursor = snap.snapshot.seq
    }
    await write({
      ok: true,
      protocol: peerProtocolV2,
      stream: true,
      type: 'plaza_snapshot',
      snapshot: snap.snapshot,
    })
  }

  let pushed = 0
  while (!signal?.aborted && pushed < maxEvents) {
    let page
    try {
      page = await request({
        protocol: peerProtocolV2,
        op: 'plaza_events',
        nodeId: cfg.nodeId,
        after: cursor,
        limit: Math.min(64, Number.isFinite(maxEvents) ? Math.max(1, maxEvents - pushed) : 64),
      })
    } catch {
      await write(failure('HOST_UNAVAILABLE', peerProtocolV2))
      return 2
    }
    if (!page?.ok || page.protocol !== peerProtocolV2) {
      await write(isSupportedProtocol(page?.protocol) ? page : failure('HOST_PROTOCOL', peerProtocolV2))
      return 2
    }
    const events = Array.isArray(page.events) ? page.events : []
    for (const ev of events) {
      if (signal?.aborted || pushed >= maxEvents) break
      await write({
        ok: true,
        protocol: peerProtocolV2,
        stream: true,
        type: 'plaza_event',
        event: ev,
      })
      pushed++
    }
    if (Number.isSafeInteger(page.nextAfter) && page.nextAfter > cursor) {
      cursor = page.nextAfter
    }
    if (signal?.aborted || pushed >= maxEvents) break
    if (page.hasMore) continue
    try {
      await delay(intervalMs, undefined, signal ? { signal } : undefined)
    } catch {
      break
    }
  }
  return 0
}

async function relay(line, cfg, control, timeoutMs) {
  if (line === null) return failure('INVALID_FRAME')
  const kind = plain.get(line)
  let message
  if (kind) {
    // Fixed delivery IDs also work across one-shot process restarts.
    const id = cfg.delivery ?? randomUUID()
    message = { op: 'submit', kind, nodeId: cfg.nodeId, taskId: id, runId: id, sessionId: id }
  } else {
    if (cfg.delivery) return failure('TEXT_ONLY')
    try { message = JSON.parse(line) } catch { return failure('INVALID_MESSAGE') }
  }
  const request = msg => control(cfg.profile, { op: 'peer', nodeId: cfg.nodeId, message: msg })
  try {
    const started = Date.now()
    let data = await request(message)
    if (kind) {
      const query = { op: 'status', ...correlation(message) }
      while (data?.ok && data.task && !finished(data.task.status)) {
        if (Date.now() - started >= timeoutMs) return { ...data, pending: true }
        await delay(250)
        data = await request(query)
      }
    }
    return isSupportedProtocol(data?.protocol) ? data : failure('HOST_PROTOCOL')
  } catch { return failure('HOST_UNAVAILABLE') }
}

export async function runPeer({ argv, input, output, control, defaultProfile, timeoutMs = 30000, signal, maxEvents = Infinity }) {
  const write = async response => {
    if (!output.write(JSON.stringify(response) + '\n')) await once(output, 'drain')
  }
  let cfg
  try { cfg = options(argv, defaultProfile) } catch {
    await write(failure('INVALID_OPTIONS'))
    return 2
  }
  if (cfg.stream) {
    return runPlazaStream({
      cfg,
      control,
      write,
      signal,
      after: cfg.after,
      intervalMs: cfg.intervalMs,
      includeSnapshot: true,
      maxEvents,
    })
  }
  let status = 0
  for await (const frame of frames(input)) {
    if (frame !== null && !cfg.delivery && !plain.has(frame)) {
      let parsed = null
      try { parsed = JSON.parse(frame) } catch {}
      if (parsed && typeof parsed === 'object' && parsed.op === 'subscribe') {
        const sub = validateSubscribeMessage(parsed, cfg.nodeId)
        if (!sub) {
          status = 2
          await write(failure('INVALID_MESSAGE', peerProtocolV2))
          continue
        }
        const subStatus = await runPlazaStream({
          cfg,
          control,
          write,
          signal,
          after: sub.after,
          intervalMs: sub.intervalMs,
          includeSnapshot: sub.includeSnapshot,
          maxEvents: Math.min(sub.maxEvents, maxEvents),
        })
        if (subStatus !== 0) status = subStatus
        continue
      }
    }
    const reply = await relay(frame, cfg, control, timeoutMs)
    if (!reply.ok) status = 2
    await write(reply)
  }
  return status
}

if (import.meta.main) {
  process.stdout.on('error', () => process.exit(1))
  const ac = new AbortController()
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => ac.abort())
  try {
    const { control, defaultProfile } = await import('./control.mjs')
    process.exitCode = await runPeer({
      argv: process.argv.slice(2),
      input: process.stdin,
      output: process.stdout,
      control,
      defaultProfile,
      signal: ac.signal,
    })
  } catch {
    process.stderr.write('BotGo peer bridge unavailable.\n')
    process.exitCode = 1
  }
}
