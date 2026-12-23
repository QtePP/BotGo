/**
 * Recreate the Windows runtime dependencies from a public DSH source checkout.
 * Source mode consumes its pnpm installation and the matching locked Windows packages.
 * Release mode independently restores the npm CLI. Only --online permits downloads.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { basename, delimiter, dirname, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    online: { type: 'boolean' }, release: { type: 'boolean' },
    locks: { type: 'string' }, 'npm-cache': { type: 'string' },
  },
})
const [checkout, base, cpu] = positionals
if (positionals.length !== 3 || !['x64', 'arm64'].includes(cpu)) {
  throw new Error('Usage: node scripts/win-deps.mjs <built-checkout> <win-deps> <x64|arm64> [--locks folder] [--npm-cache folder] [--release] [--online]')
}
const fail = message => { throw new Error(message) }
const root = resolve(base)
const locks = resolve(values.locks ?? join(root, 'locks'))
const npmCache = resolve(values['npm-cache'] ?? join(root, 'npm-cache'))
const output = join(root, (values.release ? 'win32-' : 'source-win32-') + cpu)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
const registry = 'https://registry.npmjs.org/'
const indexFile = join(locks, 'index.json')
const pins = [
  '8414e619a19101b2624239fba7f8cee76d6ab91f7a866d1267251c66e6dcac06', // 9e7a095
  '353ce05131e72f21abc4f3aae9dbbb9d80e2f03bc2876390d066fb851f2f368c', // e018ed8
]
if (!pins.includes(sha(readFileSync(indexFile)))) fail('Wrong dependency lock index')
const index = json(indexFile)
if (values.release && !index.releases) fail('This lock set covers the source checkout only')
for (const [file, expected] of Object.entries(index.files)) {
  if (sha(readFileSync(join(locks, file))) !== expected) fail('Unexpected dependency lock ' + file)
}
const input = join(locks, values.release ? 'package-lock.json' : 'external-' + cpu + '.json')
const lock = json(input)
for (const [path, item] of Object.entries(lock.packages)) {
  if (!path) continue
  if (!item.resolved.startsWith(registry) || !item.integrity.startsWith('sha512-')) fail('Unverified dependency ' + path)
}
if (existsSync(output)) fail('Use a new output directory. Already present: ' + output)
const source = realpathSync(checkout)
if (!values.release && sha(readFileSync(join(source, 'pnpm-lock.yaml'))) !== lock.sha256.pnpmLock) fail('Wrong DSH source lock')
mkdirSync(root, { recursive: true })
const work = mkdtempSync(join(root, '.win-deps-'))
const result = join(work, 'result')
const install = values.release ? result : join(work, 'native')
const home = join(work, 'home')
for (const dir of new Set([result, install, home])) mkdirSync(dir)

function npmCli() {
  const bin = dirname(process.execPath)
  const paths = [join(bin, 'node_modules/npm/bin/npm-cli.js'), join(bin, '../lib/node_modules/npm/bin/npm-cli.js')]
  for (const candidate of (process.env.PATH ?? '').split(delimiter).filter(Boolean)) {
    paths.push(join(candidate, 'node_modules/npm/bin/npm-cli.js'), join(candidate, 'npm'))
  }
  for (const path of paths) {
    if (existsSync(path) && basename(realpathSync(path)) === 'npm-cli.js') return realpathSync(path)
  }
  fail('A standard Node distribution with npm is required')
}

function runNpm() {
  const env = {
    HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, TMP: home, TEMP: home, TMPDIR: home,
    PATH: dirname(process.execPath),
  }
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot
  const user = join(home, 'user.npmrc')
  const global = join(home, 'global.npmrc')
  writeFileSync(user, '')
  writeFileSync(global, '')
  const args = [
    npmCli(), '--prefix', install, 'ci', '--ignore-scripts', '--no-bin-links', '--omit=dev', '--include=optional',
    '--no-fund', '--no-audit', '--no-update-notifier', '--registry=' + registry,
    '--userconfig=' + user, '--globalconfig=' + global, '--cache=' + npmCache,
    '--os=win32', '--cpu=' + cpu, '--fetch-timeout=900000', values.online ? '--prefer-offline' : '--offline',
  ]
  const run = spawnSync(process.execPath, args, { cwd: install, env, stdio: 'inherit' })
  if (run.error) throw run.error
  if (run.status !== 0) fail('npm ci failed. A fresh cache requires --online.')
}

function copyExternalPackages() {
  const store = realpathSync(join(source, 'node_modules/.pnpm'))
  const folders = readdirSync(store).sort()
  const installed = json(join(install, 'node_modules/.package-lock.json')).packages
  for (const [location, item] of Object.entries(lock.packages)) {
    const { name, version } = item
    let from
    if (item.source === 'npm-ci') {
      if (installed[location]?.integrity !== item.integrity) fail('Windows package missing or mismatched ' + name)
      from = join(install, location)
    } else {
      const key = name.replace('/', '+') + '@' + version
      const folder = folders.find(p => (p === key || p.startsWith(key + '_')) && existsSync(join(store, p, 'node_modules', name, 'package.json')))
      if (!folder) fail('Install the locked upstream pnpm dependencies first. Missing ' + key)
      from = realpathSync(join(store, folder, 'node_modules', name))
      if (!from.startsWith(store + sep)) fail('Package outside the checkout ' + name)
    }
    const manifest = json(join(from, 'package.json'))
    if (manifest.name !== name || manifest.version !== version) fail('Package mismatch ' + name)
    cpSync(from, join(result, location), {
      recursive: true, force: false, errorOnExist: true,
      filter(path) {
        const file = relative(from, path).split(sep).join('/')
        if (basename(path) === 'node_modules') return false
        if (name === '@deepseek-ai/libreoffice-kit' && file.startsWith('frame-forwarding/prebuilds/') && !file.startsWith('frame-forwarding/prebuilds/win32-' + cpu)) return false
        if (name === 'node-pty') {
          if (file.startsWith('prebuilds/') && !file.startsWith('prebuilds/win32-' + cpu)) return false
          if (/^third_party\/conpty\/[^/]+\/win10-/.test(file) && !file.includes('/win10-' + cpu)) return false
          if (file === 'build' || file.endsWith('.pdb')) return false
        }
        if (/\.(?:[cm]?[jt]s|css)\.map$|\.d\.[cm]?ts$|\.tsbuildinfo$/.test(file)) return false
        if (lstatSync(path).isSymbolicLink()) fail('Unexpected package link ' + file)
        return true
      },
    })
  }
  copyFileSync(input, join(result, 'external-lock.json'))
}

function verifyTree() {
  const dir = join(result, 'node_modules')
  const entries = readdirSync(dir, { recursive: true, withFileTypes: true })
  if (entries.some(f => f.isSymbolicLink())) fail('A detached runtime cannot contain links')
  const files = entries.filter(f => f.isFile()).map(f => relative(dir, join(f.parentPath, f.name)).split(sep).join('/'))
    .filter(file => file !== '.package-lock.json').sort()
  const checksums = files.map(file => sha(readFileSync(join(dir, file))) + '  ' + file + '\n').join('')
  const expected = (values.release ? index.releases : index.source)[cpu]
  if (files.length !== expected.files || sha(checksums) !== expected.fileListSha256) fail('Extracted package files differ from the locked runtime')
  writeFileSync(join(result, 'dependency-files.sha256'), checksums)
  return expected
}

try {
  if (values.release) {
    for (const file of ['package.json', 'package-lock.json']) copyFileSync(join(locks, file), join(install, file))
  } else {
    const pkg = { name: 'windows-native-' + cpu, version: '0.0.0', private: true, optionalDependencies: {} }
    const packages = { '': pkg }
    for (const [key, item] of Object.entries(lock.packages)) {
      if (item.source !== 'npm-ci') continue
      const { name, version, resolved, integrity } = item
      pkg.optionalDependencies[name] = version
      packages[key] = { version, resolved, integrity, optional: true, os: ['win32'], cpu: [cpu] }
    }
    writeJson(join(install, 'package.json'), pkg)
    writeJson(join(install, 'package-lock.json'), { name: pkg.name, version: pkg.version, lockfileVersion: 3, requires: true, packages })
  }
  runNpm()
  if (!values.release) copyExternalPackages()
  const receipt = verifyTree()
  if (!values.release) {
    const graph = join(root, 'source-graph.json')
    if (existsSync(graph)) {
      if (sha(readFileSync(graph)) !== index.files['source-graph.json']) fail('Conflicting source graph')
    } else writeFileSync(graph, readFileSync(join(locks, 'source-graph.json')), { flag: 'wx' })
  }
  if (existsSync(output)) fail('Destination changed during staging')
  renameSync(result, output)
  console.log(JSON.stringify({ platform: 'win32', cpu, mode: values.release ? 'npm' : 'source', offline: !values.online, ...receipt }))
} finally {
  rmSync(work, { recursive: true, force: true })
}
