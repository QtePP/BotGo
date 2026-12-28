import { spawn, execFile } from 'node:child_process'
import { parseArgs, promisify } from 'node:util'
import { isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { control, defaultProfile, profileRoot } from './control.mjs'
import { buildTakeoverUrl, peerProtocolV2 } from './peer-contract.mjs'

const exec = promisify(execFile)

export function parseStartOptions(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      profile: { type: 'string' },
      'no-open': { type: 'boolean' },
      headless: { type: 'boolean' },
      'runtime-only': { type: 'boolean' },
      json: { type: 'boolean' },
      stop: { type: 'boolean' },
      host: { type: 'boolean' },
      status: { type: 'boolean' },
    },
  })
  const headless = values.headless === true || values['runtime-only'] === true
  return {
    profile: values.profile,
    noOpen: values['no-open'] === true || headless,
    headless,
    json: values.json === true || headless,
    stop: values.stop === true,
    host: values.host === true,
    status: values.status === true,
  }
}

function formatHeadlessStatus(state, headless) {
  return {
    ok: true,
    mode: headless ? 'headless' : 'standard',
    service: state.service,
    origin: state.origin,
    takeoverBaseUrl: buildTakeoverUrl(state.origin),
    protocol: peerProtocolV2,
    ...(state.dsh ? { dsh: state.dsh } : {}),
  }
}

export async function runStart(rawOptions, deps = {}) {
  const options = rawOptions ?? parseStartOptions()
  const controlFn = deps.control ?? control
  const defaultProfileFn = deps.defaultProfile ?? defaultProfile
  const profileRootFn = deps.profileRoot ?? profileRoot
  const spawnFn = deps.spawn ?? spawn
  const openUrlFn = deps.openUrl ?? (async origin => {
    const [bin, args] = process.platform === 'darwin' ? ['/usr/bin/open', [origin]]
      : process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', origin]]
        : ['xdg-open', [origin]]
    await exec(bin, args, { windowsHide: true, timeout: 7000 })
  })
  const log = deps.log ?? (line => console.log(line))
  const waitFn = deps.wait ?? wait
  const path = options.profile ?? defaultProfileFn()

  if (!isAbsolute(path)) throw Error('路径必须为绝对路径')
  if (!deps.skipUmask) process.umask(0o077)
  if (options.host) {
    const { serve } = await import('./server.mjs')
    const app = await serve({ profile: path })
    for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => void app.close())
    return { ok: true, mode: 'host' }
  }
  const request = op => controlFn(path, { op }).catch(() => null)
  if (options.stop || options.status) {
    const reply = await request(options.stop ? 'stop' : 'status')
    if (!reply) {
      if (options.json) {
        const out = { ok: false, running: false, mode: options.headless ? 'headless' : 'standard', service: 'botgo' }
        log(JSON.stringify(out))
        return out
      }
      log('BotGo 未启动')
      return { ok: false, running: false }
    }
    if (!reply.ok) throw Error('有任务尚未结束，已保留正在运行的主机')
    if (options.stop) {
      if (options.json) {
        const out = { ok: true, stopped: true, mode: options.headless ? 'headless' : 'standard', service: 'botgo' }
        log(JSON.stringify(out))
        return out
      }
      log('已请求停止本工作目录的 BotGo')
      return { ok: true, stopped: true }
    }
    const statusOut = options.headless ? formatHeadlessStatus(reply, true) : reply
    log(JSON.stringify(statusOut))
    return statusOut
  }
  const root = profileRootFn(path)
  let state = await request('status')
  if (!state) {
    const child = spawnFn(process.execPath, [fileURLToPath(import.meta.url), '--host', '--profile', root],
      {
        detached: true, stdio: 'ignore', windowsHide: true, cwd: root, env: Object.fromEntries(
          ['PATH', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'WINDIR', 'PLAYWRIGHT_BROWSERS_PATH']
            .filter(key => process.env[key]).map(key => [key, process.env[key]])),
      })
    child?.unref?.()
    for (let i = 0; i < 160 && !state; i++) {
      await waitFn(100)
      state = await request('status')
    }
  }
  if (!state?.ok || state.service !== 'botgo' || !/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(state.origin))
    throw Error('主机启动失败，请核对工作目录、依赖和 Node 版本')
  const payload = formatHeadlessStatus(state, options.headless)
  if (options.json) {
    log(JSON.stringify(payload))
  } else {
    log('BotGo ' + state.origin + '/')
  }
  if (!options.noOpen) {
    await openUrlFn(state.origin).catch(() => log('请在浏览器打开上面的本机地址。'))
  }
  return payload
}

if (import.meta.main) {
  runStart(parseStartOptions()).catch(e => {
    console.error('BotGo · ' + (e.code ? '本机启动或停止失败，请检查依赖和工作目录' : e.message))
    process.exitCode = 1
  })
}
