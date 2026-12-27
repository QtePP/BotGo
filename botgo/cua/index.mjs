/**
 * Host-only fixture adapter for the public @deepseek-ai/dsh-cua CuaApp API.
 * The caller retains the approved app, verifies ownership and supplies a
 * native confirmation callback. Only status and emergencyStop belong on HTTP.
 */
import { DatabaseSync } from 'node:sqlite'
import { closeSync, lstatSync, openSync, realpathSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

export const CUA_TARGET = 'BotGo · 接管验收（合成）'
const markerPattern = /^[0-9a-f]{32}$/
const nonempty = value => typeof value === 'string' && value.length > 0 && value.length <= 256
const message = {
  MISSING: '未接入经本人确认的原生测试窗口',
  CONSENT: '需要在本机确认本次测试窗口',
  BUSY: '桌面处于独占状态或无法取得独占锁',
  DENIED: '未确认本次窗口操作',
  CHANGED: '测试窗口、输入框或控制权已变化',
  FAILED: '原生操作未能确认，请在本机核对，勿重复执行',
  DISCONNECTED: '桌面连接已断开或授权已撤销',
  EXPIRED: '单次授权已超时',
  STOP: '已急停，不再发送操作',
  USED: '已核对合成输入，本次授权已结束',
  READY: '原生窗口已确认，允许一次合成输入',
  ACTIVE: '正在核对合成窗口',
}

// All cooperating BotGo hosts use the same dedicated per-user directory.
// No queue or automatic retry. Closing the connection releases the OS lock.
let acquired = false
function lockDesktop(root) {
  if (acquired || !isAbsolute(root) || realpathSync(root) !== root) throw Error()
  function trusted(st) {
    return process.platform === 'win32' || (st.uid === process.getuid() && !(st.mode & 0o077))
  }
  const dir = lstatSync(root)
  if (!trusted(dir) || !dir.isDirectory()) throw Error()
  const path = join(root, 'botgo-cua-lease.sqlite')
  try { closeSync(openSync(path, 'wx', 0o600)) }
  catch (error) { if (error.code !== 'EEXIST') throw error }
  const st = lstatSync(path)
  if (!trusted(st) || !st.isFile() || st.nlink !== 1 || realpathSync(path) !== path) throw Error()
  const db = new DatabaseSync(path, { allowExtension: false })
  try { db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=0; BEGIN EXCLUSIVE;') }
  catch { db.close(); throw Error() }
  acquired = true
  return () => {
    db.close()
    acquired = false
  }
}

// The fixture has a single writable text field, named with a new host marker.
// Reject incomplete or unfamiliar trees. Never fall back to keyboard/clipboard.
function fixtureElement(tree, marker, after) {
  if (typeof tree !== 'string' || tree.length > 65536 ||
      /truncated|could not be read|incomplete|password|securetextfield/i.test(tree)) return
  const rows = tree.split(/\r?\n/).filter(l => l.includes('"BotGoProbe-' + marker + '"'))
  if (rows.length !== 1) return
  const match = /^\s*- \[([\d/-]+)\] (AXTextField|Edit) (?:focused )?valueWritable=true (?:selectionWritable=(?:true|false|unknown) )?"BotGoProbe-([a-f0-9]{32})"(?: = | value=)"([^"]*)"(?: |$)/.exec(rows[0])
  if (match && match[3] === marker && match[4] === (after ? 'BotGo-' + marker : '')) return match[1]
}

export function createCuaGate({
  app, windowId, marker, taskId, runId, leaseRoot, confirm, isCurrent, signal, timeoutMs = 60_000,
} = {}) {
  const handle = app?.appHandle
  const valid = [handle, windowId, taskId, runId, leaseRoot].every(nonempty) &&
    typeof marker === 'string' && markerPattern.test(marker) &&
    [app?.getWindows, app?.getWindow, confirm, isCurrent].every(fn => typeof fn === 'function') &&
    signal instanceof AbortSignal && Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 120_000
  const scope = Object.freeze({ appHandle: handle, windowId, marker, taskId, runId, title: CUA_TARGET })
  const controller = new AbortController()
  let state = valid ? 'CONSENT' : 'MISSING'
  let timer, unlock, expires = 0, busy = false
  const status = () => Object.freeze({
    status: ['READY', 'ACTIVE'].includes(state) ? state : ['STOP', 'USED'].includes(state) ? 'STOPPED' : 'BLOCKED',
    reason: message[state], target: CUA_TARGET, enabled: state === 'READY' || state === 'ACTIVE', busy,
  })
  function release() {
    if (unlock) { unlock(); unlock = undefined }
  }
  function end(reason) {
    if (!controller.signal.aborted) {
      state = reason
      clearTimeout(timer)
      if (valid) signal.removeEventListener('abort', disconnected)
      controller.abort()
      // An already-dispatched native event may still land. Keep serialized
      // access until the provider settles, including after an emergency stop.
      if (!busy) release()
    }
    return status()
  }
  const disconnected = () => end('DISCONNECTED')
  if (valid) {
    signal.addEventListener('abort', disconnected, { once: true })
    if (signal.aborted) disconnected()
  }
  function check(condition = true, reason = 'CHANGED') {
    if (expires && Date.now() >= expires) end('EXPIRED')
    if (!condition) end(reason)
    if (controller.signal.aborted) throw Error()
  }
  function guard() {
    check()
    check(app.appHandle === handle && isCurrent(scope) === true)
  }
  async function windowCheck() {
    guard()
    const windows = await app.getWindows()
    guard()
    const matches = windows.filter(w => w.windowId === windowId)
    check(matches.length === 1 && matches[0].title === CUA_TARGET &&
      matches[0].isOnScreen === true && matches[0].onCurrentSpace !== false)
  }
  async function once(required, op) {
    if (busy || state !== required || controller.signal.aborted) throw Error('CUA_UNAVAILABLE')
    busy = true
    try { return await op() }
    catch {
      end('FAILED')
      throw Error('CUA_' + state)
    } finally {
      busy = false
      if (controller.signal.aborted) release()
    }
  }
  async function authorize(...args) {
    if (args.length) throw Error('CUA_HOST_ONLY')
    await once('CONSENT', async () => {
      guard()
      try { unlock = lockDesktop(leaseRoot) } catch { check(false, 'BUSY') }
      expires = Date.now() + timeoutMs
      timer = setTimeout(() => end('EXPIRED'), timeoutMs)
      timer.unref()
      // The host returns the very same object after a one-shot local prompt.
      // A JSON copy, task body or boolean cannot establish this capability.
      check(await confirm(scope, controller.signal) === scope, 'DENIED')
      await windowCheck()
      state = 'READY'
    })
    return status()
  }
  async function probe(...args) {
    if (args.length) throw Error('CUA_HOST_ONLY')
    return once('READY', async () => {
      state = 'ACTIVE'
      await windowCheck()
      const window = await app.getWindow(windowId)
      guard()
      check(window.windowId === windowId)
      async function observe(after) {
        guard()
        const tree = await window.getAccessibilityTree({ maxElements: 96, maxDepth: 10, includeMenus: false, showDiff: false })
        guard()
        const id = fixtureElement(tree, marker, after)
        check(Boolean(id))
        await windowCheck()
        return id
      }
      const id = await observe(false)
      guard()
      const result = await window.setValue(id, 'BotGo-' + marker)
      guard()
      check(result?.dispatched === true, 'FAILED')
      await observe(true)
      guard()
      end('USED')
      return { verified: true, writes: 1 }
    })
  }
  return Object.freeze({ status, authorize, probe, emergencyStop: () => end('STOP'), revoke: disconnected })
}
