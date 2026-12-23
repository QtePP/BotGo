/** Exercise the offline CLI as an isolated process, with generated component fixtures. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../scripts/component.mjs', import.meta.url))
const hash = data => createHash('sha256').update(data).digest('hex')
const read = path => readFileSync(path, 'utf8')

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'niika-component-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const source = join(dir, 'component source')
  const bundle = join(dir, 'offline bundle')
  const mirror = join(dir, 'mirror')
  const lock = join(mirror, 'upstream.lock.json')
  mkdirSync(source)
  function manifest(changes = {}) {
    writeFileSync(join(source, 'component.json'), JSON.stringify({
      id: 'sample', version: '0.1.0', sdk: '1.0.0', entry: 'index.mjs', files: ['index.mjs', 'engine.mjs'],
      ...changes,
    }))
  }
  manifest()
  writeFileSync(join(source, 'index.mjs'), "throw new Error('Component code must stay inert')\n")
  writeFileSync(join(source, 'engine.mjs'), 'export const value = 1\n')
  function invoke(args) {
    const child = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8', env: {} })
    assert.ifError(child.error)
    return child
  }
  function ok(...args) {
    const child = invoke(args)
    assert.equal(child.status, 0, child.stderr)
    assert.equal(child.stderr, '')
    return JSON.parse(child.stdout)
  }
  function fail(expected, ...args) {
    const child = invoke(args)
    assert.equal(child.status, 1, child.stdout)
    assert.match(child.stderr, expected)
    assert.equal(child.stdout, '')
  }
  return { dir, source, bundle, mirror, lock, manifest, ok, fail }
}

test('pack copies only listed bytes and generates a stable SHA-256 inventory', t => {
  const { dir, source, bundle, ok, fail } = fixture(t)
  mkdirSync(join(source, '.git'))
  mkdirSync(join(source, 'other'))
  writeFileSync(join(source, 'local-only.txt'), 'do not copy')
  const result = ok('pack', source, bundle)
  const payload = ['component.json', 'engine.mjs', 'index.mjs']
  assert.deepEqual(readdirSync(bundle).sort(), ['checksums.json', ...payload])
  const sums = read(join(bundle, 'checksums.json'))
  assert.deepEqual(JSON.parse(sums), {
    algorithm: 'sha256', files: Object.fromEntries(payload.map(name => [name, hash(read(join(source, name)))])),
  })
  assert.deepEqual(result, { id: 'sample', version: '0.1.0', digest: hash(sums) })
  assert.deepEqual(ok('pack', source, join(dir, 'copy')), result)
  assert.deepEqual(ok('verify', bundle, '--expect', result.digest), result)
  fail(/already exists/, 'pack', source, bundle)
  fail(/outside/, 'pack', source, join(source, 'output'))
  fail(/Trusted digest/, 'verify', bundle, '--expect', '0'.repeat(64))
})

test('versions coexist, require explicit acceptance, and can return to a verified predecessor', t => {
  const { dir, source, bundle, mirror, lock, manifest, ok, fail } = fixture(t)
  const v1 = ok('pack', source, bundle)
  mkdirSync(mirror)
  const state = () => ok('audit', mirror).components.sample
  const activate = version => ok('activate', mirror, 'sample', version.version, '--accepted', version.digest)
  assert.equal(ok('import', bundle, mirror, '--expect', v1.digest).active, null)
  assert.equal(state().versions[v1.version].accepted, false)
  fail(/Usage/, 'activate', mirror, 'sample', v1.version)
  fail(/No previous/, 'rollback', mirror, 'sample')
  assert.equal(activate(v1).active, v1.version)
  manifest({ version: '0.2.0' })
  writeFileSync(join(source, 'engine.mjs'), 'export const value = 2\n')
  const next = join(dir, 'second')
  const v2 = ok('pack', source, next)
  assert.equal(ok('import', next, mirror).active, v1.version)
  const before = read(lock)
  fail(/digest mismatch/, 'activate', mirror, 'sample', v2.version, '--accepted', v1.digest)
  fail(/Unknown version/, 'activate', mirror, 'sample', '0.3.0', '--accepted', v2.digest)
  fail(/No previous/, 'rollback', mirror, 'sample')
  assert.equal(read(lock), before)
  assert.equal(activate(v2).previous, v1.version)
  assert.equal(activate(v2).unchanged, true)
  assert.equal(ok('import', next, mirror).unchanged, true)
  assert.equal(state().versions[v2.version].accepted, true)
  assert.equal(ok('rollback', mirror, 'sample').active, v1.version)
  const after = state()
  assert.equal(after.previous, v2.version)
  assert.equal(after.active, v1.version)
  for (const version of [v1, v2]) {
    assert.equal(after.versions[version.version].digest, version.digest)
    assert.deepEqual(ok('verify', join(mirror, 'components', 'sample', version.version)), version)
  }
})

test('a conflicting version, wrong trusted digest, an unknown directory or a busy mirror fails closed', t => {
  const { dir, source, bundle, mirror, lock, ok, fail } = fixture(t)
  const v1 = ok('pack', source, bundle)
  fail(/Trusted digest/, 'import', bundle, mirror, '--expect', 'bad')
  assert.equal(existsSync(mirror), false)
  fail(/outside/, 'import', bundle, join(bundle, 'mirror'))
  fail(/Unexpected/, 'import', bundle, source)
  assert.equal(existsSync(join(source, 'upstream.lock.json')), false)
  ok('import', bundle, mirror)
  ok('activate', mirror, 'sample', v1.version, '--accepted', v1.digest)
  const before = read(lock)
  writeFileSync(join(source, 'engine.mjs'), 'export const value = 99\n')
  const other = join(dir, 'conflict')
  ok('pack', source, other)
  fail(/Version conflict/, 'import', other, mirror)
  mkdirSync(join(mirror, '.component-import'))
  fail(/Unexpected/, 'import', bundle, mirror)
  assert.equal(read(lock), before)
  assert.equal(existsSync(join(mirror, '.component-import')), true)
})

test('rejects traversal, case collisions, device names, unlisted entry points and incompatible metadata', t => {
  const { source, bundle, manifest, fail } = fixture(t)
  for (const bad of ['../outside', 'sub/a.mjs', 'C:\\bad', '/bad', '.git', 'foo.', 'NUL.txt', 'aux',
    'COM1.mjs', 'LPT9', 'file:stream', 'CHECKSUMS.JSON', 'component.json', 'package.json', 'upstream.lock.json']) {
    manifest({ files: ['index.mjs', bad] })
    fail(/filename/, 'pack', source, bundle)
  }
  manifest({ files: ['index.mjs', 'INDEX.MJS'] })
  fail(/Duplicate/, 'pack', source, bundle)
  manifest({ entry: 'absent.mjs' })
  fail(/Entry/, 'pack', source, bundle)
  manifest({ id: '../name' })
  fail(/component id/, 'pack', source, bundle)
  manifest({ version: '1.0.0/..' })
  fail(/Invalid version/, 'pack', source, bundle)
  manifest({ sdk: '2.0.0' })
  fail(/Incompatible SDK/, 'pack', source, bundle)
  manifest({ scripts: {} })
  fail(/Unexpected fields/, 'pack', source, bundle)
  assert.equal(existsSync(bundle), false)
})

test('rejects extra entries, tampered bytes, SDK changes, and altered mirror records', t => {
  const { source, bundle, mirror, lock, ok, fail } = fixture(t)
  const v1 = ok('pack', source, bundle)
  ok('import', bundle, mirror)
  const before = read(lock)
  writeFileSync(join(bundle, 'engine.mjs'), 'export const value = 0\n')
  fail(/Checksum mismatch/, 'verify', bundle)
  fail(/Checksum mismatch/, 'import', bundle, mirror)
  writeFileSync(join(bundle, 'engine.mjs'), read(join(source, 'engine.mjs')))
  mkdirSync(join(bundle, '.git'))
  fail(/Unexpected/, 'verify', bundle)
  writeFileSync(join(bundle, 'component.json'), read(join(source, 'component.json')).replace('1.0.0', '9.0.0'))
  fail(/Incompatible SDK/, 'import', bundle, mirror)
  const candidate = join(mirror, 'components', 'sample', v1.version, 'engine.mjs')
  writeFileSync(candidate, 'export const value = 3\n')
  fail(/Checksum mismatch/, 'activate', mirror, 'sample', v1.version, '--accepted', v1.digest)
  assert.equal(read(lock), before)
  writeFileSync(candidate, read(join(source, 'engine.mjs')))
  const changed = JSON.parse(before)
  changed.components.sample.versions[v1.version].digest = '0'.repeat(64)
  writeFileSync(lock, JSON.stringify(changed))
  fail(/Lock mismatch/, 'audit', mirror)
  fail(/Lock mismatch/, 'activate', mirror, 'sample', v1.version, '--accepted', v1.digest)
  assert.equal(read(lock), JSON.stringify(changed))
})

test('linked files and directories cannot supply payloads or redirect the mirror', t => {
  const { dir, source, bundle, mirror, ok, fail } = fixture(t)
  ok('pack', source, bundle)
  const engine = join(source, 'engine.mjs')
  rmSync(engine)
  linkSync(join(bundle, 'engine.mjs'), engine)
  fail(/linked file/, 'verify', bundle)
  rmSync(engine)
  try {
    symlinkSync(join(bundle, 'engine.mjs'), engine, 'file')
  } catch (error) {
    if (process.platform !== 'win32' || error.code !== 'EPERM') throw error
    t.diagnostic('Windows file symlink creation unavailable, hard link rejection verified')
    return
  }
  fail(/linked file/, 'pack', source, join(dir, 'linked'))
  const real = join(dir, 'real')
  mkdirSync(real)
  symlinkSync(real, mirror, 'dir')
  fail(/symlinks/, 'import', bundle, mirror)
  fail(/symlinks/, 'import', bundle, join(mirror, 'nested'))
  assert.deepEqual(readdirSync(real), [])
})

test('a failed lock replacement removes only the new candidate and permits retry', t => {
  const { dir, source, bundle, mirror, lock, manifest, ok } = fixture(t)
  const first = ok('pack', source, bundle)
  ok('import', bundle, mirror)
  ok('activate', mirror, first.id, first.version, '--accepted', first.digest)
  const before = read(lock)
  manifest({ version: '0.2.0' })
  const second = join(dir, 'new version')
  ok('pack', source, second)
  // Inject a write failure only in this CLI process, after copying the new version.
  const fault = `
    import fs from 'node:fs'
    import { basename } from 'node:path'
    import { syncBuiltinESMExports } from 'node:module'
    const original = fs.renameSync
    fs.renameSync = (from, to) => {
      if (basename(to) === 'upstream.lock.json') throw new Error('Simulated lock failure')
      return original(from, to)
    }
    syncBuiltinESMExports()
  `
  const result = spawnSync(process.execPath, [
    '--import', 'data:text/javascript,' + encodeURIComponent(fault), cli, 'import', second, mirror,
  ], { cwd: dir, encoding: 'utf8', env: {} })
  assert.ifError(result.error)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Simulated lock failure/)
  assert.equal(read(lock), before)
  assert.deepEqual(readdirSync(join(mirror, 'components', first.id)), [first.version])
  assert.equal(ok('import', second, mirror).active, first.version)
})
