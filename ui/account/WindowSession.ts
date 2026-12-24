// 在可信主窗口加载时初始化一次，仅接入该窗口的 WebView2 受信通道。
const commands = {
  read: 'paymentgo.auth.read',
  login: 'paymentgo.auth.login',
  refresh: 'paymentgo.auth.refresh',
  cancel: 'paymentgo.auth.cancel',
  logout: 'paymentgo.auth.logout',
} as const

type Command = (typeof commands)[keyof typeof commands]
type Receive = (event: { readonly data: unknown }) => void
export interface AuthPort {
  postMessage(value: Command): void
  addEventListener(type: 'message', receive: Receive): void
  removeEventListener(type: 'message', receive: Receive): void
}

type Identity =
  | { phase: 'signedIn'; accountId: string; displayName: string }
  | { phase: 'signedOut' | 'waiting' | 'exchanging' | 'failed'; accountId: null; displayName: null }

export type AuthSnapshot = Readonly<Identity & {
  type: 'paymentgo.auth.snapshot'
  revision: number
  reason: string | null
}>

const fields = ['type', 'revision', 'phase', 'accountId', 'displayName', 'reason'] as const
const reasons = new Set([
  'start_failed', 'login_expired', 'login_unconfirmed', 'session_expired', 'session_revoked',
  'account_changed', 'refresh_unconfirmed', 'revoke_unconfirmed',
])

// PostWebMessageAsJson 到达这里时已是普通对象。拒绝字符串、额外字段和访问器。
export function parseSnapshot(input: unknown): AuthSnapshot | null {
  if (typeof input !== 'object' || !input || Array.isArray(input)) return null
  const proto = Object.getPrototypeOf(input)
  if (proto !== null && proto !== Object.prototype) return null
  if (Reflect.ownKeys(input).length !== fields.length) return null
  for (const name of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(input, name)
    if (!descriptor || !('value' in descriptor)) return null
  }
  const { type, revision, phase, accountId, displayName, reason: code } = input as Record<string, unknown>
  if (type !== 'paymentgo.auth.snapshot' ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
      (code !== null && typeof code !== 'string')) return null
  // 未知诊断可能带有服务端响应，不保留到页面状态。
  const reason = code === null || reasons.has(code) ? code : 'unknown'
  if (phase === 'signedIn') {
    if (typeof accountId !== 'string' || !accountId.trim() || accountId.length > 256 ||
        typeof displayName !== 'string' || !displayName.trim() || displayName.length > 256) return null
    return Object.freeze({ type, revision, phase, accountId, displayName, reason })
  }
  if (phase !== 'signedOut' && phase !== 'waiting' && phase !== 'exchanging' && phase !== 'failed') return null
  if (accountId !== null || displayName !== null) return null
  return Object.freeze({ type, revision, phase, accountId, displayName, reason })
}

export interface RequestContext {
  readonly accountId: string
  readonly revision: number
  readonly signal: AbortSignal
}

export interface WindowSession {
  getSnapshot(): AuthSnapshot | null
  subscribe(notify: () => void): () => void
  pending(): 'login' | 'refresh' | null
  login(): boolean
  refresh(): boolean
  cancel(): boolean
  logout(): boolean
  run<T>(
    load: (ctx: RequestContext) => Promise<T>,
    commit: (data: T) => void,
    onError?: (error: unknown) => void,
  ): Promise<'applied' | 'ignored' | 'failed'>
  dispose(): void
}

const windows = new WeakMap<AuthPort, WindowSession>()

export function windowSession(port: AuthPort): WindowSession {
  const active = windows.get(port)
  if (active) return active

  let snapshot: AuthSnapshot | null = null
  let lastRevision = -1
  let pending: 'login' | 'refresh' | null = null
  let waitingForSignOut = false
  let disposed = false
  let generation = new AbortController()
  const subscribers = new Map<() => void, number>()

  function publish(next: AuthSnapshot | null) {
    const previous = generation
    generation = new AbortController()
    snapshot = next
    previous.abort()
    for (const notify of [...subscribers.keys()]) {
      if (subscribers.has(notify)) notify()
    }
  }

  const receive: Receive = event => {
    if (disposed) return
    const next = parseSnapshot(event.data)
    if (!next || next.revision <= lastRevision) return
    lastRevision = next.revision
    // 退出或取消已在本地生效。即便旧登录结果先于宿主确认到达，也不能短暂恢复账号。
    if (waitingForSignOut && next.phase !== 'signedOut') return
    waitingForSignOut = false
    pending = null
    publish(next)
  }

  function request(action: 'login' | 'refresh'): boolean {
    if (disposed || pending || waitingForSignOut) return false
    if (action === 'refresh' ? snapshot?.phase !== 'signedIn' :
        snapshot?.phase !== 'signedOut' && snapshot?.phase !== 'failed') return false
    pending = action
    try {
      port.postMessage(commands[action])
    } catch (error) {
      pending = null
      throw error
    }
    return true
  }

  function end(command: typeof commands.cancel | typeof commands.logout): boolean {
    if (disposed || waitingForSignOut) return false
    if (command === commands.cancel) {
      if (snapshot?.phase !== 'waiting' && snapshot?.phase !== 'exchanging') return false
    } else if (snapshot?.phase !== 'signedIn') return false
    waitingForSignOut = true
    pending = null
    try {
      publish(null)
    } finally {
      port.postMessage(command)
    }
    return true
  }

  const session: WindowSession = {
    getSnapshot: () => snapshot,
    subscribe(notify) {
      if (disposed) throw new Error('session_disposed')
      subscribers.set(notify, (subscribers.get(notify) ?? 0) + 1)
      let subscribed = true
      return () => {
        if (!subscribed) return
        subscribed = false
        const remaining = (subscribers.get(notify) ?? 0) - 1
        if (remaining > 0) subscribers.set(notify, remaining)
        else subscribers.delete(notify)
      }
    },
    pending: () => pending,
    login: () => request('login'),
    refresh: () => request('refresh'),
    cancel: () => end(commands.cancel),
    logout: () => end(commands.logout),
    async run(load, commit, onError) {
      const current = snapshot
      if (disposed || current?.phase !== 'signedIn') return 'ignored'
      const { signal } = generation
      const isCurrent = () => !disposed && !signal.aborted && snapshot === current
      let data
      try {
        data = await load({ accountId: current.accountId, revision: current.revision, signal })
      } catch (error) {
        if (!isCurrent()) return 'ignored'
        if (!onError) throw error
        onError(error)
        return 'failed'
      }
      // 某些桥接请求不支持 AbortSignal，提交前仍要重新核对快照。
      if (!isCurrent()) return 'ignored'
      commit(data)
      return 'applied'
    },
    dispose() {
      if (disposed) return
      disposed = true
      pending = null
      windows.delete(port)
      port.removeEventListener('message', receive)
      publish(null)
      subscribers.clear()
    },
  }

  windows.set(port, session)
  try {
    port.addEventListener('message', receive)
    port.postMessage(commands.read)
  } catch (error) {
    session.dispose()
    throw error
  }
  return session
}
