/** Build BotGo's private, relocatable arm64 review archive. No network or project startup. */
import { createHash } from 'node:crypto'
import {
  chmodSync, closeSync, createReadStream, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync, writeSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateRawSync } from 'node:zlib'
import { defaultArchive, nodeRelease, unpackNode } from './botgo-node.mjs'

const PROJECT = dirname(dirname(fileURLToPath(import.meta.url)))
export const bundleName = 'BotGo-macOS-arm64'
const dshRoot = 'dist/dsh-mac'
const pwRoot = 'node_modules/playwright-core'
const dshPin = 'e018ed8b99eca2bef24dcd5299146e4e9ab002c4'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const utf8Sort = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))
const line = (digest, path) => digest + '  ' + path + '\n'
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n')
const check = (ok, label) => { if (!ok) throw Error(label) }
const officialPlaywright = {
  version: '1.66.1',
  source: 'https://registry.npmjs.org/playwright-core/-/playwright-core-1.66.1.tgz',
  integrity: 'sha512-lP5efAl+gYWinAxY57w9Nmrx84KG5xTxwNkMp+wygEFVXHLLjSIoVqRqW0DgJlLcTdr4qOKjyiyMb3tLHxJBAg==',
  // Sorted SHA-256 manifest of just the in-process Chromium API and notices from this tarball.
  fileListSha256: '8b846eba197cc445fde127bcf78aa271b96d9c311b055a71a9ea23fa340066d2',
}
const playwrightFiles = [
  'LICENSE','NOTICE','ThirdPartyNotices.txt','package.json','index.js','index.mjs','browsers.json',
  'lib/bootstrap.js','lib/coreBundle.js','lib/serverRegistry.js','lib/serverRegistry.js.LICENSE',
  'lib/utilsBundle.js','lib/utilsBundle.js.LICENSE','lib/webp_codec.wasm','lib/webp_codec.LICENSE',
].sort(utf8Sort)

const names = (dir, files) => files.split(' ').map(n => dir + '/' + n)
export const legacyRuntime = [
  ...names('runtime', 'launch.mjs browse.overlay.yml review.patch.yml portal-bridge.mjs'),
  ...names('runtime/plugins/connectors', 'index.js package.json'),
  ...names('runtime/plugins/desk', 'index.js client.js reply.mjs package.json'),
  ...names('runtime/plugins/hilog', 'index.js client.js overlay.yml package.json'),
  ...names('runtime/rehearsal', 'index.mjs engine.mjs briefing.mjs counter.mjs handoff.mjs native.mjs pipeline.mjs portal.mjs report.mjs cordis.patch.yml'),
].sort(utf8Sort)

function safePath(path) {
  check(path.length && !/[\\:\x00-\x1f\x7f]/.test(path) && path.split('/').every(s => s && s !== '.' && s !== '..'),
    'Invalid archive path')
  return path
}
const invalidData = /(?:^|\/)(?:\.git|\.ssh|\.env[^/]*|\.npmrc|\.DS_Store|__pycache__|[^/]+\.(?:log|pem|pfx|p12|sqlite(?:[-.].*)?|db|db-wal|db-shm|har|trace))$/i
function read(root, rel) {
  const file = join(root, safePath(rel))
  check(lstatSync(file).isFile() && realpathSync(file) === file, 'Non-local file ' + rel)
  return readFileSync(file)
}
function walk(root, sub = '') {
  const files = []
  const descend = prefix => {
    const base = join(root, prefix)
    check(lstatSync(base).isDirectory() && realpathSync(base) === base, 'Unexpected directory ' + prefix)
    for (const entry of readdirSync(base, {withFileTypes:true})) {
      const p = safePath(prefix ? prefix + '/' + entry.name : entry.name)
      if (entry.isDirectory()) descend(p)
      else {
        check(entry.isFile(), 'Unexpected link or special file ' + p)
        files.push(p)
      }
    }
  }
  descend(sub)
  return files.sort(utf8Sort)
}
function exactFiles(actual, expected, key) {
  const have = new Set(actual), want = new Set(expected)
  const more = actual.find(p => !want.has(p)), missing = expected.find(p => !have.has(p))
  check(!more && !missing && have.size === actual.length && want.size === expected.length,
    key + ' unexpected or missing files: ' + (more || missing || 'duplicates'))
}

export function manifestRows(text) {
  const result = new Map()
  check(text.endsWith('\n'), 'Unterminated checksum file')
  for (const s of text.slice(0, -1).split('\n')) {
    const parts = /^([0-9a-f]{64})  (.+)$/.exec(s)
    check(parts, 'Malformed checksum record')
    const path = safePath(parts[2])
    check(!result.has(path), 'Repeated checksum record')
    result.set(path, parts[1])
  }
  return result
}
export function inspectDsh(base) {
  const runtime = JSON.parse(read(base, 'dsh-runtime.json'))
  const bytes = read(base, 'dsh-files.sha256')
  check(runtime.sourceCommit === dshPin && runtime.platform === 'darwin' && runtime.cpu === 'arm64' &&
    runtime.dsh === '0.4.0-alpha.1' && sha(bytes) === runtime.fileListSha256, 'DSH runtime or manifest mismatch')
  const map = manifestRows(bytes.toString())
  const extra = ['dsh-files.sha256', 'dsh-runtime.json']
  const required = ['LICENSE','THIRD_PARTY_NOTICES.md','dsh-licenses.json',
    'node_modules/@deepseek-ai/dsh/package.json','node_modules/@deepseek-ai/dsh/lib/bin.js']
  for (const path of required) check(map.has(path), 'Missing DSH file ' + path)
  for (const path of map.keys()) check(path.startsWith('node_modules/') || required.includes(path),
    'Unexpected DSH entry ' + path)
  exactFiles(walk(base), [...map.keys(), ...extra], 'DSH deployment')
  check(JSON.parse(read(base, required[3])).version === runtime.dsh, 'DSH package version mismatch')
  for (const p of extra) map.set(p, sha(read(base, p)))
  return { runtime, files: map }
}

export function inspectProduct(root) {
  const pkg = JSON.parse(read(root, 'package.json'))
  const lock = JSON.parse(read(root, 'package-lock.json'))
  check(pkg.productName === 'BotGo' && pkg.private && (pkg.license === 'MIT-NC-1.0' || pkg.license === 'UNLICENSED'), 'BotGo package expected')
  const pw = lock.packages[pwRoot]
  check(pw?.version === officialPlaywright.version && pw.resolved === officialPlaywright.source &&
    pw.integrity === officialPlaywright.integrity && pw.license === 'Apache-2.0' &&
    pkg.dependencies?.['playwright-core'] === pw.version && Object.keys(pkg.dependencies).length === 1, 'Unapproved runtime dependency')
  const digest = new Map(), add = (p, sum) => digest.set(p, sum || sha(read(root,p)))
  exactFiles(walk(root, 'runtime'), legacyRuntime, 'Legacy runtime')
  for (const p of ['package.json', 'ui/data.mjs', ...legacyRuntime]) add(p)
  const code = walk(root, 'botgo')
  for (const p of code) {
    check(/^botgo\/(?:[a-z][a-z0-9-]*\/)*[a-zA-Z0-9_-][\w.-]*\.(?:mjs|js|html|css|svg|json|yml)$/.test(p) &&
      !/(?:^|[.\/_-])(?:test|tests|fixtures?|credentials?|secrets?|storage-?state|cookies?|profiles?|logs?|trace|cache|history|\.env|sessions?)(?:[.\/_-]|$)/i.test(p),
      'Unexpected BotGo source ' + p)
    add(p)
  }
  for (const p of ['botgo/start.mjs','botgo/dsh/index.mjs','botgo/cua/index.mjs','botgo/web/index.html','botgo/browser/form.html'])
    check(digest.has(p), 'Missing BotGo source ' + p)

  let sums = ''
  for (const rel of playwrightFiles) {
    const p = pwRoot + '/' + rel
    add(p)
    sums += line(digest.get(p), rel)
  }
  check(sha(sums) === officialPlaywright.fileListSha256, 'Playwright runtime files differ from the pinned npm release')
  const dsh = inspectDsh(join(root,dshRoot))
  for (const [rel, sum] of dsh.files) add(dshRoot + '/' + rel, sum)
  return { digest, pkg, runtime: dsh.runtime }
}

// Only the trusted host packages may contain copyright examples with generic file paths.
// Never place a machine's home path, workspace, test inputs or local profile in a review archive.
export function checkPayload(path, bytes, privateRoots = []) {
  safePath(path)
  check(!invalidData.test(path), 'Unexpected local data ' + path)
  for (const root of privateRoots) if (root && root.length > 5 && bytes.includes(root + '/'))
    throw Error('Private path detected in ' + path)
  if (path.startsWith('app/dist/dsh-mac/') || path.startsWith('app/node_modules/')) return
  if (/\.(?:js|mjs|css|html|yml|json|txt|svg)$/.test(path)) {
    const text = bytes.toString('utf8')
    check(!/(?:\/Users\/[^/\s]+\/|\/var\/folders\/|[A-Z]:\\+Users\\+[^\\\s]+\\+)/i.test(text),
      'Developer path in ' + path)
    check(!/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|\b(?:sk-|ghp_)[\w-]{20,}|Bearer\s+[\w.=-]{24,}/.test(text),
      'Sensitive content in ' + path)
  }
}

function launcher(stop) {
  return [
    '#!/bin/sh',
    'set -eu',
    'unset NODE_OPTIONS NODE_PATH NODE_EXTRA_CA_CERTS NODE_REPL_HISTORY ELECTRON_RUN_AS_NODE',
    'umask 077',
    'cd -P "$(/usr/bin/dirname "$0")"',
    'if [ "$(/usr/bin/uname -s)" != Darwin ] || [ "$(/usr/bin/uname -m)" != arm64 ]; then',
    '  printf "%s\\n" "BotGo 需要原生 Apple Silicon macOS。" >&2',
    '  exit 1',
    'fi',
    'exec "$PWD/bin/node" "$PWD/app/botgo/start.mjs"' + (stop ? ' --stop' : ''),
    '',
  ].join('\n')
}

const guide = [
  'BotGo · Apple Silicon macOS 离线审核版',
  '',
  '本项目采用 MIT-NC-1.0（非商业用途许可），详见仓库根目录 LICENSE。',
  '解压后请完整保留本目录。运行前从独立可信来源核对压缩包的 SHA-256。',
  '若 macOS 或组织策略阻止打开，请联系管理员核准，勿绕过安全设置。',
  '',
  '双击 BotGo.command 启动。关闭浏览器标签后，本地运行中的任务仍由宿主负责。',
  '双击 Stop BotGo.command 请求停止本应用。先核对当前任务，不要终止其他服务。',
  '浏览器执行需要机器已有受支持的 Chrome 或 Edge。浏览器及用户资料不在包内。',
  '原生桌面操作需单独授权。此包不含企业配置、登录资料、远端身份或模型密钥。',
  '',
  'SHA256SUMS 列出每个交付文件的校验值，不含清单本身。VERSION.json 列出组件版本与许可位置。',
  'Node.js 原始授权与第三方声明位于 licenses/Node.js-LICENSE.txt。',
  'Playwright Core 采用 Apache-2.0，授权、NOTICE 和第三方声明随 app/node_modules/playwright-core 保留。',
  'DSH 授权和上游依赖声明位于 app/dist/dsh-mac/。各个第三方组件依其附带的条款使用。',
  '',
].join('\n')

function install(root, directory, metadata, binaries) {
  const entries = new Map(), destinations = new Set()
  const top = process.env.HOME
  const put = (name, data, executable = false, expected = null) => {
    const key = name.normalize('NFC').toLowerCase()
    check(!destinations.has(key), 'Duplicate output ' + name)
    destinations.add(key)
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(data)
    checkPayload(name, payload, [root, directory, top])
    const digest = sha(payload)
    if (expected) check(digest === expected, 'Source bytes changed or differ from manifest: ' + name)
    const destination = join(directory, name)
    mkdirSync(dirname(destination), { recursive: true, mode: 0o700 })
    const mode = executable ? 0o755 : 0o644
    writeFileSync(destination, payload, { flag: 'wx', mode })
    chmodSync(destination, mode)
    entries.set(name, { digest, mode })
  }
  put('BotGo.command', launcher(false), true)
  put('Stop BotGo.command', launcher(true), true)
  put('README.txt', guide)
  put('bin/node', binaries.node, true, nodeRelease.executable)
  put('licenses/Node.js-LICENSE.txt', binaries.license, false, nodeRelease.license)
  const { digest, pkg, runtime } = metadata
  for (const [p, sum] of digest) {
    const executable = p.startsWith(dshRoot + '/') && (lstatSync(join(root,p)).mode & 0o111) !== 0
    put('app/' + p, read(root,p), executable, sum)
  }
  put('VERSION.json', json({
    product: 'BotGo', productVersion: pkg.version, target: 'darwin-arm64', private: true,
    compatibilityName: pkg.name, license: pkg.license, audience: 'non-commercial-review',
    node: { ...nodeRelease, notices: 'licenses/Node.js-LICENSE.txt' },
    playwrightCore: { ...officialPlaywright, license: 'Apache-2.0',
      includes: 'In-process API only. No system browser or user profiles.',
      licenseRoot: 'app/' + pwRoot + '/', files: playwrightFiles },
    dsh: { version: runtime.dsh, sourceCommit: runtime.sourceCommit,
      fileListSha256: runtime.fileListSha256, documents: ['LICENSE','THIRD_PARTY_NOTICES.md','dsh-licenses.json','dsh-runtime.json']
        .map(p => 'app/' + dshRoot + '/' + p) },
    plugins: ['desk','connectors','hilog'].map(id => {
      const { name, version } = JSON.parse(read(directory, 'app/runtime/plugins/' + id + '/package.json'))
      return { name, version }
    }),
    rehearsal: { id: 'paymentgo-rehearsal', entry: 'app/runtime/rehearsal/index.mjs' },
    browser: 'existing isolated Chromium-compatible executable required',
    executableFiles: [...entries].filter(([,value]) => value.mode === 0o755).map(([name]) => name).sort(utf8Sort),
  }))
  const sums = [...entries.keys()].sort(utf8Sort).map(name => line(entries.get(name).digest, name)).join('')
  put('SHA256SUMS', sums)
  return entries
}

// Audited ZIP32 subset: UTF-8 file entries, no comments, no extras, fixed DOS date, POSIX modes.
// Buffering is per file; no platform-specific archive metadata, no AppleDouble files.
export function makeZip(directory, archive, entries) {
  const descriptor = openSync(archive, 'wx', 0o600)
  const hash = createHash('sha256')
  let position = 0
  const central = []
  const emit = b => {
    check(position + b.length < 0xffffffff, 'ZIP32 capacity exceeded')
    let n = 0
    while (n < b.length) {
      const count = writeSync(descriptor, b, n, b.length - n)
      check(count > 0, 'Could not complete archive write')
      n += count
    }
    position += n
    hash.update(b)
  }
  try {
    check(entries.size < 0xffff, 'Too many ZIP entries')
    for (const name of [...entries.keys()].sort(utf8Sort)) {
      const { mode, digest } = entries.get(name)
      const path = Buffer.from(bundleName + '/' + safePath(name))
      const raw = read(directory, name)
      check(sha(raw) === digest && path.length <= 65535, 'Unexpected ZIP input ' + name)
      const bytes = deflateRawSync(raw, { level: 6 })
      const local = Buffer.alloc(30)
      local.writeUInt32LE(0x04034b50)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(0x800, 6)
      local.writeUInt16LE(8, 8)
      local.writeUInt16LE(33, 12) // 1980-01-01
      local.writeUInt32LE(crc32(raw), 14)
      local.writeUInt32LE(bytes.length, 18)
      local.writeUInt32LE(raw.length, 22)
      local.writeUInt16LE(path.length, 26)
      const record = Buffer.alloc(46)
      record.writeUInt32LE(0x02014b50)
      record.writeUInt16LE(0x0314, 4)
      local.copy(record, 6, 4, 30)
      record.writeUInt32LE(((0o100000 | mode) << 16) >>> 0, 38)
      record.writeUInt32LE(position, 42)
      central.push(record, path)
      emit(local); emit(path); emit(bytes)
    }
    const offset = position
    for (const item of central) emit(item)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50)
    end.writeUInt16LE(entries.size, 8)
    end.writeUInt16LE(entries.size, 10)
    end.writeUInt32LE(position - offset, 12)
    end.writeUInt32LE(offset, 16)
    emit(end)
    return { entries: entries.size, bytes: position, sha256: hash.digest('hex') }
  } finally {
    closeSync(descriptor)
  }
}

export function auditFolder(directory) {
  const sums = manifestRows(read(directory,'SHA256SUMS').toString())
  exactFiles(walk(directory), [...sums.keys(), 'SHA256SUMS'], 'Review directory')
  const details = JSON.parse(read(directory,'VERSION.json'))
  const required = ['BotGo.command','Stop BotGo.command','bin/node','app/botgo/start.mjs','VERSION.json','README.txt',
    'licenses/Node.js-LICENSE.txt','app/dist/dsh-mac/dsh-files.sha256','app/node_modules/playwright-core/LICENSE']
  for (const name of required) check(sums.has(name), 'Incomplete review directory')
  check(details.product === 'BotGo' && details.private === true &&
    sums.get('bin/node') === nodeRelease.executable && sums.get('licenses/Node.js-LICENSE.txt') === nodeRelease.license,
    'Unexpected product runtime')
  for (const [name, expected] of sums) {
    check(sha(read(directory, name)) === expected, 'Checksum mismatch: ' + name)
  }
  for (const name of details.executableFiles) {
    check(sums.has(name) && (lstatSync(join(directory, name)).mode & 0o111), 'Not executable: ' + name)
  }
  return sums.size + 1
}

async function hashFile(file) {
  check(lstatSync(file).isFile(), 'Invalid archive')
  const hash = createHash('sha256')
  for await (const block of createReadStream(file)) hash.update(block)
  return hash.digest('hex')
}
export async function verifyPackage(output) {
  const root = realpathSync(output)
  const archive = bundleName + '.zip'
  const digest = await hashFile(join(root,archive))
  check(line(digest, archive) === read(root,archive + '.sha256').toString(), 'ZIP file checksum mismatch')
  const entries = auditFolder(join(root,bundleName))
  return { archive, entries, bytes: lstatSync(join(root, archive)).size, sha256: digest }
}

export async function buildPackage({ root = PROJECT, output = join(PROJECT,'dist'),
  archive = process.env.BOTGO_NODE_ARCHIVE || defaultArchive(root) } = {}) {
  const source = realpathSync(root)
  const metadata = inspectProduct(source)
  mkdirSync(output, { recursive: true, mode: 0o700 })
  check(lstatSync(output).isDirectory(), 'Choose an independent package output directory')
  const path = realpathSync(output)
  check(path !== source && !['node_modules','runtime','botgo','ui','dist/dsh-mac']
    .some(p => (path + '/').startsWith(join(source,p) + '/')), 'Do not package inside application sources')
  const work = mkdtempSync(join(path, '.botgo-archive-'))
  try {
    const product = join(work, bundleName)
    mkdirSync(product, { mode: 0o700 })
    const entries = install(source, product, metadata, unpackNode(resolve(archive),work))
    const name = bundleName + '.zip'
    const result = makeZip(realpathSync(product), join(work,name), entries)
    writeFileSync(join(work,name + '.sha256'), line(result.sha256,name), { flag:'wx', mode:0o600 })
    const targets = [bundleName,name,name + '.sha256']
    if (targets.some(file => existsSync(join(path,file)))) {
      const previous = await verifyPackage(path)
      check(previous.sha256 === result.sha256, 'A different release already exists. Use --out-dir with a fresh directory.')
      return { ...previous, identicalRebuild:true }
    }
    for (const file of targets) renameSync(join(work,file),join(path,file))
    return { archive:name, ...result, identicalRebuild:false }
  } finally {
    rmSync(work, { recursive:true, force:true })
  }
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2)
    const verify = args[0] === '--verify'
    if (verify) args.shift()
    if (args.length && !(args.length === 2 && args[0] === '--out-dir' && args[1]))
      throw Error('Usage: node scripts/botgo-package.mjs [--verify] [--out-dir NEW_DIRECTORY]')
    const output = args.length ? resolve(args[1]) : join(PROJECT,'dist')
    const result = verify ? await verifyPackage(output) : await buildPackage({output})
    console.log(JSON.stringify(result))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
