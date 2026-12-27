/**
 * Rebuild the Mac dependency tree from the upstream commit locked by BotGo.
 * Never reads a user profile, app bundle, shared store or existing DSH checkout.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { checkSource, lockHash, pin, stage } from './botgo-dsh-stage.mjs'
import { notices } from './botgo-dsh-notices.mjs'

const pnpm = {
  url: 'https://registry.npmjs.org/pnpm/-/pnpm-11.21.0.tgz',
  hash: 'UhcFvOaJkk6scvWjWHEi82JonvZXHlW6gAdv1jfBETLs/62ib61Op5xIW/3b/T1aKlsFgFp36JPeceyKbMo7sQ==',
}
const hash = buf => createHash('sha256').update(buf).digest('hex')
const defaultPath = resolve(import.meta.dirname,'../dist/dsh-mac')
const fail = msg => { throw Error(msg) }
const read = file => readFileSync(file,'utf8')

/** Validate a detached tree after a move without loading application modules. */
export function verifyRuntime(dir) {
  const root=resolve(dir)
  if(lstatSync(root).isSymbolicLink() || !lstatSync(root).isDirectory())fail('Invalid runtime root')
  const files=new Set()
  const walk=folder=>{
    for(const item of readdirSync(join(root,folder),{withFileTypes:true})){
      const rel=join(folder,item.name)
      if(item.isDirectory())walk(rel)
      else if(item.isFile()&&!item.isSymbolicLink()&&lstatSync(join(root,rel)).nlink===1) files.add(rel)
      else fail('Non-regular deployment path: '+rel)
    }
  }
  walk('')
  const expected=['dsh-licenses.json','LICENSE','THIRD_PARTY_NOTICES.md',
    'node_modules/@deepseek-ai/dsh/lib/bin.js','node_modules/@deepseek-ai/dsh-web-frontend/dist/index.html',
    'node_modules/@deepseek-ai/dsh-session-persistence-sqlite/lib/worker.cjs']
  for(const file of expected)if(!files.has(file))fail('Missing required runtime file: '+file)
  for(const file of ['dsh-files.sha256','dsh-runtime.json'])if(!files.delete(file))fail('Incomplete DSH manifest')
  const runtime=JSON.parse(read(join(root,'dsh-runtime.json')))
  const checksums=read(join(root,'dsh-files.sha256'))
  if(runtime.sourceCommit!==pin.sourceCommit||runtime.dsh!==pin.dsh||runtime.pnpmLockSha256!==lockHash||
    runtime.platform!=='darwin'||runtime.cpu!==process.arch||runtime.fileListSha256!==hash(checksums)||
    runtime.files!==files.size)fail('Unexpected runtime release, platform or inventory')
  let bytes=0
  for(const line of checksums.trimEnd().split('\n')){
    const m=/^([a-f0-9]{64})  (.+)$/.exec(line)
    if(!m||!files.delete(m[2]))fail('Untracked path, duplicate or malformed manifest')
    const content=readFileSync(join(root,m[2]))
    if(hash(content)!==m[1])fail('Content mismatch: '+m[2])
    bytes+=content.length
  }
  if(files.size||bytes!==runtime.bytes)fail('Incomplete file list')
  const {packages}=JSON.parse(read(join(root,'dsh-licenses.json')))
  if(!Array.isArray(packages)||packages.filter(p=>p.workspace).length!==runtime.workspacePackages||
    packages.filter(p=>!p.workspace).length!==runtime.externalPackages)fail('License inventory mismatch')
  for(const p of packages){
    if(!/^node_modules\/[a-zA-Z0-9_.@/-]+$/.test(p.location)||p.location.split('/').some(s=>!s||s==='.'||s==='..')||
      !p.files?.length)fail('Invalid license record')
    const pkg=JSON.parse(read(join(root,p.location,'package.json')))
    if(pkg.name!==p.name||pkg.version!==p.version||pkg.license!==p.license)fail('Manifest does not match license inventory')
    for(const f of p.files)if(f.includes('/')||f==='..'||!lstatSync(join(root,p.location,f)).isFile())fail('Missing notice file')
  }
  for(const patch of ['@deepseek-ai/dsh-web-app/cua.patch.yml','@deepseek-ai/dsh-cua-mcp/cordis.patch.yml']){
    if(read(join(root,'node_modules',patch))!=='[]\n')fail('Unexpected desktop control activation')
  }
  return runtime
}

async function download(url,to,expected,algo='sha256',encoding='hex') {
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(120000)})
  if(!r.ok)fail('Unable to retrieve '+url+' ('+r.status+')')
  const bytes=Buffer.from(await r.arrayBuffer())
  if(createHash(algo).update(bytes).digest(encoding)!==expected)fail('Content checksum mismatch for '+url)
  writeFileSync(to,bytes,{flag:'wx',mode:0o600})
}

async function build(work,out) {
  const folder=n=>join(work,n)
  for(const name of ['upstream','tools','pnpm','home','notices','tmp']) mkdirSync(folder(name),{mode:0o700})
  const source=folder('upstream')
  const env={
    PATH:[folder('tools'),dirname(process.execPath),'/usr/bin','/bin','/usr/sbin','/sbin'].join(':'),
    HOME:folder('home'),TMPDIR:folder('tmp'),XDG_CACHE_HOME:folder('home/cache'),
    XDG_CONFIG_HOME:folder('home/config'),XDG_DATA_HOME:folder('home/data'),
    CI:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',PNPM_CONFIG_PM_ON_FAIL:'ignore',
  }
  function run(name,args,cwd=source) { execFileSync(name,args,{env,cwd,stdio:'inherit'}) }
  if(process.platform!=='darwin'||!['arm64','x64'].includes(process.arch))fail('Requires a matching Mac build host')
  if(!existsSync(resolve(dirname(process.execPath),'../include/node/node_api.h')))fail('Node development headers are required')
  if(pin.upstream!=='https://github.com/deepseek-ai/deepseek-harness'||pin.sourceCommit!=='e018ed8b99eca2bef24dcd5299146e4e9ab002c4')fail('Unexpected upstream URL or revision')
  run('git',['init','-q'])
  run('git',['remote','add','origin',pin.upstream+'.git'])
  run('git',['-c','credential.helper=','fetch','--no-tags','--depth=1','origin',pin.sourceCommit])
  run('git',['checkout','-q','--detach','FETCH_HEAD'])
  checkSource(source)
  for(const notice of notices){
    if(!/^https:\/\/raw\.githubusercontent\.com\/[-A-Za-z0-9.]+\/[-A-Za-z0-9.]+\/[a-f0-9]{40}\/[A-Za-z0-9./_-]+$/.test(notice.url)||!/^[a-f0-9]{64}$/.test(notice.sha256))fail('Unpinned license source')
    await download(notice.url,join(folder('notices'),notice.sha256),notice.sha256)
  }
  await download(pnpm.url,folder('pnpm.tgz'),pnpm.hash,'sha512','base64')
  run('tar',['-xzf',folder('pnpm.tgz'),'-C',folder('pnpm'),'--strip-components=1'])
  const manager=folder('pnpm/bin/pnpm.mjs')
  chmodSync(manager,0o700)
  symlinkSync(manager,folder('tools/pnpm'))
  run('pnpm',['install','--ignore-scripts','--frozen-lockfile','--registry=https://registry.npmjs.org/',
    '--store-dir='+folder('store')])
  run('pnpm',['run','build:artifacts','--stage-dsh-docs'])
  run('pnpm',['run','build:check'])
  stage(source,out,folder('notices'))
  return verifyRuntime(out)
}

async function main(){
  const {values:{out=defaultPath,work,verify,help}}=parseArgs({options:{
    out:{type:'string'},work:{type:'string'},verify:{type:'boolean'},help:{type:'boolean'}
  }})
  if(help){
    console.log('node scripts/botgo-dsh-build.mjs [--out NEW-DIR] [--work NEW-BUILD-DIR] | --verify [--out DIR]')
    return
  }
  if(verify){
    if(work)fail('Cannot create a work folder when verifying')
    console.log(JSON.stringify(verifyRuntime(out),null,2))
    return
  }
  if(existsSync(out))fail('Existing runtime retained. Pass --verify or use --out with a new directory.')
  const scratch=work?resolve(work):mkdtempSync(join(tmpdir(),'botgo-dsh-'))
  if(work)mkdirSync(scratch,{mode:0o700})
  try{
    const actual=realpathSync(scratch)
    if(resolve(out)===actual||resolve(out).startsWith(actual+'/'))fail('Output cannot be within build scratch')
    console.log(JSON.stringify(await build(actual,resolve(out)),null,2))
  }finally{
    if(!work)rmSync(scratch,{recursive:true,force:true})
  }
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)await main()
