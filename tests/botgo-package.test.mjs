import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { crc32, inflateRawSync } from 'node:zlib'
import { nodeRelease, readArchive } from '../scripts/botgo-node.mjs'
import { bundleName, checkPayload, inspectDsh, legacyRuntime, makeZip, manifestRows } from '../scripts/botgo-package.mjs'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const mockSha = '0'.repeat(64)
function temp(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'botgo-pack-')))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const write = (name, data) => {
    const file = join(root, name)
    mkdirSync(dirname(file), { recursive:true })
    writeFileSync(file, data)
    return file
  }
  return { root, write }
}

test('BotGo archive input refuses unverified Node tarballs and missing releases', t => {
  const { root, write } = temp(t)
  const file = join(root,nodeRelease.filename)
  assert.throws(() => readArchive(file), /Missing official/)
  write(nodeRelease.filename, 'wrong archive')
  assert.throws(() => readArchive(file), /SHA-256 mismatch/)
  assert.equal(nodeRelease.target, 'darwin-arm64')
  assert.equal(new Set(legacyRuntime).size, 24)
})
test('BotGo checksum and payload allowlist rejects path traversal, secrets and profile material', () => {
  const record = name => mockSha + '  ' + name + '\n'
  assert.equal(manifestRows(record('web/view x.js')).get('web/view x.js'),mockSha)
  for (const name of ['../a','a/../b','/root.js','a//b','C:\\a','./x','a\0b']) {
    assert.throws(() => manifestRows(record(name)))
  }
  assert.throws(() => manifestRows(record('a') + record('a')), /Repeated/)
  for (const path of ['app/profile.db','app/data.sqlite-wal','a/.env','a/secret.pem','app/.npmrc','a/b.har']) {
    assert.throws(() => checkPayload(path,Buffer.from('test')), /local data/)
  }
  assert.throws(() => checkPayload('app/x.json',Buffer.from('/Users/example/private')), /Developer path/)
  assert.throws(() => checkPayload('app/node_modules/lib.js',Buffer.from('/root/fake/home/file'),['/root/fake/home']), /Private path/)
  assert.throws(() => checkPayload('app/index.js',Buffer.from('Bearer ' + 'z'.repeat(32))), /Sensitive/)
})

test('DSH requires the exact locked target, complete notices and an indexed file set', t => {
  const {root,write}=temp(t)
  const mock = new Map([
    ['node_modules/@deepseek-ai/dsh/package.json', '{"version":"0.4.0-alpha.1"}'],
    ['node_modules/@deepseek-ai/dsh/lib/bin.js','// fixture'],
    ['LICENSE','fixture'],['THIRD_PARTY_NOTICES.md','fixture'],['dsh-licenses.json','[]'],
  ])
  const sums = [...mock].map(([p,v])=>digest(v)+'  '+p+'\n').join('')
  for (const [p,v] of mock) write(p,v)
  write('dsh-files.sha256',sums)
  const data = { dsh:'0.4.0-alpha.1', platform:'darwin', cpu:'arm64',
    sourceCommit:'e018ed8b99eca2bef24dcd5299146e4e9ab002c4', fileListSha256:digest(sums) }
  const save = extra=>write('dsh-runtime.json',JSON.stringify({...data,...extra}))
  save({cpu:'x64'})
  assert.throws(()=>inspectDsh(root),/mismatch/)
  save({})
  assert.equal(inspectDsh(root).files.size,7)
  write('dsh-files.sha256',sums+'extra')
  assert.throws(()=>inspectDsh(root),/mismatch/)
  write('dsh-files.sha256',sums)
  const extra = write('node_modules/@deepseek-ai/dsh/unsent-data.txt','test')
  assert.throws(()=>inspectDsh(root),/unexpected/)
  rmSync(extra)
  rmSync(join(root,'LICENSE'))
  assert.throws(()=>inspectDsh(root),/missing/)
})

test('BotGo ZIP bytes, checksums, order, timestamps and executable modes are deterministic', t => {
  const {root,write}=temp(t)
  const files = [['BotGo.command','#!/bin/sh\nexit 0\n',0o755],['app/version.json','{"v":"0.3.0"}\n',0o644],['app/空 格.txt','测试',0o644]]
  const entries = new Map(files.map(([p,data,mode])=>{write(p,data);return[p,{digest:digest(data),mode}]}))
  const one = join(root,'one.zip'), two = join(root,'two.zip')
  const a = makeZip(root,one,entries)
  utimesSync(join(root,'BotGo.command'),1,1)
  const b = makeZip(root,two,new Map([...entries].reverse()))
  assert.deepEqual(a,b)
  const body = readFileSync(one)
  assert.equal(digest(body),a.sha256)
  assert.deepEqual(body,readFileSync(two))
  assert.equal(body.readUInt32LE(body.length-22),0x06054b50)
  let offset = body.readUInt32LE(body.length-6)
  for (const [path, data, mode] of files) {
    assert.equal(body.readUInt32LE(offset),0x02014b50)
    const size=body.readUInt16LE(offset+28), start=body.readUInt32LE(offset+42)
    assert.equal(body.subarray(offset+46,offset+46+size).toString(),bundleName+'/'+path)
    assert.equal(body.readUInt32LE(offset+38)>>>16,0o100000|mode)
    assert.equal(body.readUInt32LE(start),0x04034b50)
    assert.equal(body.readUInt16LE(start+6),0x800)
    assert.equal(body.readUInt32LE(start+10),33<<16)
    const first=start+30+size
    const raw=inflateRawSync(body.subarray(first,first+body.readUInt32LE(start+18)))
    assert.equal(crc32(raw),body.readUInt32LE(start+14))
    assert.equal(raw.toString(),data)
    offset+=46+size
  }
  assert.equal(offset,body.length-22)
  write('app/version.json','tampered')
  assert.throws(()=>makeZip(root,join(root,'bad.zip'),entries),/Unexpected ZIP input/)
})
test('An application link is never dereferenced into a BotGo ZIP', t=>{
  const {root, write}=temp(t)
  const file=write('temporary.txt','fixture')
  const entry='unexpected.txt'
  try { symlinkSync(file,join(root,entry)) }
  catch(error) {
    if (error.code==='EPERM'&&process.platform==='win32') {
      assert.throws(()=>makeZip(root,join(root,'bad.zip'),new Map([['../temporary.txt',{mode:0o644,digest:digest('fixture')}]])),/path/i)
      return
    }
    throw error
  }
  assert.throws(()=>makeZip(root,join(root,'bad.zip'),new Map([[entry,{mode:0o644,digest:digest('fixture')}]])),/Non-local/)
})
