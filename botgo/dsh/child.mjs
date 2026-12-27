/** One DSH child per isolated BotGo workspace. Start via the official web CLI.
 * No personal profile inheritance, external MCP, CUA activation or URL logging. */
import { DatabaseSync } from 'node:sqlite'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createSteps } from './steps.mjs'
import { check,localOrigin,panels,problem } from './protocol.mjs'
import { seed } from '../../ui/data.mjs'

process.umask(0o077)
const app=dirname(fileURLToPath(import.meta.url)), runtime=resolve(app,'../../runtime')
const root=process.env.PG_REVIEW_ROOT, bundle=process.argv[2]
const controllers=new Map(), stepsPending=new Map()
let binding, closing=false, workbenchOrigin, stage
const publicCode = e => /^DSH_[A-Z_]{1,46}$/.test(e?.code) ? e.code : 'DSH_HOST_FAILURE'
function send(message) {
  if(process.connected)process.send(message,err=>{ if(err)stop() })
}
function fail(e) {
  if(!closing)send({op:'failed',code:publicCode(e)})
  stop()
}
function stop() {
  if(closing)return
  closing=true
  for(const c of controllers.values())c.abort()
  if(!process.listenerCount('SIGTERM'))process.exit(0)
  else process.emit('SIGTERM')
}
process.on('disconnect',stop)
process.on('exit',()=>{if(stage)try{rmSync(stage,{recursive:true,force:true})}catch{}})
function protect(path) {
  if(existsSync(path))check(lstatSync(path).isDirectory(),'DSH_UNSAFE_PROFILE')
  mkdirSync(path,{recursive:true,mode:0o700})
  check(realpathSync.native(path)===resolve(path),'DSH_UNSAFE_PROFILE')
  return path
}
function regular(target) {
  const s=lstatSync(target)
  return s.isFile() && s.nlink===1 && realpathSync.native(target)===resolve(target)
}
function copy(from,to,files) {
  protect(to)
  for(const file of files){
    const dest=join(to,file)
    if(existsSync(dest))check(regular(dest),'DSH_UNSAFE_PROFILE')
    copyFileSync(join(from,file),dest)
  }
}
function invoke(request,action,signal) {
  return new Promise((resolve,reject)=>{
    const abort=()=>finish(false)
    function finish(ok) {
      if(!stepsPending.delete(request))return
      signal.removeEventListener('abort',abort)
      if(ok)resolve({ok:true})
      else reject(problem('DSH_STEP_REFUSED'))
    }
    check(!stepsPending.has(request),'DSH_BUSY')
    stepsPending.set(request,finish)
    signal.addEventListener('abort',abort,{once:true})
    if(signal.aborted)abort()
    else send({op:'step',request,action})
  })
}
const host=Object.freeze({
  seed, steps:createSteps(invoke),
  get workbenchOrigin(){return workbenchOrigin},
  start(info, service){binding=service;send({op:'ready',info})},
  update(info){send({op:'update',info})},
  failed:fail, shutdown(){binding=null;for(const c of controllers.values())c.abort()},
  event(request,event){send({op:'event',request,event})},
})
process.on('message',async msg=>{
  const {op,request}=msg??{}
  if(op==='stop')return stop()
  if(closing)return
  if(op==='origin'){workbenchOrigin=localOrigin(msg.value);return}
  if(op==='step-result'){stepsPending.get(request)?.(msg.ok===true);return}
  if(op==='cancel'){controllers.get(request)?.abort();return}
  if(!binding||typeof request!=='string'||controllers.has(request))return
  const c=new AbortController()
  controllers.set(request,c)
  try {
    if(op==='open') {
      check(panels.has(msg.panel),'DSH_PANEL_UNKNOWN')
      // Consume only the official, newly generated login URL for this host.
      // It stays on the private bootstrap channel, never in task state or logs.
      const url=new URL(binding.entry())
      check(localOrigin(url.origin) && url.pathname==='/' && !url.username&&!url.password,'DSH_ENTRY_UNAVAILABLE')
      url.hash='botgo/'+msg.panel
      send({op:'entry',request,entry:url.href})
    }else if(op==='run'){
      const result=await binding.run(request,msg.task,c.signal)
      send({op:'result',request,result})
    }
  }catch(e){
    send({op:'error',request,code:c.signal.aborted?'DSH_CANCELLED':publicCode(e)})
  }finally{controllers.delete(request)}
})

async function boot() {
  check(process.send && root && bundle && root===resolve(root),'DSH_UNSAFE_PROFILE')
  check(process.env.HOME===join(root,'home')&&process.env.DSH_HOME===join(root,'dsh'),'DSH_UNSAFE_PROFILE')
  protect(root)
  const dsh=protect(join(root,'dsh'))
  for(const folder of ['home','agents','tmp','config','cache','local','appdata','workspace'])protect(join(root,folder))
  process.chdir(join(root,'workspace'))
  const guardFile=join(root,'instance.sqlite')
  if(existsSync(guardFile))check(regular(guardFile),'DSH_UNSAFE_PROFILE')
  const lock=new DatabaseSync(guardFile)
  try{lock.exec('pragma busy_timeout=0; begin exclusive')}catch{throw problem('DSH_ALREADY_RUNNING')}
  process.on('exit',()=>lock.close())
  const modules=join(bundle,'node_modules'),dshPkg=join(modules,'@deepseek-ai','dsh')
  const pkg=JSON.parse(readFileSync(join(dshPkg,'package.json'),'utf8'))
  check(pkg.version==='0.4.0-alpha.1'&&pkg.name==='@deepseek-ai/dsh','DSH_INCOMPATIBLE_VERSION')
  const cli=join(dshPkg,'lib','bin.js')
  const web=protect(join(protect(join(dsh,'profiles')),'web'))
  const store=protect(join(protect(join(web,'node_modules')),'@paymentgo'))
  for(const plugin of ['desk','connectors','hilog']){
    const list=['index.js','package.json']
    if(plugin!=='connectors')list.push('client.js')
    if(plugin==='desk')list.push('reply.mjs')
    copy(join(runtime,'plugins',plugin),join(store,plugin),list)
  }
  // Relative patch entries resolve beside the exact modules in this package.
  // The temporary stage never becomes a mutable user plugin directory.
  stage=mkdtempSync(join(root,'boot-'))
  symlinkSync(modules,join(stage,'node_modules'),process.platform==='win32'?'junction':'dir')
  copy(join(runtime,'rehearsal'),join(stage,'rehearsal'),[
    'cordis.patch.yml','index.mjs','engine.mjs','counter.mjs','report.mjs','briefing.mjs',
    'handoff.mjs','portal.mjs','native.mjs','pipeline.mjs',
  ])
  copy(app,join(stage,'wire'),['host.patch.yml','host-plugin.mjs','protocol.mjs','steps.mjs'])
  Object.defineProperty(globalThis,Symbol.for('botgo.web.host'),{value:host})
  // No desktop WebView2 exists in this web profile. Keep the existing
  // session-bound fixture lookup for "latest"; native reads stay unavailable.
  Object.defineProperty(globalThis,Symbol.for('paymentgo.portal.read'),{value:async()=>({ok:false,code:'NO_TAB'})})
  const patches=[
    join(runtime,'browse.overlay.yml'),join(runtime,'review.patch.yml'),
    join(runtime,'plugins/hilog/overlay.yml'),join(stage,'rehearsal/cordis.patch.yml'),
    join(stage,'wire/host.patch.yml'),
  ]
  process.argv=[process.execPath,cli,'web',...patches.flatMap(p=>['--patch',p]),'--host','127.0.0.1','--port','0','--no-open']
  const {runCli}=await import(pathToFileURL(cli).href)
  await runCli()
}
boot().catch(fail)
