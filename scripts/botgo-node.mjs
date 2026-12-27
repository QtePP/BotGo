/** Pin just the official darwin-arm64 Node executable and its complete notices. */
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const folder = 'node-v24.24.0-darwin-arm64'
const filename = folder + '.tar.gz'
export const nodeRelease = Object.freeze({
  version: '24.24.0', target: 'darwin-arm64', filename,
  url: 'https://nodejs.org/dist/v24.24.0/' + filename,
  checksums: 'https://nodejs.org/dist/v24.24.0/SHASUMS256.txt',
  archive: 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
  executable: '83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37',
  license: '0d3371e921ea91519c5fb046f169eb2fb3ac3a9cee53d06a7e87604425dc491b',
})
export const defaultArchive = (base = root) => join(base, 'dist', 'inputs', filename)
const digest = data => createHash('sha256').update(data).digest('hex')
function verified(data, expected, name) {
  if (digest(data) !== expected) throw Error('Node.js SHA-256 mismatch for ' + name)
  return data
}
export function readArchive(file) {
  if (!existsSync(file)) throw Error('Missing official Node.js archive. Run node scripts/botgo-node.mjs --fetch or set BOTGO_NODE_ARCHIVE.')
  const stat = lstatSync(file)
  if (!stat.isFile() || stat.size > 90 * 1024 * 1024) throw Error('Expected a regular Node.js release archive')
  return verified(readFileSync(file), nodeRelease.archive, filename)
}

export async function fetchArchive(file = defaultArchive()) {
  if (existsSync(file)) return readArchive(file)
  // No mirror, app profile, credentials or redirects. Integrity is pinned independently.
  const response = await fetch(nodeRelease.url, {
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(240000),
  })
  if (!response.ok) throw Error('Node.js release server returned HTTP ' + response.status)
  const bytes = verified(Buffer.from(await response.arrayBuffer()), nodeRelease.archive, filename)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 })
  return bytes
}

export function unpackNode(file, scratch) {
  const bytes = readArchive(file)
  const target = mkdtempSync(join(scratch, '.node-'))
  try {
    // Feed tar precisely the bytes we just verified. Do not install npm or global binaries.
    execFileSync('/usr/bin/tar', ['-xzf', '-', '-C', target, folder + '/bin/node', folder + '/LICENSE'], {
      input: bytes, env: { PATH: '/usr/bin:/bin', COPYFILE_DISABLE: '1' },
      timeout: 90000, stdio: ['pipe', 'ignore', 'pipe'],
    })
    return {
      node: verified(readFileSync(join(target, folder, 'bin/node')), nodeRelease.executable, 'bin/node'),
      license: verified(readFileSync(join(target, folder, 'LICENSE')), nodeRelease.license, 'LICENSE'),
    }
  } finally {
    rmSync(target, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  try {
    const [flag, ...other] = process.argv.slice(2)
    if ((flag && flag !== '--fetch') || other.length) throw Error('Usage: node scripts/botgo-node.mjs [--fetch]')
    const file = process.env.BOTGO_NODE_ARCHIVE ? resolve(process.env.BOTGO_NODE_ARCHIVE) : defaultArchive()
    if (flag === '--fetch' && !process.env.BOTGO_NODE_ARCHIVE) await fetchArchive(file)
    else readArchive(file)
    console.log(nodeRelease.archive + '  ' + nodeRelease.filename)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
