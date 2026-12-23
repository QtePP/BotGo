/**
 * Assemble the built, public DSH checkout and its locked Windows dependencies.
 * Run with Node 24.22.3 or later. No DSH process, profile or installer is started.
 */
import { createHash } from 'node:crypto'
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const [checkout, dependencies, cpu, destination] = process.argv.slice(2)
if (process.argv.length !== 6 || !['arm64', 'x64'].includes(cpu)) {
  throw new Error('Usage: node scripts/stage-dsh.mjs <built-checkout> <win-deps> <arm64|x64> <new-runtime>')
}
const upstream = realpathSync(checkout)
const cache = realpathSync(dependencies)
const external = join(cache, 'source-win32-' + cpu)
const out = resolve(destination)
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const slash = path => path.split(sep).join('/')
const graph = json(join(cache, 'source-graph.json'))
const lock = json(join(external, 'external-lock.json'))
const expectedMachine = cpu === 'arm64' ? 0xaa64 : 0x8664
const disabled = new Set(['@deepseek-ai/dsh-web-app/cua.patch.yml', '@deepseek-ai/dsh-cua-mcp/cordis.patch.yml'])
const names = Object.keys(graph.sources).sort()
const legal = /^(?:LICENSE|LICENCE|COPYING|NOTICE|THIRD_PARTY_NOTICES)(?:[-_. ].*)?$/i
const fail = text => { throw new Error(text) }
const required = (dir, path) => {
  const file = resolve(dir, path)
  const tail = relative(dir, file)
  if (!tail || tail === '..' || tail.startsWith('..' + sep) || isAbsolute(tail)) fail('Unsafe relative path ' + path)
  if (!existsSync(file) || lstatSync(file).isSymbolicLink()) fail('Missing or linked input ' + path)
  return file
}
if (existsSync(out)) fail('Destination already exists. Choose a new directory.')
if (lock.platform !== 'win32' || lock.cpu !== cpu || lock.scope !== 'full') fail('Unexpected dependency target')
if (hash(readFileSync(join(upstream, 'pnpm-lock.yaml'))) !== lock.sha256.pnpmLock) fail('Wrong checkout lockfile')
const web = '@deepseek-ai/dsh-web-frontend'
const workspace = '@deepseek-ai/dsh-client-ui-workspace'
const sqlite = '@deepseek-ai/dsh-session-persistence-sqlite'
const cli = '@deepseek-ai/dsh'
for (const file of ['apps/cli/lib/bin.js', 'apps/web/dist/index.html', 'packages/session/session-persistence-sqlite/lib/worker.cjs']) required(upstream, file)

const manifests = new Map()
for (const name of names) {
  if (!/^@deepseek-ai\/[a-z0-9_.-]+$/.test(name)) fail('Unexpected workspace ' + name)
  const record = graph.sources[name]
  const dir = required(upstream, record.path)
  const pkg = json(required(dir, 'package.json'))
  if (pkg.name !== name || pkg.version !== record.version) fail('Wrong source package ' + name)
  manifests.set(name, pkg)
}
const { satisfies } = createRequire(join(upstream, 'package.json'))('semver')
const { stagePublishedDshDocs } = await import(pathToFileURL(required(upstream, 'scripts/stage-dsh-docs.ts')).href)
mkdirSync(dirname(out), { recursive: true })
const staging = mkdtempSync(join(dirname(out), '.stage-dsh-'))
const modules = join(staging, 'node_modules')
const built = new Map()
const report = {
  platform: 'win32', cpu, dsh: manifests.get(cli).version,
  pnpmLockSha256: lock.sha256.pnpmLock, graphSha256: hash(readFileSync(join(cache, 'source-graph.json'))),
  externalLockSha256: hash(readFileSync(join(external, 'external-lock.json'))),
  workspacePackages: names.length, externalPackages: Object.keys(lock.packages).length,
  disabledPatches: [...disabled], scrubbedFiles: 0, sqlFiles: 0,
  hostEntrypoints: 0, clientEntrypoints: 0, nativeFiles: [], files: 0, bytes: 0,
}
const forbidden = new Set([upstream, cache, slash(upstream), slash(cache), pathToFileURL(upstream).href])
const testDir = /^(?:test|tests|__tests__|__fixtures__|__snapshots__|benchmarks?|examples?|coverage|\.yarn|\.github|\.git|\.bin)$/i
const skipFile = /(?:\.(?:test|spec)\.[cm]?[jt]sx?|\.tsbuildinfo|\.d\.[cm]?ts|\.map|\.(?:pdb|exp|ilk|iobj|ipdb|obj)|\.DS_Store|\.npmignore|\.git(?:ignore|modules|attributes))$/i
// Koffi loads koffi.node directly. Other libraries can be required by an SDK manifest.
const koffiImportLibrary = /^@koromix\/koffi-win32-(arm64|x64)\/win32_\1\/koffi\.lib$/i

function copyFolder(from, to, root = '') {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const part = root ? root + '/' + entry.name : entry.name
    if (entry.isSymbolicLink()) fail('Unexpected symlink ' + part)
    if (entry.isDirectory() && testDir.test(entry.name) && !part.startsWith('docs/')) continue
    if (entry.isFile() && (skipFile.test(entry.name) || koffiImportLibrary.test(part))) continue
    if (/^(?:\.env(?:\..*)?|\.npmrc|\.pnpmfile\.cjs|\.netrc)$/i.test(entry.name)) fail('Unexpected private configuration ' + part)
    const file = join(from, entry.name)
    const dest = join(to, entry.name)
    if (entry.isDirectory()) copyFolder(file, dest, part)
    else if (entry.isFile()) {
      mkdirSync(to, { recursive: true })
      copyFileSync(file, dest)
    } else fail('Unexpected filesystem entry ' + part)
  }
}

// Workspace ranges have no meaning in a detached node_modules directory.
function portableManifest(pkg) {
  const result = structuredClone(pkg)
  for (const key of ['devDependencies', 'scripts', 'publishConfig']) delete result[key]
  for (const key of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [dep, range] of Object.entries(result[key] ?? {})) {
      if (!range.startsWith('workspace:')) continue
      const target = manifests.get(dep)
      if (target) result[key][dep] = target.version
      else if (key === 'optionalDependencies' && graph.omitted.includes(dep)) delete result[key][dep]
      else fail('Missing Windows workspace ' + pkg.name + ' -> ' + dep)
    }
  }
  return result
}

function checkExports(dir, target) {
  if (typeof target === 'string') {
    if (!target.includes('*') && !/\.d\.[cm]?ts$/.test(target)) required(dir, target)
  } else if (target && typeof target === 'object') {
    for (const [key, value] of Object.entries(target)) if (key !== 'types') checkExports(dir, value)
  }
}

function stagePackage(name) {
  const dir = join(upstream, graph.sources[name].path)
  const target = join(modules, name)
  const pkg = portableManifest(manifests.get(name))
  const roots = new Set(pkg.files.filter(f => !f.startsWith('!')).map(f => f.split('/')[0]))
  mkdirSync(target, { recursive: true })
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const key = item.name
    if (['src', 'native', 'node_modules', 'package.json'].includes(key)) continue
    if (!roots.has(key) && !legal.test(key) && !/^README(?:\.zh)?\.md$/i.test(key)) continue
    if (name === cli && key === 'docs') continue
    const file = required(dir, key)
    const dest = join(target, key)
    if (disabled.has(name + '/' + key)) {
      // Keep the declared patch paths valid, with no desktop tool or MCP provider registered.
      writeFileSync(dest, '[]\n')
    } else if (item.isDirectory()) copyFolder(file, dest, key)
    else if (item.isFile()) copyFileSync(file, dest)
  }
  if (!existsSync(join(target, 'LICENSE'))) copyFileSync(join(upstream, 'LICENSE'), join(target, 'LICENSE'))
  writeFileSync(join(target, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  for (const field of [pkg.main, pkg.module, pkg.bin, pkg.exports, pkg.dsh?.bundle?.patch]) checkExports(target, field)
  if (pkg.main) report.hostEntrypoints++
  if (pkg.exports?.['./client']) report.clientEntrypoints++
  built.set('node_modules/' + name, pkg)
}

function checkDependencies() {
  for (const [key, pkg] of built) {
    for (const dependency of pkg.dsh?.client?.inject ?? []) {
      if (!built.has('node_modules/' + dependency)) fail('Missing client dependency ' + dependency)
    }
    const deps = { ...pkg.peerDependencies, ...pkg.dependencies }
    for (const [name, range] of Object.entries(deps)) {
      if (pkg.optionalDependencies?.[name] || (pkg.peerDependenciesMeta?.[name]?.optional && !pkg.dependencies?.[name])) continue
      let parent = key
      let found
      for (;;) {
        found = built.get((parent ? parent + '/' : '') + 'node_modules/' + name)
        if (found || !parent) break
        const edge = parent.lastIndexOf('/node_modules/')
        parent = edge < 0 ? '' : parent.slice(0, edge)
      }
      if (!found || !satisfies(found.version, range)) fail('Unsatisfied dependency ' + key + ' -> ' + name + '@' + range)
    }
  }
}

// Vite includes its build root in DevTools region comments. Rewrite only comments
// and keep the packaged resource inventory consistent with the staged files.
function cleanDevtools() {
  const root = join(modules, '@deepseek-ai/dsh-experimental-inspector/lib/devtools')
  const manifest = required(root, 'resource-manifest.json')
  const index = json(manifest)
  for (const file of index.files) {
    const path = required(root, file.path)
    let bytes = readFileSync(path)
    if (file.sha256 !== hash(bytes) || file.bytes !== bytes.length) fail('Invalid DevTools resource ' + file.path)
    if (!path.endsWith('.js')) continue
    const clean = bytes.toString().replace(/^[ \t]*\/\/#region [^\r\n]*$/gm, line => {
      for (const absolute of forbidden) line = line.replaceAll(absolute, '.')
      return line
    })
    const replaced = Buffer.from(clean)
    if (!replaced.equals(bytes)) {
      writeFileSync(path, replaced)
      file.bytes = replaced.length
      file.sha256 = hash(replaced)
      report.scrubbedFiles++
    }
  }
  writeFileSync(manifest, JSON.stringify(index, null, 2) + '\n')
}

function verifyFiles() {
  const paths = readdirSync(staging, { recursive: true }).map(slash).sort()
  const normalized = new Set()
  const sums = []
  for (const rel of paths) {
    const windowsPath = rel.toLowerCase()
    if (normalized.has(windowsPath) || rel.split('/').some(part =>
      /[<>:"|?*]|[. ]$|^(?:NUL|PRN|COM[1-9]|LPT[1-9]|AUX|CON)(?:\.|$)/i.test(part))) {
      fail('Ambiguous Windows path ' + rel)
    }
    normalized.add(windowsPath)
    const path = join(staging, rel)
    const stat = lstatSync(path)
    if (stat.isDirectory()) continue
    if (!stat.isFile()) fail('Non-regular output ' + rel)
    const bytes = readFileSync(path)
    if (/\.(?:js|mjs|cjs|json|css|md|html|xml|svg|yaml|yml|txt)$/i.test(path)) {
      for (const text of forbidden) if (bytes.includes(text)) fail('Build directory disclosed in ' + rel)
    }
    if (/\.(?:exe|dll|node)$/i.test(path)) {
      const offset = bytes.readUInt32LE(0x3c)
      if (bytes.readUInt16LE(0) !== 0x5a4d || bytes.readUInt32LE(offset) !== 0x4550 || bytes.readUInt16LE(offset + 4) !== expectedMachine) fail('Wrong native architecture ' + rel)
      if (/\/(?:dsh-cua[^/]*|dsh-app-cast)\//.test(rel)) fail('Unexpected desktop helper ' + rel)
      report.nativeFiles.push(rel)
    }
    if (rel.startsWith('node_modules/' + sqlite + '/resources/sql/') && rel.endsWith('.sql')) report.sqlFiles++
    sums.push(hash(bytes) + '  ' + rel + '\n')
    report.files++
    report.bytes += bytes.length
  }
  if (!report.sqlFiles || !report.clientEntrypoints || !report.hostEntrypoints) fail('Missing runtime assets')
  const hashes = sums.join('')
  writeFileSync(join(staging, 'dsh-files.sha256'), hashes)
  report.fileListSha256 = hash(hashes)
  writeFileSync(join(staging, 'dsh-runtime.json'), JSON.stringify(report, null, 2) + '\n')
}

try {
  copyFolder(join(external, 'node_modules'), modules)
  for (const [key, record] of Object.entries(lock.packages)) {
    const pkg = json(required(staging, key + '/package.json'))
    if (pkg.name !== record.name || pkg.version !== record.version || !record.resolved.startsWith('https://registry.npmjs.org/')) fail('Invalid external package ' + key)
    if (pkg.os && !pkg.os.includes('win32') || pkg.cpu && !pkg.cpu.includes(cpu)) fail('Wrong external target ' + key)
    built.set(key, pkg)
  }
  for (const name of names) stagePackage(name)
  await stagePublishedDshDocs(join(modules, cli, 'docs'))
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) copyFileSync(required(upstream, file), join(staging, file))
  checkDependencies()
  cleanDevtools()
  for (const patch of disabled) if (readFileSync(required(modules, patch), 'utf8') !== '[]\n') fail('Desktop control patch active')
  for (const file of [
    cli + '/lib/bin.js', cli + '/docs/architecture.md', sqlite + '/lib/index.js', sqlite + '/lib/worker.cjs',
    workspace + '/lib/index.js', workspace + '/lib/client.js',
    '@deepseek-ai/dsh-base/cordis.patch.yml', '@deepseek-ai/dsh-web-app/cordis.patch.yml',
    '@deepseek-ai/dsh-web-app/presets/standard.patch.yml', 'node-pty/prebuilds/win32-' + cpu + '/conpty.node',
    'node-pty/prebuilds/win32-' + cpu + '/conpty_console_list.node', '@vscode/ripgrep-win32-' + cpu + '/bin/rg.exe',
    '@deepseek-ai/libreoffice-kit-win32-' + cpu + '/bin/dsoffice.exe',
    '@koromix/koffi-win32-' + cpu + '/win32_' + cpu + '/koffi.node',
    'node-addon-require-builtin-win32-' + cpu + '-msvc/prebuilt/win32-' + cpu + '-msvc-napi-v9.node',
    '@img/sharp-win32-' + cpu + '/lib/sharp-win32-' + cpu + '-0.35.5.node',
  ]) required(modules, file)
  if (cpu === 'x64') required(modules, 'sherpa-onnx-win-x64/sherpa-onnx.node')
  const patch = readFileSync(join(modules, '@deepseek-ai/dsh-web-app/cordis.patch.yml'), 'utf8')
  if (!/id: ui-workspace\s+name: ['"]@deepseek-ai\/dsh-client-ui-workspace['"]/.test(patch)) fail('Missing workspace UI registration')
  const office = join(modules, '@deepseek-ai/libreoffice-kit-win32-' + cpu)
  const prebuilds = json(required(office, 'prebuilds.json'))
  if (prebuilds.platform !== 'win32-' + cpu || prebuilds.status !== 'built') fail('Wrong Office engine')
  for (const [file, checksum] of Object.entries(prebuilds.files)) {
    if (hash(readFileSync(required(office, file))) !== checksum) fail('Invalid Office resource ' + file)
  }
  const dist = join(modules, web, 'dist')
  const html = readFileSync(required(dist, 'index.html'), 'utf8')
  for (const ref of html.matchAll(/(?:src|href)="(?:\.?\/)?(assets\/[^"?#]+)"/g)) required(dist, ref[1])
  if (!html.includes('assets/') || !readdirSync(required(dist, 'assets')).some(file => file.endsWith('.js'))) fail('Missing web assets')
  verifyFiles()
  if (existsSync(out)) fail('Destination changed during staging')
  renameSync(staging, out)
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  // Only remove the private, newly allocated staging tree.
  rmSync(staging, { recursive: true, force: true })
  throw error
}
