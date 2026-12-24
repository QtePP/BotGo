/** A read-only, bounded pipe to the parent that launched this review instance. */
import { createHash, randomUUID } from 'node:crypto'

const issue = /^PG-[1-9]\d{0,8}$/
const opaque = /^[\da-f]{32}$/
const codes = new Set(['NO_TAB', 'NOT_READY', 'AMBIGUOUS', 'SCOPE_MISMATCH', 'EDITING',
  'HUMAN_CONTROL', 'NAV_CHANGED', 'CLOSED', 'UNAVAILABLE', 'TIMEOUT'])
const denied = (code = 'UNAVAILABLE') => ({ ok: false, code })
const tag = value => createHash('sha256').update(value).digest('hex').slice(0, 12)
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 256 &&
  !/[\u0000-\u001f\u007f]/.test(value)

/** Only projected, correlated facts may reach the tool. Never return a raw host reply. */
function decode(frame, expected) {
  if (frame.type !== 'portal-result' || frame.issueId !== expected.issueId ||
    frame.session !== expected.session || frame.request !== expected.request) return denied()
  if (expected.expectedInstance && (frame.ok === true && frame.instanceId !== expected.expectedInstance ||
    frame.ok === false && frame.code === 'NO_TAB')) return denied('CLOSED')
  if (frame.ok === false) return denied(Object.keys(frame).length === 7 && codes.has(frame.code) ? frame.code : 'UNAVAILABLE')
  const { issueId, project, instanceId, marker, pipelineId, status, source } = frame
  if (frame.ok !== true || Object.keys(frame).length !== 12 || project !== 'demo-project' ||
    typeof instanceId !== 'string' || !opaque.test(instanceId) ||
    typeof marker !== 'string' || !opaque.test(marker) ||
    typeof pipelineId !== 'string' || !/^DEMO-[1-9]\d{0,8}$/.test(pipelineId) ||
    !['success', 'failed', 'running'].includes(status) || !['active', 'retained'].includes(source)) return denied()
  return { ok: true, issueId, project, instanceId, marker, pipelineId, status, source }
}

/** The parent alone can stop this process. Unmatched and late frames are discarded. */
export function portalBridge({ write, stop, timeout = 12000 }) {
  let line = '', discard = false, closed = false
  const pending = new Map()
  function shutdown() {
    if (closed) return
    closed = true
    for (const item of pending.values()) item.finish(denied('CLOSED'))
    stop()
  }
  function accept(text) {
    if (text === 'stop') return shutdown()
    let frame
    try { frame = JSON.parse(text) } catch (error) {
      if (error instanceof SyntaxError) return
      throw error
    }
    const item = pending.get(frame?.id)
    if (item) item.finish(decode(frame, item))
  }
  function receive(chunk) {
    if (closed) return
    let offset = 0
    for (;;) {
      const end = chunk.indexOf('\n', offset)
      const limit = end < 0 ? chunk.length : end
      if (limit - offset + line.length > 4096) discard = true
      if (!discard) line += chunk.slice(offset, limit)
      if (end < 0) break
      if (!discard) accept(line.replace(/\r$/, ''))
      if (closed) return
      line = ''
      discard = false
      offset = end + 1
    }
  }
  async function read({ issueId, sessionId, requestId, signal, expectedInstance }) {
    signal?.throwIfAborted()
    if (expectedInstance !== undefined && (typeof expectedInstance !== 'string' || !opaque.test(expectedInstance))) return denied()
    if (closed || pending.size >= 8 || !validId(sessionId) || !validId(requestId) ||
        typeof issueId !== 'string' || !issue.test(issueId)) return denied()
    const id = randomUUID().replaceAll('-', '')
    const session = tag(sessionId), request = tag(requestId)
    return new Promise((resolve, reject) => {
      function abort() { finish(null, signal.reason) }
      function finish(value, error) {
        if (!pending.delete(id)) return
        clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
        if (error !== undefined) reject(error)
        else resolve(value)
      }
      const timer = setTimeout(() => finish(denied('TIMEOUT')), timeout)
      pending.set(id, { issueId, session, request, expectedInstance, finish })
      signal?.addEventListener('abort', abort, { once: true })
      // Neither user text nor a raw DSH identifier crosses the pipe.
      try {
        write(JSON.stringify({ type: 'portal-read', id, issueId, session, request, expectedInstance }) + '\n',
          error => { if (error) finish(denied()) })
      } catch (error) {
        // A closing inherited handle must not cause a retry or an API fallback.
        finish(denied())
      }
    })
  }
  return { receive, shutdown, read }
}
