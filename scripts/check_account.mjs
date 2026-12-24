/** Offline Windows checks for an installed native account UAT. Never run from a payload directory. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const compiler = '941a9cf3ea618d88d01a3dd6b1a45a06bcf07716a9f81ce4031caa3edd24a845'
const pins = {
  x64: {
    runtime: '8f96d57f4022edee2085f024bc61647fe128073cd06f9fa23ec8421398437cf6',
    inventory: 'a4388630231710e964027646f90030ba1077429b4d00629baf8f14a21818c6da',
    metadata: '4fc8f101d555d1bfe6af8b12dc193896e84b93852cf9dbd2f72c2f75d06cce16',
    node: '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e',
    loader: 'aab9cedc175f7c4173a864e4d8b5708ccde7a2bd5fd07ea7365e85944e6aaff3'
  },
  arm64: {
    runtime: '59c9b6501b2335f6b0ac8b984226198b38dcb13248bb05366851a9334e3a10d3',
    inventory: '8b549403492aae5bf8148427bd736069c355d8e648185735772c0a308973cba1',
    metadata: '80ef8f08366e6ee8b25acc0f59d871d06b1db0fee02f62cca28a84a6d2a7e1bb',
    node: 'd195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096',
    loader: 'd5f5467191f52532241655de80558723eb6301c4bc6277cb3b4c5589eda9e8f6'
  }
}
const sources = [
  'PaymentGo', 'WinHostJob', 'WinHostWindow', 'WinHostPage', 'WinHostPair', 'WinPortalPane', 'WinPortalOwner',
  ...['DesktopAuth', 'HttpsDesktopApi', 'AuthWebView', 'UatInstance', 'UatProgram', 'UatWindow', 'SignInView']
    .map(name => 'account/' + name)
].map(name => 'shell/' + name + '.cs')
const manifest = 'shell/account/PaymentGo.UAT.manifest'
const repo = resolve(import.meta.dirname, '..')
const sha = data => createHash('sha256').update(data).digest('hex')
const digest = /^[a-f0-9]{64}$/
let stage = 'inputs'
class CheckError extends Error {}
function requireCheck(value, message) { if (!value) throw new CheckError(message) }
function step(label) { stage = label; console.error('[account] ' + label) }
function read(file, expected) {
  const stat = lstatSync(file)
  requireCheck(stat.isFile() && stat.nlink === 1, 'Expected a regular file')
  const data = readFileSync(file)
  if (expected !== undefined) requireCheck(sha(data) === expected, 'SHA-256 mismatch')
  return data
}
function save(path, data) { writeFileSync(path, data, { flag: 'wx' }) }
function sums(data, prefix = '') {
  const result = {}
  for (const line of data.toString('utf8').trimEnd().split(/\r?\n/)) {
    const name = prefix + line.slice(66)
    requireCheck(/^[a-f0-9]{64}  .+$/.test(line) && !Object.hasOwn(result, name), 'Invalid checksum list')
    result[name] = line.slice(0, 64)
  }
  return result
}
function* files(folder, prefix = '') {
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    const name = prefix + item.name
    if (item.isDirectory()) yield* files(join(folder, item.name), name + '/')
    else {
      requireCheck(item.isFile(), 'Unexpected link or special file')
      yield name
    }
  }
}

// Paths enter through environment variables, never through PowerShell source.
const registration = String.raw`
$ErrorActionPreference = 'Stop'
foreach ($p in $env:PG_APP,$env:PG_SOURCE,$env:PG_PACKAGE,$env:PG_QA) {
  if ([IO.DriveInfo]::new([IO.Path]::GetPathRoot($p)).DriveType -ne 'Fixed') { throw 'Fixed disk required' }
}
$policy = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey('SOFTWARE\PaymentGo\UAT')
if ($policy -and $policy.GetValueNames() -contains 'Authority') { throw 'Configured machine' }
$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Uninstall\PaymentGo-UAT')
if (!$key -or $key.GetValue('PaymentGoOwner') -ne 'PaymentGo.UAT.Setup.v1' -or
    $key.GetValue('InstallLocation') -ne $env:PG_APP -or $key.GetValue('Flavor') -ne 'account-uat' -or
    $key.GetValue('Architecture') -ne $env:PG_ARCH -or $key.GetValue('DisplayVersion') -ne '0.3.0') { throw 'Wrong installation' }
$key.GetValue('ManifestSHA256')
$key.GetValue('UninstallSHA256')
`
const extract = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
$stream = [IO.File]::OpenRead($env:PG_PACKAGE)
$hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($stream)).Replace('-','')
if ($hash -ne $env:PG_HASH) { throw 'Unverified toolset' }
$stream.Position = 0
$zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read)
foreach ($name in @('csc.exe','csc.exe.config','csc.rsp','Microsoft.CodeAnalysis.dll','Microsoft.CodeAnalysis.CSharp.dll',
  'System.Buffers.dll','System.Collections.Immutable.dll','System.Memory.dll','System.Reflection.Metadata.dll',
  'System.Runtime.CompilerServices.Unsafe.dll','System.Text.Encoding.CodePages.dll','System.Threading.Tasks.Extensions.dll',
  'System.Numerics.Vectors.dll')) {
  $source = $zip.GetEntry('tasks/net472/' + $name).Open()
  $dest = [IO.File]::Open([IO.Path]::Combine($env:PG_QA,'compiler',$name),[IO.FileMode]::CreateNew)
  try { $source.CopyTo($dest) } finally { $dest.Dispose(); $source.Dispose() }
}
$zip.Dispose()
`

function main() {
  const [packagePath, output, expected, mode] = process.argv.slice(2)
  const arch = process.arch, pin = pins[arch], edge = mode === '--edge'
  requireCheck(process.platform === 'win32' && pin && process.versions.node.startsWith('24.'), 'Use bundled Windows Node 24')
  requireCheck(packagePath && output && /^[0-9a-fA-F]{64}$/.test(expected) &&
    process.argv.length === (edge ? 6 : 5), 'Usage: check_account.mjs compiler.nupkg newQARoot expectedInstalledExeSha [--edge]')
  const app = resolve(process.env.LOCALAPPDATA, 'PaymentGo-UAT'), windows = process.env.SystemRoot
  const pkg = resolve(packagePath), qa = resolve(output), bin = join(qa, 'bin'), run = join(qa, 'run')
  const exe = expected.toLowerCase()
  requireCheck([app, repo, pkg, qa, windows].every(p => /^[A-Za-z]:\\/.test(p)) && !qa.includes(';') &&
    !qa.toLowerCase().startsWith(app.toLowerCase()) && !process.env.NODE_OPTIONS && !process.env.NODE_PATH,
    'Use a separate local QA directory and a clean Node environment')
  // In particular do not pass Node hooks, CLR profilers, library paths or browser switches to child processes.
  const system = join(windows, 'System32')
  const clean = { SystemRoot: windows, WINDIR: windows, SystemDrive: windows.slice(0, 2),
    ComSpec: join(system, 'cmd.exe'), PATH: system + ';' + windows, PATHEXT: '.COM;.EXE;.BAT;.CMD' }
  const ps = script => execFileSync(join(system, 'WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', script], {
      cwd: windows, timeout: 60000, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...clean, PG_APP: app, PG_SOURCE: repo, PG_PACKAGE: pkg, PG_QA: qa, PG_ARCH: arch, PG_HASH: compiler }
    })
  step('native installation and unconfigured test account')
  const registrationHashes = ps(registration).trim().split(/\r?\n/)
  requireCheck(registrationHashes.length === 2 && registrationHashes.every(s => digest.test(s)), 'Missing installer hashes')
  for (const path of [repo, app, join(app, 'runtime'), dirname(qa), pkg]) {
    requireCheck(realpathSync.native(path).toLowerCase() === path.toLowerCase(), 'Use direct local paths')
  }
  read(join(app, 'PaymentGo.exe'), exe)
  read(join(app, 'Uninstall.exe'), registrationHashes[1])
  read(process.execPath, pin.node)
  read(pkg, compiler)
  step('manifest, metadata and 14 production C# sources')
  const image = JSON.parse(read(join(app, 'manifest.json'), registrationHashes[0]))
  const metaBytes = read(join(app, 'metadata.json'))
  const meta = JSON.parse(metaBytes)
  requireCheck(image.format === 1 && image.product === 'PaymentGo' && image.version === '0.3.0' &&
    image.flavor === 'account-uat' && image.arch === arch && image.sources.runtimeSha256 === pin.runtime &&
    meta.flavor === image.flavor && meta.version === image.version && meta.arch === arch && meta.platform === arch &&
    meta.entryPoint === 'PaymentGo.Program' && meta.signed === false && meta.compilerVersion === '4.14.0' &&
    meta.compiler === 'Microsoft.Net.Compilers.Toolset' && /^4\.1400\.\d+\.\d+$/.test(meta.compilerFileVersion) &&
    meta.compilerPackageSha256 === compiler && meta.webView2SdkVersion === '1.0.4402.50' &&
    meta.webView2PackageSha256 === 'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b',
    'Wrong build metadata')
  const inputs = [...sources, manifest, 'shell/PaymentGo.ico', 'scripts/BuildDesktop.cs']
  const src = Object.fromEntries(inputs.map(name => [name, read(join(repo, name))]))
  requireCheck(isDeepStrictEqual(meta.sourceSha256, Object.fromEntries(inputs.map(n => [n, sha(src[n])]))),
    'Checkout differs from installed sources')
  const desktop = {
    'PaymentGo.exe': exe, 'metadata.json': sha(metaBytes), 'WebView2Loader.dll': pin.loader,
    'Microsoft.Web.WebView2.Core.dll': 'e0d7ce1a7cd11f5ba3ca15986eef8fee405b40b72aa69d0fa98030baa910b9e7',
    'Microsoft.Web.WebView2.WinForms.dll': '8427511721a4cb7ada8d0e4466a46ef34106a20f9dfdf51f3ff0b12d969ec494',
    'LICENSE.txt': '0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55',
    'NOTICE.txt': '106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90'
  }
  const list = read(join(app, 'SHA256SUMS.txt'))
  requireCheck(isDeepStrictEqual(sums(list), desktop), 'Desktop checksums disagree')
  const inventory = read(join(app, 'runtime/dsh-files.sha256'), pin.inventory)
  const hashes = { ...desktop, 'SHA256SUMS.txt': sha(list), ...sums(inventory, 'runtime/'),
    'runtime/dsh-files.sha256': pin.inventory, 'runtime/dsh-runtime.json': pin.metadata, 'runtime/node.exe': pin.node,
    'runtime/NODE-LICENSE.txt': '64baf6633cdbe45fcb8c0cabcb9c278b325b1ff1f828b51481d4e4e2b4c8c7c6' }
  const overlay = [...files(join(repo, 'runtime'), 'runtime/')]
  requireCheck(overlay.length === 24, 'Expected 24 runtime overlay files')
  for (const name of overlay) hashes[name] = sha(read(join(repo, name)))
  requireCheck(isDeepStrictEqual(hashes, image.files), 'Manifest differs from verified inputs')
  step('verify and stage installed runtime and WebView2')
  mkdirSync(qa)
  mkdirSync(bin)
  const temp = join(qa, 'temp')
  mkdirSync(temp)
  Object.assign(clean, { TEMP: temp, TMP: temp, APPDATA: temp, LOCALAPPDATA: temp,
    HOME: temp, USERPROFILE: temp, DSH_TELEMETRY_DISABLED: '1' })
  const remaining = new Set(Object.keys(hashes))
  const directories = new Set([bin])
  for (const name of files(app)) {
    if (name === 'manifest.json' || name === 'Uninstall.exe') continue
    requireCheck(remaining.delete(name), 'Unexpected installed file')
    const bytes = read(join(app, name), hashes[name])
    if (!name.startsWith('runtime/') && !name.endsWith('.dll')) continue
    const target = join(bin, name), dir = dirname(target)
    if (!directories.has(dir)) { mkdirSync(dir, { recursive: true }); directories.add(dir) }
    save(target, bytes)
  }
  requireCheck(remaining.size === 0, 'Missing installed files')
  step('extract pinned Roslyn')
  mkdirSync(join(qa, 'compiler'))
  ps(extract)
  mkdirSync(join(bin, 'shell/account'), { recursive: true })
  for (const name of [...sources, manifest]) save(join(bin, name), src[name])
  const tests = ['AuthCheck', 'InstanceCheck', 'DesktopFlow', 'FixtureApi', ...(edge ? ['EdgeLogin'] : [])]
  for (const name of tests) save(join(bin, name + '.cs'), read(join(repo, 'tests/account', name + '.cs')))
  const launch = (file, args = [], env = clean) => execFileSync(file, args, { cwd: bin, stdio: 'inherit', env })
  const compile = (name, args) => {
    step('compile ' + name)
    launch(join(qa, 'compiler/csc.exe'), ['/nologo', '/noconfig', '/langversion:7.3', '/codepage:65001',
      '/deterministic+', '/optimize+', '/target:exe', '/platform:' + arch, '/out:' + name + '.exe',
      '/reference:System.dll,System.Core.dll,System.Web.Extensions.dll,System.Net.Http.dll', ...args])
    return join(bin, name + '.exe')
  }
  launch(compile('AuthCheck', ['AuthCheck.cs', 'shell/account/DesktopAuth.cs', 'shell/account/HttpsDesktopApi.cs']))
  launch(compile('InstanceCheck', ['InstanceCheck.cs', 'shell/account/UatInstance.cs']))
  const extra = edge ? ['/define:PAYMENTGO_EDGE_TEST', 'EdgeLogin.cs',
    ...['UIAutomationClient', 'UIAutomationTypes', 'WindowsBase'].map(name =>
      '/reference:' + join(windows, 'Microsoft.NET/Framework64/v4.0.30319/WPF', name + '.dll'))] : []
  const flow = compile('DesktopFlow', ['/define:PAYMENTGO_UAT', '/main:PaymentGo.DesktopFlow',
    '/win32manifest:' + manifest, '/reference:System.Windows.Forms.dll,System.Drawing.dll',
    '/reference:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll',
    'DesktopFlow.cs', 'FixtureApi.cs', ...sources, ...extra])
  step(edge ? 'synthetic desktop flow with isolated Edge' : 'synthetic desktop flow with WebView2')
  launch(join(bin, 'runtime/node.exe'), [join(repo, 'tests/account/run-uat.mjs'), flow, run, exe],
    { ...clean, LOCALAPPDATA: dirname(app) })
  const report = JSON.parse(read(join(run, 'account-report.json')))
  requireCheck(report.ok && report.synthetic && report.shellSha256 === exe &&
    report.testAssemblySha256 === sha(read(flow)), 'Missing or mismatched desktop result')
  if (edge) {
    const result = JSON.parse(read(join(run, 'qa/flow.json')))
    requireCheck(result.ok === true && Array.isArray(result.checks) &&
      result.checks.includes('external Edge returned the second login through Windows'), 'Missing external Edge result')
  }
  save(join(qa, 'checks.json'), JSON.stringify({ ok: true, arch, edgeRequested: edge, authCheck: true,
    instanceCheck: true, manifestSha256: registrationHashes[0], productionSources: sources.length, report }, null, 2) + '\n')
  step('passed')
}

try { main() } catch (error) {
  const reason = error instanceof CheckError ? error.message : error.code || (error.status != null ? 'exit ' + error.status : error.name)
  console.error('[account] stopped at', stage, reason)
  process.exitCode = 1
}
