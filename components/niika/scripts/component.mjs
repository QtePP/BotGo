#!/usr/bin/env node
/** Copy and verify offline components. Component code stays inert in every command. */
import { createHash } from 'node:crypto'
import {
  lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync,
  rmdirSync, rmSync, writeFileSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

import { SDK_VERSION as SDK, isProviderId, isComponentVersion } from '../packages/plugin-sdk/index.mjs'
const LOCK = 'upstream.lock.json'
const BUSY = '.component-import'
const MANIFEST = 'component.json'
const SUMS = 'checksums.json'
const RESERVED = new Set([MANIFEST, SUMS, LOCK, 'package.json'])
const MAX_BYTES = 32 * 1024 * 1024
const json = data => Buffer.from(JSON.stringify(data, null, 2) + '\n')
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const stat = path => lstatSync(path, { throwIfNoEntry: false })

function check(condition, reason) {
  if (!condition) throw new Error(reason)
}

function keys(value, expected, name) {
  check(value && typeof value === 'object' && !Array.isArray(value), `Invalid ${name}`)
  const actual = Object.keys(value)
  if (expected) check(isDeepStrictEqual(actual.sort(), expected.sort()), `Unexpected fields in ${name}`)
  return actual
}

function directory(path) {
  check(stat(path)?.isDirectory(), `Expected a directory without symlinks: ${path}`)
  return path
}

function root(input) {
  check(input.length > 0, 'Empty path')
  const path = resolve(input)
  for (let p = dirname(path); p !== dirname(p); p = dirname(p)) {
    // macOS exposes these system aliases for local temporary directories.
    if (process.platform === 'darwin' && (p === '/tmp' || p === '/var')) continue
    directory(p)
  }
  return join(realpathSync.native(dirname(path)), basename(path))
}

function separate(source, output) {
  const rel = relative(source, output)
  check(isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep), 'Output must be outside the source')
}

function contents(path, expected) {
  const actual = readdirSync(directory(path))
  check(isDeepStrictEqual(actual.sort(), expected.sort()), `Unexpected or missing entries in ${path}`)
}

function file(path, budget = MAX_BYTES) {
  const info = stat(path)
  check(info?.isFile() && info.nlink === 1, `Missing or linked file: ${path}`)
  check(info.size <= budget, `Size limit exceeded: ${path}`)
  return readFileSync(path)
}

function parse(bytes) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}

function portable(name) {
  return typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(name)
    && !name.endsWith('.') && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(name)
    && !RESERVED.has(name.toLowerCase())
}

function identity(id, version) {
  check(isProviderId(id), 'Invalid component id')
  check(isComponentVersion(version), 'Invalid version')
}

function load(path, source = false) {
  directory(path)
  const manifest = file(join(path, MANIFEST), 256 * 1024)
  const meta = parse(manifest)
  keys(meta, ['id', 'version', 'sdk', 'entry', 'files'], MANIFEST)
  const { id, version, sdk, entry, files } = meta
  identity(id, version)
  check(sdk === SDK, `Incompatible SDK, expected ${SDK}`)
  check(Array.isArray(files) && files.length <= 128 && files.every(portable), 'Invalid or reserved filename')
  check(new Set(files.map(name => name.toLowerCase())).size === files.length, 'Duplicate filename')
  check(files.includes(entry) && entry.endsWith('.mjs'), 'Entry must be a listed .mjs file')
  const names = [MANIFEST, ...files]
  if (source) {
    const actual = readdirSync(path)
    check(names.every(name => actual.includes(name)), 'Missing file or unexpected filename case')
  } else {
    contents(path, [...names, SUMS])
  }
  let remaining = MAX_BYTES - manifest.length
  const data = new Map([[MANIFEST, manifest]])
  for (const name of files.sort()) {
    const bytes = file(join(path, name), remaining)
    remaining -= bytes.length
    data.set(name, bytes)
  }
  const hashes = Object.fromEntries([...data].map(([name, bytes]) => [name, hash(bytes)]))
  const sums = json({ algorithm: 'sha256', files: hashes })
  if (!source) check(file(join(path, SUMS), sums.length).equals(sums), 'Checksum mismatch')
  data.set(SUMS, sums)
  const digest = hash(sums)
  return { id, version, digest, data, record: { sdk, entry, digest, files: hashes } }
}

function writePackage(path, pkg) {
  for (const [name, bytes] of pkg.data) writeFileSync(join(path, name), bytes, { flag: 'wx' })
  check(load(path).digest === pkg.digest, 'Staged copy differs from source')
}

function pack(input, output) {
  const source = root(input)
  const target = root(output)
  separate(source, target)
  check(!stat(target), 'Bundle destination already exists')
  const pkg = load(source, true)
  const stage = mkdtempSync(join(dirname(target), '.niika-pack-'))
  try {
    writePackage(stage, pkg)
    renameSync(stage, target)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
  return summary(pkg)
}

function summary({ id, version, digest }) {
  return { id, version, digest }
}

function verified(input, options) {
  check(!options.length || (options.length === 2 && options[0] === '--expect'), 'Expected --expect <digest>')
  const pkg = load(root(input))
  if (options.length) check(options[1] === pkg.digest, 'Trusted digest mismatch')
  return pkg
}

function inspect(path, writing = false) {
  const marker = writing ? [BUSY] : []
  contents(path, [LOCK, 'components', ...marker])
  const lock = parse(file(join(path, LOCK)))
  keys(lock, ['format', 'sdk', 'components'], LOCK)
  check(lock.format === 1 && lock.sdk === SDK, 'Incompatible mirror format or SDK')
  const ids = keys(lock.components, null, 'components')
  contents(join(path, 'components'), ids)
  for (const id of ids) {
    const component = lock.components[id]
    keys(component, ['active', 'previous', 'versions'], 'component')
    const { active, previous, versions } = component
    const list = keys(versions, null, 'versions')
    check(list.length > 0, 'Missing versions')
    for (const version of list) identity(id, version)
    const dir = join(path, 'components', id)
    contents(dir, list)
    for (const version of list) {
      const pkg = load(join(dir, version))
      const saved = versions[version]
      const accepted = saved?.accepted
      check(pkg.id === id && pkg.version === version && typeof accepted === 'boolean'
        && isDeepStrictEqual(saved, { ...pkg.record, accepted }), `Lock mismatch: ${id}@${version}`)
    }
    for (const ref of [active, previous]) {
      check(ref === null || (list.includes(ref) && versions[ref].accepted), 'Invalid activation record')
    }
    check(previous === null || (active !== null && active !== previous), 'Invalid rollback record')
  }
  return lock
}

function update(input, change, pkg) {
  const path = root(input)
  if (!stat(path) && pkg) mkdirSync(path)
  const entries = readdirSync(directory(path))
  if (entries.length || !pkg) contents(path, [LOCK, 'components'])
  const stage = join(path, BUSY)
  mkdirSync(stage)
  const created = []
  let installed
  try {
    const fresh = pkg && readdirSync(path).length === 1
    const lock = fresh ? { format: 1, sdk: SDK, components: {} } : inspect(path, true)
    const outcome = change(lock.components)
    if (outcome.unchanged) return outcome
    const bytes = json(lock)
    check(bytes.length <= MAX_BYTES, 'Lock size limit exceeded')
    writeFileSync(join(stage, LOCK), bytes, { flag: 'wx' })
    if (pkg) {
      const candidate = join(stage, 'candidate')
      mkdirSync(candidate)
      writePackage(candidate, pkg)
      let parent = path
      for (const part of ['components', pkg.id]) {
        parent = join(parent, part)
        if (!stat(parent)) {
          mkdirSync(parent)
          created.unshift(parent)
        }
        directory(parent)
      }
      const target = join(parent, pkg.version)
      check(!stat(target), 'Version path already exists')
      renameSync(candidate, target)
      installed = target
    }
    renameSync(join(stage, LOCK), join(path, LOCK))
    return outcome
  } catch (error) {
    if (installed) renameSync(installed, join(stage, 'candidate'))
    for (const dir of created) rmdirSync(dir)
    throw error
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

function ingest(input, mirror, options) {
  const pkg = verified(input, options)
  separate(root(input), root(mirror))
  return update(mirror, components => {
    const { id, version, digest } = pkg
    if (!Object.hasOwn(components, id)) components[id] = { active: null, previous: null, versions: {} }
    const { versions, active } = components[id]
    const prior = versions[version]
    check(!prior || prior.digest === digest, 'Version conflict, publish a new version')
    if (!prior) versions[version] = { ...pkg.record, accepted: false }
    return { ...summary(pkg), active, unchanged: Boolean(prior) }
  }, pkg)
}

function select(mirror, id, requested, digest) {
  return update(mirror, components => {
    check(Object.hasOwn(components, id), 'Unknown component')
    const component = components[id]
    const version = requested ?? component.previous
    check(version !== null, 'No previous version')
    identity(id, version)
    const record = component.versions[version]
    check(record, 'Unknown version')
    check(requested === undefined ? record.accepted : record.digest === digest, 'Acceptance digest mismatch')
    const unchanged = component.active === version
    if (!unchanged) {
      record.accepted = true
      component.previous = component.active
      component.active = version
    }
    return { id, version, digest: record.digest, active: version, previous: component.previous, unchanged }
  })
}

function main([command, ...args]) {
  const [a, b, c, flag, digest] = args
  if (command === 'pack' && args.length === 2) return pack(a, b)
  if (command === 'verify' && args.length >= 1) return summary(verified(a, args.slice(1)))
  if (command === 'import' && args.length >= 2) return ingest(a, b, args.slice(2))
  if (command === 'audit' && args.length === 1) return inspect(root(a))
  if (command === 'activate' && args.length === 5 && flag === '--accepted') return select(a, b, c, digest)
  if (command === 'rollback' && args.length === 2) return select(a, b)
  throw new Error('Usage: pack SOURCE BUNDLE | verify BUNDLE [--expect DIGEST] | import BUNDLE MIRROR [--expect DIGEST] | audit MIRROR | activate MIRROR ID VERSION --accepted DIGEST | rollback MIRROR ID')
}

/** Read pre-verified bytes, without importing provider code into this process. */
export function buildSource({ candidate, mirror, expect, out }, local) {
  if (candidate===undefined && mirror===undefined) {
    check(expect===undefined && out===undefined, 'Use --expect and --out with --candidate or --mirror')
    return load(root(local), true)
  }
  check((candidate!==undefined)!==(mirror!==undefined) && expect && out, 'Choose one package and specify --expect and --out')
  const path = root(candidate ?? mirror)
  const output = root(out)
  separate(path, output)
  check(!stat(output), 'Output must be a new directory')
  let bundle = path
  if (mirror!==undefined) {
    const active = inspect(path).components.hilog?.active
    check(active, 'No accepted active hilog version')
    bundle = join(path, 'components', 'hilog', active)
  }
  return verified(bundle, ['--expect',expect])
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(JSON.stringify(main(process.argv.slice(2))))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
