/**
 * Inventory the original BotGo host and Web plugins without starting DSH, a browser,
 * a device or a listener. The optional, explicitly supplied public build is used
 * only for its official, non-evaluating profile composer and tool definitions.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { runInNewContext } from 'node:vm'
import { legacyRuntime } from './botgo-package.mjs'

const repo = dirname(dirname(fileURLToPath(import.meta.url)))
export const base = '397510197e5830890ae000da11d6a9fa12f3b302'
const upstreamCommit = 'e018ed8b99eca2bef24dcd5299146e4e9ab002c4'
const locks = 'scripts/locks/'
const catalog = 'docs/botgo-plugins.json'
const get = (name, dir = repo) => readFileSync(join(dir, name), 'utf8')
const json = (name, dir) => JSON.parse(get(name, dir))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const digest = (name, dir = repo) => sha(readFileSync(join(dir, name)))
const sort = arr => [...arr].sort()
const rows = val => Object.keys(val).sort().map(k => [k, val[k]])
const file = (name, dir = repo) => lstatSync(join(dir, name), { throwIfNoEntry: false })?.isFile() === true
const pages = ['agent', 'overview', 'todos', 'portals', 'studio', 'cases', 'ops', 'hilog']
const tools = ['inspect', 'increment', 'report', 'handoff', 'portal', 'portal_native_read'].map(k => 'paymentgo_' + k)
const webStep = 'botgo_browser_step'
const wire = 'botgo/dsh/host.patch.yml'
const routes = ['state', 'reserve-reply', 'save', 'trace', 'scope', 'connectors'].map(k => '/api/paymentgo/' + k)
const plugins = ['desk', 'connectors', 'hilog']
const overlays = ['browse.overlay.yml', 'review.patch.yml', 'plugins/hilog/overlay.yml', 'rehearsal/cordis.patch.yml']
const expectedModules = ['cases', 'designer', 'devices', 'experience', 'native-portal', 'ops', 'portals',
  'relay', 'relay-rules', 'studio', 'team', 'transfer', 'workspace']
const connectors = { auth: 'local', chat: 'rehearsal', devops: 'rehearsal', model: 'rehearsal',
  device: 'unavailable', knowledge: 'local', portal: 'rehearsal' }

function readBaseline(f) {
  return execFileSync('git', ['show', base + ':' + f], {cwd: repo, encoding:'utf8', stdio:['ignore','pipe','pipe']})
}

export function profileContract(read = get) {
  const launch = read('runtime/launch.mjs')
  const overlay = overlays.map(p => read('runtime/' + p))
  const disabled = overlay.map(s => [...s.matchAll(/- id: ([\w-]+)\s+disabled: true\b/g)].map(m => m[1]))
  const inserted = overlay.flatMap(s => [...s.matchAll(/^    - id: ([\w-]+)\r?\n      name: '([^']+)'/gm)].map(m => [m[1],m[2]]))
  const allowed = overlay.at(-1).match(/allow:\s*\[([^\]]+)\]/)?.[1].split(/,\s*/)
  const manifests = plugins.map(p => jsonFields(JSON.parse(read('runtime/plugins/' + p + '/package.json'))))
  const launchArgs = launch.match(/process\.argv\s*=\s*\[([^\]]+)\]/)?.[1] || ''
  assert(launchArgs.includes("'web'") && launchArgs.includes("'--no-open'"), 'review must launch the pinned Web profile')
  const order = ["'browse.overlay.yml'", "'review.patch.yml'", '...optional', "'cordis.patch.yml'"].map(k => launchArgs.indexOf(k))
  assert(order.every((n,i) => n >= 0 && (!i || n > order[i-1])), 'overlay order changed')
  assert(launch.includes("join(hilog,'overlay.yml')") && launch.includes("['desk','hilog','connectors']:['desk','connectors']"))
  assert(launch.includes("Symbol.for('paymentgo.portal.read')"))
  assert.deepEqual(allowed, tools, 'native tool allow-list changed')
  assert(disabled[1].includes('session-persistence-jsonl') && disabled[1].includes('ui-sidebar-browser'))
  assert(disabled[3].includes('ui-cua') && disabled[3].includes('cua-runtime'))
  assert.deepEqual(inserted, [['session-persistence-sqlite','@deepseek-ai/dsh-session-persistence-sqlite'],
    ['paymentgo','@paymentgo/desk'],['paymentgo-connectors','@paymentgo/connectors'],
    ['niika-hilog','@paymentgo/hilog'],['paymentgo-rehearsal','./index.mjs']])
  const stage = read('scripts/stage-dsh.mjs')
  const withheld = ['@deepseek-ai/dsh-web-app/cua.patch.yml','@deepseek-ai/dsh-cua-mcp/cordis.patch.yml']
  assert(withheld.every(k => stage.includes(k)) && stage.includes('dsh-app-cast'))
  return {overlays, disabled, inserted, allowed, manifests, withheld}
}

function jsonFields(m) {
  return {name:m.name, version:m.version, main:m.main, web:m.dsh?.client?.platform || null,
    client:m.exports['./client'] || null}
}

/** Parse the *pinned* Python allow-list, fail closed on policy-format changes. */
export function declaredRuntime(read = get) {
  const python = read('scripts/verify.py')
  const fixed = python.match(/^REQUIRED\s*=\s*\{([^}]+)\}/m)
  const generated = python.match(/\{"plugins\/" \+ plugin \+ "\/" \+ name for plugin in \(([^)]+)\)\s+for name in \(([^)]+)\)\}/)
  assert(fixed && generated && read('scripts/uat_package.py').includes('for name in checks.REQUIRED'), 'review Python overlay/installer policy')
  const strings = s => [...s.matchAll(/"([^"]+)"/g)].map(m => m[1])
  const paths = strings(fixed[1])
  for (const name of strings(generated[1])) for (const f of strings(generated[2])) paths.push('plugins/'+name+'/'+f)
  assert.equal(new Set(paths).size, paths.length)
  return sort(paths.map(p => 'runtime/' + p))
}

function sourceContracts() {
  const policy=profileContract(), files=declaredRuntime()
  assert.deepEqual(sort(legacyRuntime),files,'Mac and Windows packaging manifests have diverged')
  const git = existsSync(join(repo,'.git'))
  if (git) {
    assert.deepEqual(policy, profileContract(readBaseline), 'profile or plugin enablement changed from base')
    assert.deepEqual(files, declaredRuntime(readBaseline), 'runtime installation manifest changed from base')
    const tree=execFileSync('git',['ls-tree','-r','--name-only',base,'runtime'],{cwd:repo,encoding:'utf8'})
    assert.deepEqual(files,sort(tree.trim().split('\n')), 'baseline runtime files are missing from installation manifest')
  }
  assert.equal(files.length,24)
  for (const p of files) assert(file(p),'missing runtime file '+p)
  for (const m of policy.manifests) assert(m.version==='0.2.1' && m.main==='./index.js' &&
    (m.name==='@paymentgo/connectors'?m.web===null&&m.client===null:m.web==='web'&&m.client==='./client.js'), m.name)
  const imports=new Set()
  function visit(path) {
    if(imports.has(path))return
    imports.add(path)
    for(const [,item] of readFileSync(path,'utf8').matchAll(/^import\s[^\n]*?\bfrom\s*['"](\.[^'"]+\.(?:js|mjs|ts))['"]/gm)) {
      const target=resolve(dirname(path),item)
      assert(target.startsWith(repo+'/') || target.startsWith(repo+'\\'))
      visit(target)
    }
  }
  visit(join(repo,'ui/client.mjs'))
  for(const k of expectedModules)assert(imports.has(join(repo,'modules/'+k+'.mjs')),'missing UI import '+k)
  assert.deepEqual(get(wire).match(/allow:\s*\[([^\]]+)\]/)?.[1].split(/,\s*/), [...tools,webStep])
  const child=get('botgo/dsh/child.mjs')
  const sequence=child.match(/const patches\s*=\s*\[([^\]]+)\]/)?.[1]||''
  const points=["'browse.overlay.yml'","'review.patch.yml'","'plugins/hilog/overlay.yml'","'rehearsal/cordis.patch.yml'","'wire/host.patch.yml'"].map(s=>sequence.indexOf(s))
  assert(points.every((v,i)=>v>=0&&(!i||v>points[i-1])),'BotGo Web overlay order changed')
  assert(child.includes("Symbol.for('botgo.web.host')")&&child.includes("Symbol.for('paymentgo.portal.read')"))
  return {policy,files,git}
}

function protectedLocks() {
  assert.equal(digest(locks+'index.json'),'353ce05131e72f21abc4f3aae9dbbb9d80e2f03bc2876390d066fb851f2f368c')
  const index=json(locks+'index.json')
  assert.equal(index.sourceCommit, upstreamCommit)
  for(const [name,want] of rows(index.files)) assert.equal(digest(locks+name),want,name)
  const graph=json(locks+'source-graph.json')
  const external=new Map()
  for (const arch of ['arm64','x64']) {
    const locked=json(locks+'external-'+arch+'.json')
    assert(locked.cpu===arch && locked.platform==='win32')
    for(const [path,p] of rows(locked.packages)){
      const id=path+'@'+p.version
      const row=external.get(id) || {path,name:p.name,version:p.version,arch:[],
        type:Object.hasOwn(graph.external,p.name)?'direct':'transitive'}
      row.arch.push(arch)
      external.set(id,row)
    }
  }
  return {index,graph,external:rows(Object.fromEntries(external)).map(([,v])=>v)}
}

/** Host harness: real plugin implementation, fake Cordis lifetimes, no HTTP listener. */
function contextProbe() {
  const registrations = new Map(), release = []
  function register(k,v){
    assert(!registrations.has(k),'duplicate registration '+k)
    registrations.set(k,v)
    const remove=()=>registrations.delete(k)
    release.push(remove)
    return remove
  }
  return {
    registrations,
    ctx:{
      effect(fn){const outcome=fn();if(typeof outcome==='function')release.push(outcome);else if(outcome)release.push(...outcome)},
      provide:register,
      on(k,fn){return register('hook:'+k+':'+registrations.size,fn)},
      webServer:{getOrigin:()=> 'http://127.0.0.1:1',register:r=>register(r.path,r)},
      llm:{registerAdapter:([name],a)=>register(name,a)},
      tools:{register:t=>register('tool:'+t.name,t),guard:f=>register('guard',f)},
      approval:{request(){throw Error('unexpected approval request')}},
    },
    dispose(){while(release.length)release.pop()();assert.equal(registrations.size,0)},
  }
}

/** Exercise both shipped browser bundles in a fresh context without DOM, network, files or account. */
export function clientSlots(code) {
  let registration
  const slots=[], releases=[], events=new Set()
  const window={__paymentGoAccountRequired:true,__ModuleLoader__:{load(m){assert(!registration);registration=m}}}
  const document={documentElement:{dataset:{}},head:{append(){}},createElement:()=>({remove(){}}),
    addEventListener:k=>events.add(k),removeEventListener:k=>events.delete(k)}
  runInNewContext(code,{window,document,setTimeout:()=>1,clearTimeout(){},TextEncoder,TextDecoder,
    URL,URLSearchParams,structuredClone},{timeout:4000})
  const plugin=registration.factory(name=>{assert.equal(name,'react');return {createElement(){}}})
  plugin.apply({
    slots:{
      register(options,component){
        assert.equal(typeof component,'function')
        slots.push({slot:options.name,id:options.id??options.key,...(options.label?{label:options.label}:{})})
      },
      inject(slot,register){register()},
    },
    effect:start=>releases.push(start()),
  })
  while(releases.length)releases.pop()()
  assert.equal(events.size,0,'leaked global UI listener')
  assert(!document.documentElement.dataset.pgdesk,'desk marker not cleared')
  return {package:registration.id,slots}
}

export function checkSlots(bundles) {
  for (const slot of ['main','sidebar.panellist']){
    const names=bundles.flatMap(b=>b.slots.filter(v=>v.slot===slot).map(v=>v.id))
    for (const p of pages) assert.equal(names.filter(n=>n==='pg-'+p).length,1,'missing/duplicate '+p+' '+slot)
  }
}

async function sample(root) {
  const {ctx,registrations,dispose}=contextProbe()
  const load=p=>import(pathToFileURL(join(repo,p)).href)
  process.env.PG_REVIEW_ROOT=root
  process.env.DSH_HOME=join(root,'dsh')
  mkdirSync(process.env.DSH_HOME)
  mkdirSync(join(root,'workspace'))
  try {
    for(const name of plugins)(await load('runtime/plugins/'+name+'/index.js')).apply(ctx)
    const service=registrations.get('paymentgoConnectors')
    const foundRoutes=[...registrations.keys()].filter(k=>k.startsWith('/api/'))
    for(const route of routes)assert.equal(registrations.get(route)?.auth,'required',route)
    const rows=service.list().rows.map(({id,mode,available,provider})=>({id,mode,available,provider}))
    assert.deepEqual(Object.fromEntries(rows.map(r=>[r.id,r.mode])),connectors)
    for (const r of rows){
      assert.equal(r.available,r.mode!=='unavailable')
      if(r.mode==='rehearsal')assert.equal(service.preview(r.id).synthetic,true)
    }
    const niika=await load('components/niika/packages/agent-runtime/index.mjs')
    niika.apply(ctx)
    const logs=registrations.get('niikaLogs')
    const sample='09-03 10:15:00.000 42 51 I A0001/Demo: started'
    assert.equal(logs.query(sample).total,1)
    const ui=['desk','hilog'].map(k=>clientSlots(get('runtime/plugins/'+k+'/client.js')))
    checkSlots(ui)
    dispose()
    assert.throws(()=>service.list())
    assert.throws(()=>logs.query(sample))
    return {ui,routes:foundRoutes,connectors:rows}
  } finally {dispose()}
}

/** Read public static bundle manifests via the pinned, non-evaluating Cordis patch composer. */
async function composeSource(dir, locked) {
  assert.equal(digest('pnpm-lock.yaml',dir),json(locks+'external-x64.json').sha256.pnpmLock,'wrong DSH lock')
  if (existsSync(join(dir,'.git'))) {
    const id = execFileSync('git',['rev-parse','HEAD'],{cwd:dir,encoding:'utf8'}).trim()
    assert.equal(id,upstreamCommit,'unexpected public DSH revision')
  }
  const source=[]
  const map = new Map()
  for(const [name,entry] of rows(locked.graph.sources)){
    const m=json(entry.path+'/package.json',dir)
    assert.equal(m.name,name,entry.path)
    assert.equal(m.version,entry.version,name)
    const info={name,version:m.version,source:entry.path,
      entry:m.main || (typeof m.exports?.['.']==='string' ? m.exports['.'] : m.exports?.['.']?.default) || null,
      declarations:sort(Object.keys(m.dsh || {})),license:m.license || null}
    source.push(info)
    map.set(name,info)
  }
  const esm = name=>pathToFileURL(join(dir,map.get(name).source,map.get(name).entry)).href
  const {composeEntries,loadOverlayPatches}=await import(esm('@deepseek-ai/dsh-app-boot'))
  const core = ['base','web-app'].flatMap(name=>{
    const bundle='packages/bundle/'+name
    return [json(bundle+'/package.json',dir).dsh.bundle.patch].flat().map(f=>join(dir,bundle,f))
  })
  const overlaysAt=overlays.map(f=>join(repo,'runtime',f))
  const runtime='dist/dsh-mac'
  const mac=existsSync(join(repo,runtime,'dsh-runtime.json'))
  const staged=mac?['base','web-app'].flatMap(n=>{
    const pkg=join(repo,runtime,'node_modules/@deepseek-ai/dsh-'+n)
    const m=json('package.json',pkg)
    assert.equal(m.version,locked.index.dsh)
    return [m.dsh.bundle.patch].flat().map(f=>join(pkg,f))
  }):core.filter(f=>!f.endsWith('/cua.patch.yml'))
  if(mac)assert.equal(json(runtime+'/dsh-runtime.json').sourceCommit,upstreamCommit)
  const modes={
    defaultWeb:core,
    review:[...core,...overlaysAt],
    minimalReview:[...core,...overlaysAt.filter(f=>!f.endsWith('/hilog/overlay.yml'))],
    stagedWindows:[...core.filter(f=>!f.endsWith('/cua.patch.yml')),...overlaysAt],
    botgoWeb:[...staged,...overlaysAt,join(repo,wire)],
  }
  const counts={},profiles=new Map(),diagnostics={}
  for (const [name,paths] of Object.entries(modes)){
    const warnings=[]
    const patches=paths.map(path=>loadOverlayPatches('botgo-inventory',path))
    const roots=composeEntries(patches,m=>warnings.push(m))
    const list=flattenEntries(roots)
    if(name==='stagedWindows'||name==='botgoWeb'){
      assert.deepEqual(sort(warnings),['patch: entry "cua-runtime" not found','patch: entry "ui-cua" not found'])
      diagnostics[name]=warnings
    }else assert.deepEqual(warnings,[],name)
    assert.equal(new Set(list.map(x=>x.id)).size,list.length,'duplicate effective profile path')
    const byKey=new Map(list.map(x=>[x.id,x]))
    if(name!=='defaultWeb'){
      assert.equal(byKey.get('session-persistence-jsonl')?.enabled,'off')
      assert.equal(byKey.get('session-persistence-sqlite')?.enabled,'on')
      for(const id of ['paymentgo','paymentgo-connectors','paymentgo-rehearsal'])assert.equal(byKey.get(id)?.enabled,'on')
      assert.equal(byKey.has('niika-hilog'),name!=='minimalReview')
      assert.deepEqual(roots.find(r=>r.id==='tool-registry-native').config.allow,name==='botgoWeb'?[...tools,webStep]:tools)
      assert.equal(byKey.has('botgo-dsh-wire'),name==='botgoWeb')
      for(const id of ['ui-cua','cua-runtime']) {
        if(name==='stagedWindows'||name==='botgoWeb')assert(!byKey.has(id))
        else assert.equal(byKey.get(id).enabled,'off')
      }
    }
    counts[name]={root:roots.length,total:list.length,
      on:list.filter(r=>r.enabled==='on').length,
      off:list.filter(r=>r.enabled==='off').length,
      conditional:list.filter(r=>r.enabled==='conditional').length}
    for (const row of list) {
      const id=row.id
      const p=profiles.get(id)??{id,entry:row.entry,package:row.package,states:{}}
      assert.equal(p.entry,row.entry,'entry changed: '+id)
      if(row.inject.length)p.inject=row.inject
      if(row.gate)p.conditional=row.gate
      p.states[name]=row.enabled
      profiles.set(id,p)
    }
  }
  const entries=[...profiles.values()]
  const ownVersions=new Map([['./index.mjs','0.3.0'],['./host-plugin.mjs',json('package.json').version],['cordis:group','4.2.2-alpha.3'],
    ...plugins.map(p=>{const m=json('runtime/plugins/'+p+'/package.json');return [m.name,m.version]})])
  for(const p of entries){
    p.version=map.get(p.package)?.version ?? ownVersions.get(p.entry) ??
      (p.package==='@deepseek-ai/dsh-cua-macos'?locked.index.dsh:null)
    assert(p.version,'unversioned entry '+p.entry)
    p.source=map.get(p.package)?.source ??
      (p.entry==='./index.mjs'?'runtime/rehearsal':p.entry==='./host-plugin.mjs'?'botgo/dsh':p.entry.startsWith('@paymentgo/')?'runtime/plugins/'+p.entry.slice(11):
       p.entry==='cordis:group'?'vendor/cordis':'packages/computer-use/cua-macos')
    if(p.id==='botgo-dsh-wire')p.reason='BotGo Web only'
    else if(!p.states.review)p.reason='review preset override'
    else if(!p.states.stagedWindows)p.reason='staged Web profiles omit CUA overlay'
    else if(!p.states.minimalReview)p.reason='optional HiLog'
  }
  const used=new Set(entries.map(r=>r.package))
  for(const s of source)s.scope=used.has(s.name)?'profile-reference':s.declarations.includes('bundle')?'bundle-manifest':'locked-dependency'
  return {publicSource:source,entries,counts,diagnostics,
    botgoWebInput:mac?'staged DSH patches':'source + staged exclusion policy'}
}

export function flattenEntries(list, path='', parent='on') {
  return list.flatMap(row=>{
    const id=path+row.id
    assert(row.id && row.name, 'unnamed plugin declaration')
    let entry=row.name
    if(row.name.startsWith('file:')){
      const local=fileURLToPath(row.name)
      if(local===join(repo,'runtime/rehearsal/index.mjs'))entry='./index.mjs'
      else {assert.equal(local,join(repo,'botgo/dsh/host-plugin.mjs'));entry='./host-plugin.mjs'}
    }
    const packageName=entry.startsWith('@')?entry.split('/').slice(0,2).join('/'):entry
    const gate=row.disabled?.__jsExpr
    const enabled=parent==='off'||row.disabled===true?'off':parent==='conditional'||gate?'conditional':'on'
    const children=row.group&&Array.isArray(row.config)?row.config:row.config?.plugins
    return [{id,entry,package:packageName,enabled,gate,inject:row.inject || []},
      ...(Array.isArray(children)?flattenEntries(children,id+'/',enabled):[])]
  })
}

/** DSH registration is exercised twice without credentials and once with the narrow native read callback. */
async function sampleTools(dir, root, locked) {
  const defs=['@deepseek-ai/dsh-tools','@deepseek-ai/dsh-llm']
  const rehearsal=pathToFileURL(join(repo,'runtime/rehearsal/index.mjs')).href
  const hook=registerHooks({resolve(name,context,next){
    if(defs.includes(name)&&context.parentURL===rehearsal){
      const pkg=locked.graph.sources[name].path
      return {url:pathToFileURL(join(dir,pkg,'lib/index.js')).href,shortCircuit:true}
    }
    return next(name,context)
  }})
  let plugin
  try{plugin=await import(rehearsal)}finally{hook.deregister()}
  assert.equal(plugin.name,'paymentgo-rehearsal')
  const result={}
  const {createSteps}=await import('../botgo/dsh/steps.mjs')
  for(const mode of ['counterOnly','isolatedWeb','nativeBridge','botgoWeb']){
    const {ctx,registrations,dispose}=contextProbe()
    if(mode==='counterOnly')delete process.env.PG_REVIEW_ROOT
    else process.env.PG_REVIEW_ROOT=root
    const native=Symbol.for('paymentgo.portal.read')
    const web=Symbol.for('botgo.web.host')
    if(mode==='nativeBridge'||mode==='botgoWeb')globalThis[native]=async()=>({ok:false,code:'NO_TAB'})
    if(mode==='botgoWeb')globalThis[web]={steps:createSteps(()=>{throw Error('no browser in plugin registration check')})}
    try{
      plugin.apply(ctx)
      const adapter=registrations.get('paymentgo-local')
      const models=await adapter.listModels('paymentgo-local')
      assert.deepEqual(models.map(m=>m.id),['paymentgo-rehearsal'])
      const registered=sort([...registrations.keys()].filter(k=>k.startsWith('tool:')).map(k=>k.slice(5)))
      const expected={counterOnly:tools.slice(0,2),isolatedWeb:tools.slice(0,5),nativeBridge:tools,botgoWeb:[...tools,webStep]}
      assert.deepEqual(registered,sort(expected[mode]))
      result[mode]={tools:registered,callbacks:sort([...registrations.keys()].filter(k=>k.startsWith('hook:')).map(k=>k.split(':')[1]))}
    } finally{dispose();delete globalThis[native];delete globalThis[web]}
  }
  return result
}

/** Exercise real Cordis lifecycles with a local route registry, without a listener. */
async function sampleCordis(dir, locked) {
  const pkg=locked.graph.sources['@deepseek-ai/cordis']
  const {Context}=await import(pathToFileURL(join(dir,pkg.path,'lib/index.js')).href)
  const ctx=new Context(), registered=new Map()
  try {
    ctx.provide('webServer',{getOrigin:()=> 'http://127.0.0.1:1',register(row){
      assert(!registered.has(row.path),row.path)
      registered.set(row.path,row)
      return ()=>registered.delete(row.path)
    }})
    const mounted=[]
    for(const key of plugins)mounted.push(await ctx.plugin(await import('../runtime/plugins/'+key+'/index.js')))
    mounted.push(await ctx.plugin(await import('../components/niika/packages/agent-runtime/index.mjs')))
    assert.deepEqual(sort(registered.keys()),sort(routes))
    const old=ctx.get('paymentgoConnectors'), logs=ctx.get('niikaLogs')
    ctx.emit('session/event',{}, {type:'turn/end'})
    assert.equal(old.summary().turnsEnded,1)
    await mounted[1].restart()
    assert.throws(()=>old.summary())
    assert.equal(ctx.get('paymentgoConnectors').summary().turnsEnded,0)
    assert.equal(registered.size,routes.length)
    for(const fiber of mounted.reverse())await fiber.dispose()
    assert.equal(registered.size,0)
    assert.throws(()=>logs.query('synthetic'))
    assert.equal(ctx.get('paymentgoConnectors'),undefined)
    return {version:pkg.version,plugins:4,routeCount:routes.length,restart:'PASS',unload:'PASS',socket:false}
  }finally{await ctx.fiber.dispose()}
}

function bundledFiles(app,files) {
  return files.map(path=>{
    const checksum=digest(path)
    const present=app?file(path,app):false
    return {path,sha256:checksum,status:!app?'NOT_RUN':!present?'MISSING':digest(path,app)===checksum?'PASS':'FAIL'}
  })
}

function records(probe) {
  const out=[]
  function add(kind,id,source,entry,when,pack,proof,version='0.2.1'){
    assert(file(source),source)
    out.push({kind,id,version,source,entry,when,pack,proof})
  }
  for (const [id,pkg] of profileContract().inserted.slice(1)){
    const p=pkg.split('/').at(-1)
    const relative=pkg==='./index.mjs'
    add('Cordis',id,relative?'runtime/rehearsal/index.mjs':'runtime/plugins/'+p+'/index.js',
      relative?'./index.mjs':pkg,id==='niika-hilog'?'hilog-overlay':'review',relative?'rehearsal':'plugins/'+p,
      relative?'toolRegistration':'hostProbe',relative?'0.3.0':'0.2.1')
  }
  add('component','hilog','components/niika/plugins/hilog/index.mjs','logs.read','read-only','@paymentgo/hilog/client','hostProbe','0.1.0')
  add('optional-provider','niika-logs','components/niika/packages/agent-runtime/index.mjs','niikaLogs','explicit activation','source-only','hostProbe','0.1.0')
  add('new-host','botgo-dsh-wire','botgo/dsh/host-plugin.mjs','./host-plugin.mjs','BotGo Web','botgo/dsh','live',json('package.json').version)
  add('new-tool',webStep,'botgo/dsh/steps.mjs','steps.definition','single approved task','botgo/dsh','toolRegistration',json('package.json').version)
  for (const row of probe.connectors) add('connector',row.id,'runtime/plugins/connectors/index.js',row.provider,row.mode,'@paymentgo/connectors','hostProbe')
  for (const path of probe.routes){
    const p=path.endsWith('/connectors')?'connectors':'desk'
    add('owner-route',path,'runtime/plugins/'+p+'/index.js',path,'owner / loopback','@paymentgo/'+p,'hostProbe')
  }
  for (const b of probe.ui) for(const item of b.slots){
    add('slot',item.id,b.package.endsWith('/desk')?'ui/client.mjs':'ui/hilog-entry.mjs',
      item.slot,item.label||'React mount',b.package+'/client','browserProbe')
  }
  for(const k of expectedModules) add('view-module',k,'modules/'+k+'.mjs','ES module','desk workflow','@paymentgo/desk/client','source')
  for(const [i,t] of tools.entries())add('tool',t,'runtime/rehearsal/index.mjs',t,
    ['session','approval','private workbench','private workbench','private workbench','private workbench + native bridge'][i],
    'paymentgo-rehearsal','toolRegistration','0.3.0')
  for(const k of ['session/event','llm/stream','tools/pre-execute','agent/status']){
    const host=k==='session/event'
    add('hook',k,host?'runtime/plugins/desk/index.js':'runtime/rehearsal/index.mjs',k,k==='agent/status'?'native bridge':'review',
      host?'desk + connectors':'paymentgo-rehearsal',host?'hostProbe':'toolRegistration',host?'0.2.1':'0.3.0')
  }
  for (const k of ['read','login','refresh','cancel','logout','snapshot']){
    const id='paymentgo.auth.'+k
    assert(get('ui/account/WindowSession.ts').includes(id))
    add('callback',id,'ui/account/WindowSession.ts','AuthWebView','UAT account profile','desk + Windows shell','tests/account/window-session.test.mjs','0.3.0')
  }
  for (const [id,source,entry,when,pack,test] of [
    ['paymentgo-uat:/auth/callback','shell/account/UatInstance.cs','DesktopAuth','UAT protocol registration','Windows shell','Windows UAT'],
    ['paymentgo.native.v1','modules/native-portal.mjs','WinPortalOwner','native tabs','desk + Windows shell','tests/portal-bridge.spec.mjs'],
    ['paymentgo.portal.read','runtime/launch.mjs','Symbol.for','host provides a bridge','WebView2 host','tests/native-tool.spec.mjs'],
    ['portal-read','runtime/portal-bridge.mjs','WinHostJob','open pane or no-tab response','Windows shell','tests/portal-bridge.spec.mjs'],
    ['portal-result','shell/WinPortalOwner.cs','portalBridge.receive','pending read','Windows shell','tests/portal-bridge.spec.mjs'],
    ['WinPortalPane','shell/WinPortalPane.cs','WebView2','Windows native view','Windows shell','Windows UAT'],
    ['WinHostPair','shell/WinHostPair.cs','WebView2','synthetic pairing','Windows shell','Windows UAT'],
    ['WebView2Loader.dll','scripts/verify.py','1.0.4402.50','Windows by CPU','Windows installer','Windows UAT'],
    ['node:sqlite','runtime/launch.mjs','DatabaseSync','DSH + private store','Node','hostProbe'],
  ])add('host-boundary',id,source,entry,when,pack,test,id==='WebView2Loader.dll'?'1.0.4402.50':id==='node:sqlite'?'24.24.0 (Windows pin)':'0.3.0')
  return out
}

/** Only allow known public identifiers into evidence. Never serialize arbitrary runtime fields. */
export function publicProof(raw, entries=[]) {
  const catalogIds=entries.flatMap(e=>[e.id,e.entry])
  const names=new Set([...tools,webStep,...pages.map(k=>'pg-'+k),...catalogIds,'webServer','webApp','sessions','session',
    'botgoWorkspace','agents','agentPresets','sessionPersistence','sessionQuery',
    'approval','slots','llm','tools','paymentgoConnectors','workspace','workspaces','uiWorkspace','layout',
    'paymentgo','paymentgo-connectors','paymentgo-rehearsal','paymentgo-local','niika-hilog',
    ...plugins.map(n=>'@paymentgo/'+n)])
  const proof={}
  for (const k of ['hostServices','plugins','tools','slots']){
    const source=Array.isArray(raw?.[k]) ? raw[k] : []
    proof[k]=sort(new Set(source.filter(v=>typeof v==='string'&&names.has(v))))
  }
  const runtime=Array.isArray(raw?.runtimePlugins)?raw.runtimePlugins:[]
  const allowedId=new Set(entries.filter(e=>e.states.botgoWeb).map(e=>e.id))
  proof.ready=raw?.ready===true&&raw.status==='ready'&&raw.version==='0.4.0-alpha.1'
  proof.include=runtime.filter(p=>p?.id==='include'&&p.state==='active').length===1
  proof.unknownCount=runtime.filter(p=>!allowedId.has(p?.id)&&p?.id!=='include').length
  proof.active=runtime.filter(p=>p?.state==='active').length
  proof.disabled=runtime.filter(p=>p?.state==='disabled').length
  proof.connectors=Object.keys(connectors).filter(id=>{
    const matches=Array.isArray(raw?.connectors)?raw.connectors.filter(r=>r?.id===id):[]
    return matches.length===1&&matches[0].mode===connectors[id]&&matches[0].available===(connectors[id]!=='unavailable')
  })
  const knownStates=['pending','loading','active','failed','disabled','disposed','unloading','unloaded']
  proof.states=entries.filter(e=>e.states.botgoWeb).map(e=>{
    // Nested preset ids are not root registry ids. Never credit a second plugin with the same short name.
    const matching=runtime.filter(p=>p?.id===e.id)
    const moduleMismatch=matching.length===1&&matching[0].module!==undefined&&matching[0].module!==e.entry
    const active=matching.length===1&&!moduleMismatch?matching[0]:undefined
    const status=!active?'not-observed':knownStates.includes(active.state)?active.state:'unknown'
    const version=active?.version?active.version===e.version?'same':'mismatch':'unknown'
    return {id:e.id,status,version}
  })
  proof.missing=proof.states.filter(v=>!v.id.includes('/')&&v.status==='not-observed').map(v=>v.id)
  proof.missingTools=[...tools,webStep].filter(t=>!proof.tools.includes(t))
  proof.unexpected=proof.states.filter(row=>{
    if(row.id.includes('/')&&row.status==='not-observed')return false
    const target=entries.find(e=>e.id===row.id).states.botgoWeb
    return row.version==='mismatch'||!['active','disabled'].includes(row.status)||
      (target==='off'&&row.status==='active')||(target==='on'&&row.status==='disabled')
  }).map(row=>row.id)
  if(!proof.ready)proof.unexpected.push('host-not-ready')
  if(!proof.include)proof.unexpected.push('include')
  if(proof.unknownCount)proof.unexpected.push('unmapped-modules')
  for(const id of Object.keys(connectors))if(!proof.connectors.includes(id))proof.unexpected.push('connector:'+id)
  return proof
}

function childScan(dir) {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'botgo-probe-'))
  try {
    const env={HOME:root,USERPROFILE:root,DSH_HOME:join(root,'dsh'),TMPDIR:root,TMP:root,TEMP:root}
    if(process.platform==='win32')env.SystemRoot=process.env.SystemRoot
    const args=[fileURLToPath(import.meta.url),'--probe',...(dir?['--upstream',dir]:[])]
    const output=execFileSync(process.execPath,args,{env,encoding:'utf8',cwd:root,timeout:90000,maxBuffer:4*1024*1024})
    return JSON.parse(output)
  } finally {rmSync(root,{recursive:true,force:true})}
}

/** Independent verification of a prepared app payload. Never import anything from the app being inspected. */
export function checkPayload(app, files, source=[]) {
  const artifacts=bundledFiles(app,files)
  const result={runtime:artifacts}
  if(!app)return result
  result.packages=source.map(s=>{
    const path='dist/dsh-mac/node_modules/'+s.name+'/package.json'
    if(!file(path,app))return {name:s.name,status:'not-present'}
    const m=json(path,app)
    return {name:s.name,status:s.name===m.name&&s.version===m.version?'exact':'different-version'}
  })
  result.requiredFailures=artifacts.filter(x=>x.status!=='PASS').map(x=>x.path)
  for(const fileName of ['botgo/start.mjs','dist/dsh-mac/node_modules/@deepseek-ai/dsh/lib/bin.js',
    'dist/dsh-mac/dsh-runtime.json','dist/dsh-mac/dsh-licenses.json',wire,'botgo/dsh/host-plugin.mjs']){
    if(!file(fileName,app))result.requiredFailures.push(fileName)
  }
  const stage=join(app,'dist/dsh-mac')
  if(file('dsh-runtime.json',stage)&&file('dsh-licenses.json',stage)){
    const data=json('dsh-runtime.json',stage), licenses=json('dsh-licenses.json',stage)
    assert.equal(data.sourceCommit,upstreamCommit)
    assert.equal(data.platform,'darwin')
    assert.equal(licenses.packages.length,data.workspacePackages+data.externalPackages)
    const locations=new Set()
    for (const pkg of licenses.packages) {
      assert.match(pkg.location,/^node_modules\/(?:[A-Za-z0-9@_+-][A-Za-z0-9@._+-]*\/)*[A-Za-z0-9@_+-][A-Za-z0-9@._+-]*$/)
      assert(!locations.has(pkg.location))
      locations.add(pkg.location)
      const path=pkg.location+'/package.json'
      if(!file(path,stage)){result.requiredFailures.push(path);continue}
      const actual=json(path,stage)
      if(actual.name!==pkg.name||actual.version!==pkg.version)result.requiredFailures.push(path)
    }
    result.macLicenseRows=locations.size
    result.requiredFailures.push(...result.packages.filter(r=>r.status!=='exact'&&!data.omittedOptional.includes(r.name)).map(r=>r.name))
  }
  return result
}

function buildReport({upstream,app,evidence}={}) {
  const {policy,files,git}=sourceContracts(),locked=protectedLocks()
  const loaded=childScan(upstream)
  const source=upstream?loaded.composition:json(catalog).composition
  assert.equal(source.publicSource.length,Object.keys(locked.graph.sources).length)
  for (const row of source.publicSource) {
    assert.equal(row.source,locked.graph.sources[row.name].path)
    assert.equal(row.version,locked.graph.sources[row.name].version)
  }
  const artifacts=checkPayload(app,files,source.publicSource)
  const live=evidence?publicProof(JSON.parse(readFileSync(evidence,'utf8')),source.entries):null
  const items=records(loaded.host)
  const sampleTools=loaded.toolRegistration||json(catalog).toolRegistration
  const summary={base,dsh:locked.index.dsh,upstreamCommit,officialProfileComposition:upstream?'recomputed':'recorded',
    probe:'local Bundles / fixture Cordis / isolated SQLite',comparedWithGit:git,
    projectRows:items.length,pluginPackages:policy.manifests.length,toolDefinitions:policy.allowed.length,
    views:pages.length,connectors:loaded.host.connectors.length,routes:loaded.host.routes.length,
    windowsFiles:files.length,dshSourcePackages:source.publicSource.length,
    externalWindowsPaths:locked.external.length,webEntries:source.counts.botgoWeb,
    liveProblems:live?sort(new Set([...live.missing,...live.missingTools,...live.unexpected])):null,
    packagedRuntimeMatches:app?artifacts.runtime.filter(x=>x.status==='PASS').length:null,
    failedPayloadChecks:artifacts.requiredFailures??null}
  return {schema:1,summary,policy,items,composition:source,hostProbe:loaded.host,
    cordisProbe:loaded.cordis??json(catalog).cordisProbe,
    toolRegistration:sampleTools,live,artifacts,externalWindows:locked.external,omittedWindows:locked.graph.omitted}
}

function pretty(value) {
  // Keep one long inventory row per line to make reviews of generated diffs practical.
  const out=JSON.stringify(value,null,2)
  return out.replace(/^( {4,})\{\n(?:\1  [^\n]+\n)+\1\}(?=,?$)/gm,s=>{
    try{return s.match(/^ +/)[0]+JSON.stringify(JSON.parse(s))}catch{return s}
  })+'\n'
}

async function main(){
  const {values}=parseArgs({options:{upstream:{type:'string'},app:{type:'string'},evidence:{type:'string'},
    probe:{type:'boolean'},write:{type:'boolean'},out:{type:'string'}}})
  const upstream=values.upstream?realpathSync(values.upstream):undefined
  if(values.probe){
    const root=realpathSync(process.cwd())
    if(root!==process.env.HOME||root!==realpathSync(tmpdir())||
      !/[\\/]botgo-probe-[\w-]+$/.test(root))throw Error('run the parent inventory command')
    const report={host:await sample(root)}
    if(upstream){
      const locked=protectedLocks()
      report.composition=await composeSource(upstream,locked)
      report.toolRegistration=await sampleTools(upstream,root,locked)
      report.cordis=await sampleCordis(upstream,locked)
    }
    process.stdout.write(JSON.stringify(report))
    return
  }
  if(values.write&&(!upstream||values.out))throw Error('--write requires --upstream and no --out')
  const report=buildReport({...values,upstream})
  if(values.write){
    assert(!report.artifacts.requiredFailures?.length&&!report.summary.liveProblems?.length,'failed checks will not overwrite the matrix')
    writeFileSync(join(repo,catalog),pretty(report))
  }
  if(values.out)writeFileSync(resolve(values.out),pretty(report),{flag:'wx',mode:0o600})
  console.log(JSON.stringify(report.summary))
  if(report.artifacts.requiredFailures?.length||report.summary.liveProblems?.length)process.exitCode=1
}

if(import.meta.main)await main()
