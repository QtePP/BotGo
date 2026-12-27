/** Materialize the reviewed Mac Web profile from a fresh, fully built public checkout.
 * No external links, global installers, profile reads, or post-install scripts. */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { notices } from './botgo-dsh-notices.mjs'

const repo = dirname(dirname(fileURLToPath(import.meta.url)))
const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))
const hash = data => createHash('sha256').update(data).digest('hex')
const fail = message => { throw Error(message) }
const graphFile = join(repo, 'scripts/locks/source-graph.json')
export const pin = json(join(repo, 'scripts/locks/index.json'))
export const lockHash = '202ec7f4364693ea0ca072a6cef8b6a9183c3573094a6724ddd4e5d45212afaf'
const cpu = process.arch
const nativeSystem = '@deepseek-ai/node-addon-system-darwin-' + cpu
const cli = '@deepseek-ai/dsh'
const quietPatches = new Set(['@deepseek-ai/dsh-web-app/cua.patch.yml', '@deepseek-ai/dsh-cua-mcp/cordis.patch.yml'])
// The standalone review profile has no desktop authorization, Office engine or image attachment UI.
const omitOptional = new Set(['@deepseek-ai/dsh-cua-macos', '@deepseek-ai/dsh-cua-windows',
  '@deepseek-ai/libreoffice-kit-darwin-' + cpu, '@img/sharp-darwin-' + cpu, '@img/sharp-libvips-darwin-' + cpu])
const metaName = /^(?:LICENSE|LICENCE|COPYING|NOTICE|COPYRIGHT|THIRD_PARTY_NOTICES)(?:[-_. ].*)?$/i
const devDir = /^(?:__tests__|__fixtures__|__snapshots__|tests?|benchmarks?|examples?|coverage|\.yarn|\.github|\.git|node_modules|\.bin)$/i
const devFile = /(?:\.(?:test|spec)\.[cm]?[jt]sx?|\.tsbuildinfo|\.d\.[cm]?ts|\.map|\.DS_Store|\.npmignore|\.git(?:ignore|modules|attributes)|\.pdb|\.dll|\.exe)$/i
const git = (root,...args) => execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
const isInside = (root,p) => {
  const r=relative(root,p)
  return r!=='' && r!=='..' && !r.startsWith('../') && !isAbsolute(r)
}
const regular = file => {
  const s=lstatSync(file)
  if(!s.isFile() || s.isSymbolicLink()) fail('Not a regular file: '+file)
  return file
}
export function checkSource(root) {
  if(process.platform!=='darwin'||!['arm64','x64'].includes(cpu)) fail('Build on matching macOS hardware')
  if(pin.upstream!=='https://github.com/deepseek-ai/deepseek-harness' ||
    pin.sourceCommit!=='e018ed8b99eca2bef24dcd5299146e4e9ab002c4'||pin.dsh!=='0.4.0-alpha.1') fail('Unexpected DSH release')
  if(hash(readFileSync(graphFile))!==pin.files['source-graph.json']) fail('Workspace graph mismatch')
  if(git(root,'rev-parse','HEAD')!==pin.sourceCommit||git(root,'remote','get-url','origin').replace(/\.git$/,'')!==pin.upstream) fail('Incorrect DSH source')
  if(git(root,'status','--porcelain','--untracked-files=normal')) fail('Use a clean DSH source checkout')
  if(hash(readFileSync(join(root,'pnpm-lock.yaml')))!==lockHash) fail('Upstream lock mismatch')
  if(!read(join(root,'LICENSE')).startsWith('MIT License')) fail('Missing reviewed DSH license')
}

function nativePlatform(pkg) {
  const applicable=(list,target)=>!list || (!list.includes('!'+target) && (!list.some(v=>!v.startsWith('!'))||list.includes(target)))
  return applicable(pkg.os,process.platform)&&applicable(pkg.cpu,cpu)
}
function installed(root,path,name) {
  if(!/^(@[A-Za-z0-9_.-]+\/)?[A-Za-z0-9_.-]+$/.test(name)||name.split('/').some(v=>v==='..'||v==='.'))fail('Invalid module name')
  for(let p=path;isInside(root,p)||root===p;p=dirname(p)){
    const file=join(p,'node_modules',name,'package.json')
    if(existsSync(file))return dirname(realpathSync(file))
  }
}

// Follow actual pnpm installation edges. A dependency used in two versions is
// nested only where required, so all published paths are ordinary directories.
function collect(root) {
  const work=new Map(), dirs=new Map(), versions=new Map()
  const records={...json(graphFile).sources,[nativeSystem]:{path:'native/system/packages/darwin-'+cpu,version:'0.1.2'}}
  for(const [name,entry] of Object.entries(records).sort(([a],[b])=>a<b?-1:a>b?1:0)){
    const dir=realpathSync(join(root,entry.path))
    if(!isInside(root,dir))fail('Workspace external to source')
    const m=json(regular(join(dir,'package.json')))
    if(m.name!==name||m.version!==entry.version)fail('Wrong workspace '+name)
    if(!nativePlatform(m))continue
    work.set(name,{dir,m,workspace:true,edges:new Map()})
  }
  function visit(entry) {
    const {dir,m}=entry
    if(dirs.has(dir))return
    dirs.set(dir,entry)
    const req={...m.peerDependencies,...m.dependencies,...m.optionalDependencies}
    for(const [name,range] of Object.entries(req).sort(([a],[b])=>a<b?-1:a>b?1:0)){
      const optional=m.optionalDependencies?.[name]!==undefined || (m.peerDependenciesMeta?.[name]?.optional&&!m.dependencies?.[name])
      if(optional&&omitOptional.has(name))continue
      let to=work.get(name)
      if(!to){
        if(range.startsWith('workspace:')){
          if(optional)continue
          fail('Missing workspace '+name+' from '+m.name)
        }
        const resolved=installed(root,dir,name)
        if(!resolved && optional)continue
        if(!resolved||!isInside(join(root,'node_modules/.pnpm'),resolved))fail('Unresolved or external module '+name+' from '+m.name)
        const p=json(regular(join(resolved,'package.json')))
        if(!nativePlatform(p)&&optional)continue
        if(p.name!==name||!nativePlatform(p))fail('Invalid installed package '+name)
        to=dirs.get(resolved)??{dir:resolved,m:p,workspace:false,edges:new Map(),uses:0}
        to.uses++
        if(!versions.has(name))versions.set(name,new Set())
        versions.get(name).add(to)
      }
      entry.edges.set(name,to)
      visit(to)
    }
  }
  for(const entry of work.values())visit(entry)
  const top=new Map(work)
  for(const [name,pool] of versions){
    top.set(name,[...pool].sort((a,b)=>b.uses-a.uses||(a.dir<b.dir?-1:1))[0])
  }
  return top
}

function copyContents(from,to,files,rel='') {
  for(const item of readdirSync(from,{withFileTypes:true})){
    const name=item.name
    const part=rel?rel+'/'+name:name
    if(files&&!rel&&!files.has(name)&&!metaName.test(name)&&!/^README(?:\.zh)?\.md$/i.test(name))continue
    if((!rel&&name==='package.json')||devDir.test(name)||devFile.test(name))continue
    if(/^prebuilds\/(?!darwin-)/.test(part)||/\/prebuilds\/(?!darwin-)/.test(part))continue
    if(/(^|\/)prebuilds\/darwin-/.test(part)&&!part.includes('prebuilds/darwin-'+cpu))continue
    if(/^dist\/preview(?:\.html|\/|$)/.test(part)||/^third_party\/conpty(\/|$)/.test(part))continue
    if(/^(?:\.env(?:\..*)?|\.npmrc|\.pnpmfile\.cjs|\.netrc|\.ssh)$/i.test(name)||item.isSymbolicLink())fail('Unexpected file '+part)
    const source=join(from,name), target=join(to,name)
    if(item.isDirectory())copyContents(source,target,files,part)
    else if(item.isFile()){
      mkdirSync(to,{recursive:true})
      copyFileSync(source,target)
    }else fail('Non-file asset '+part)
  }
}

function licenseFor(root,path,entry,noticeDir) {
  const {name,license,author}=entry.m
  if(!license||license==='UNLICENSED')fail('No redistributable license: '+name)
  const local=readdirSync(path).filter(n=>metaName.test(n)&&lstatSync(join(path,n)).isFile()).sort()
  if(local.length && local.some(n=>/^(?:licen[sc]e|copying)/i.test(n)))return {files:local}
  const extra=notices.find(n=>n.packages.includes(name))
  let content,origin
  if(extra){
    content=read(regular(join(noticeDir,extra.sha256)))
    if(hash(content)!==extra.sha256)fail('License checksum mismatch: '+name)
    origin=extra.url
  }else if(entry.workspace&&license==='MIT'){
    content=read(join(root,'LICENSE'));origin=pin.upstream+'/blob/'+pin.sourceCommit+'/LICENSE'
  }else if(entry.workspace&&name==='@deepseek-ai/node-addon-system'&&license==='BSD-3-Clause'){
    content=read(join(root,'native/system/LICENSE'));origin=pin.upstream+'/blob/'+pin.sourceCommit+'/native/system/LICENSE'
  }else if(name==='data-uri-to-buffer'){
    const body=read(join(path,'README.md'))
    content=body.slice(body.indexOf('Copyright (c)'),body.lastIndexOf('SOFTWARE.')+9)
    if(!content.includes('Permission is hereby granted'))fail('No MIT notice in README')
    origin='package README.md'
  }else if(['brotli','dfa','fontkit'].includes(name)&&license==='MIT'&&/Devon Govett/.test(String(author))){
    const template=read(join(root,'LICENSE'))
    content=template.replace('Copyright (c) 2026 DeepSeek','Copyright (c) Devon Govett')
    origin='Standard MIT text with author from package.json; package README declares MIT'
  }else fail('Missing copyright notice: '+name)
  writeFileSync(join(path,'BOTGO-LICENSE.txt'),content)
  return {files:[...local,'BOTGO-LICENSE.txt'],supplement:origin}
}

function materialize(root,staging,noticeDir) {
  const packages=[],top=collect(root)
  const modules=join(staging,'node_modules')
  const normalized=new Set()
  const place=(entry,path,ancestors)=>{
    const {m,dir,workspace,edges}=entry,location=relative(staging,path)
    if(normalized.has(location.toLowerCase()))fail('Duplicate package '+location)
    normalized.add(location.toLowerCase())
    const roots=workspace?new Set(m.files.filter(s=>!s.startsWith('!')).map(s=>s.split('/')[0])):null
    if(workspace){roots.delete('src');roots.delete('native');roots.delete('node_modules')}
    mkdirSync(path,{recursive:true})
    copyContents(dir,path,roots)
    const pkg=structuredClone(m)
    if(workspace){
      for(const k of ['devDependencies','scripts','publishConfig'])delete pkg[k]
      for(const k of ['dependencies','peerDependencies','optionalDependencies']){
        for(const [name,range] of Object.entries(pkg[k]||{})){
          if(!edges.has(name)&&k==='optionalDependencies'){delete pkg[k][name];continue}
          if(range.startsWith('workspace:'))pkg[k][name]=edges.get(name).m.version
        }
      }
      for(const patch of quietPatches){
        if(patch.startsWith(m.name+'/'))writeFileSync(regular(join(path,basename(patch))),'[]\n')
      }
      writeFileSync(join(path,'package.json'),JSON.stringify(pkg,null,2)+'\n')
      const verify=v=>{
        if(typeof v==='string'&&!v.includes('*')&&!/\.d\.[cm]?ts$/.test(v))regular(join(path,v))
        else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))if(k!=='types')verify(x)
      }
      for(const field of [pkg.main,pkg.module,pkg.bin,pkg.exports,pkg.dsh?.bundle?.patch])verify(field)
    }else copyFileSync(join(dir,'package.json'),join(path,'package.json'))
    const source=workspace?pin.upstream+'/tree/'+pin.sourceCommit+'/'+relative(root,dir):
      'https://registry.npmjs.org/'+m.name+'/-/'+basename(m.name)+'-'+m.version+'.tgz'
    packages.push({name:m.name,version:m.version,location,license:m.license,source,workspace,...licenseFor(root,path,entry,noticeDir)})
    const children=new Map([...edges].filter(([name,d])=>ancestors.get(name)!==d))
    if(children.size){
      const scope=new Map([...ancestors,...children])
      for(const [name,d] of children)place(d,join(path,'node_modules',name),scope)
    }
  }
  for(const [name,entry] of top)place(entry,join(modules,name),top)
  for(const file of ['LICENSE','THIRD_PARTY_NOTICES.md'])copyFileSync(join(root,file),join(staging,file))
  packages.sort((a,b)=>a.location<b.location?-1:a.location>b.location?1:0)
  writeFileSync(join(staging,'dsh-licenses.json'),JSON.stringify({packages},null,2)+'\n')
  for(const rec of packages){
    const m=json(join(staging,rec.location,'package.json'))
    for(const dep of [...Object.keys(m.dependencies||{}),...(m.dsh?.client?.inject||[])]){
      if(!m.optionalDependencies?.[dep]&&!installed(staging,join(staging,rec.location),dep))fail('Staged dependency missing: '+m.name+' -> '+dep)
    }
  }
  return packages
}

// Vite puts its development path in inspector comments. Only normalize those comments.
function normalizeInspector(staging,root) {
  const base=join(staging,'node_modules/@deepseek-ai/dsh-experimental-inspector/lib/devtools')
  const manifest=join(base,'resource-manifest.json'),index=json(regular(manifest))
  let changed=0
  for(const item of index.files) {
    const file=join(base,item.path),bytes=readFileSync(regular(file))
    if(!isInside(base,file)||item.bytes!==bytes.length||item.sha256!==hash(bytes))fail('Invalid inspector resource')
    if(!item.path.endsWith('.js'))continue
    const result=Buffer.from(bytes.toString().replace(/^[ \t]*\/\/#region [^\r\n]*$/gm,line=>line.replaceAll(root,'.')))
    if(!result.equals(bytes)){
      writeFileSync(file,result);item.sha256=hash(result);item.bytes=result.length;changed++
    }
  }
  writeFileSync(manifest,JSON.stringify(index,null,2)+'\n')
  return changed
}

export function stage(source,output,noticesRoot) {
  const root=realpathSync(source),target=resolve(output)
  checkSource(root)
  if(existsSync(target)||isInside(root,target))fail('Choose a new path outside the DSH checkout')
  mkdirSync(dirname(target),{recursive:true})
  const staging=mkdtempSync(join(dirname(target),'.botgo-dsh-'))
  try{
    const list=materialize(root,staging,noticesRoot)
    const scrubbedFiles=normalizeInspector(staging,root)
    const modules=join(staging,'node_modules')
    for(const asset of [cli+'/lib/bin.js',cli+'/docs/architecture.md',nativeSystem+'/bin/system.node',
      '@deepseek-ai/dsh-web-frontend/dist/index.html','@deepseek-ai/dsh-web-app/cordis.patch.yml',
      '@deepseek-ai/dsh-client-ui-workspace/lib/client.js','@deepseek-ai/dsh-session-persistence-sqlite/lib/worker.cjs'])regular(join(modules,asset))
    const sums=[],seen=new Set()
    let bytes=0
    for(const rel of readdirSync(staging,{recursive:true}).sort()){
      if(/[\0\r\n\\]/.test(rel)||seen.has(rel.toLowerCase()))fail('Invalid or ambiguous path: '+rel)
      seen.add(rel.toLowerCase())
      const file=join(staging,rel),st=lstatSync(file)
      if(st.isDirectory())continue
      if(!st.isFile()||st.nlink!==1)fail('Linked asset: '+rel)
      const body=readFileSync(file)
      if(body.includes(root)||body.includes(pathToFileURL(root).href)||body.includes(repo))fail('Build path in '+rel)
      sums.push(hash(body)+'  '+rel+'\n')
      bytes+=body.length
    }
    const files=sums.join('')
    const report={platform:'darwin',cpu,dsh:pin.dsh,sourceCommit:pin.sourceCommit,pnpmLockSha256:lockHash,
      workspacePackages:list.filter(e=>e.workspace).length,externalPackages:list.filter(e=>!e.workspace).length,
      disabledPatches:[...quietPatches],omittedOptional:[...omitOptional],scrubbedFiles,
      files:sums.length,bytes,fileListSha256:hash(files)}
    writeFileSync(join(staging,'dsh-files.sha256'),files)
    writeFileSync(join(staging,'dsh-runtime.json'),JSON.stringify(report,null,2)+'\n')
    if(existsSync(target))fail('Destination changed')
    renameSync(staging,target)
    return report
  }catch(e){
    rmSync(staging,{recursive:true,force:true})
    throw e
  }
}
if(import.meta.main){
  const [source,output,noticesRoot]=process.argv.slice(2)
  if(!source||!output||!noticesRoot)fail('Usage: node scripts/botgo-dsh-stage.mjs <official-checkout> <new-output> <license-cache>')
  console.log(JSON.stringify(stage(source,output,noticesRoot),null,2))
}
