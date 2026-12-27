/**
 * Private BotGo <-> DSH process adapter. One child owns one isolated Web
 * profile. No control listener, credentials, page data or arbitrary commands
 * travel in the task channel.
 */
import { fork, execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { existsSync, mkdirSync, lstatSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { check,localOrigin,panels,problem,task } from './protocol.mjs'

const here=dirname(fileURLToPath(import.meta.url))
export const defaultBundle=resolve(here,'../../dist/dsh-mac')
const execute=promisify(execFile)
const codeOf=error=>/^DSH_[A-Z_]{1,46}$/.test(error?.code)?error.code:'DSH_UNAVAILABLE'
function report(fn,payload) {
  if(typeof fn!=='function')return
  try{Promise.resolve(fn(payload)).catch(()=>{})}catch{}
}
function home(base) {
  check(typeof base==='string'&&isAbsolute(base),'DSH_UNSAFE_PROFILE')
  mkdirSync(base,{recursive:true,mode:0o700})
  const path=join(realpathSync.native(base),'dsh-profile')
  if(existsSync(path))check(lstatSync(path).isDirectory(),'DSH_UNSAFE_PROFILE')
  mkdirSync(path,{recursive:true,mode:0o700})
  const stat=lstatSync(path)
  check(stat.isDirectory()&&realpathSync.native(path)===path&&
      (process.platform==='win32'||(stat.uid===process.getuid()&&!(stat.mode&0o077))),'DSH_UNSAFE_PROFILE')
  return path
}
function environment(path) {
  const win=process.platform==='win32'
  const system=process.env.SystemRoot||'C:\\Windows'
  return {
    ...(win?{SystemRoot:system,WINDIR:system}:{}),
    PATH:win?[dirname(process.execPath),join(system,'System32'),system].join(';') :
      dirname(process.execPath)+':/usr/bin:/bin:/usr/sbin:/sbin',
    PG_REVIEW_ROOT:path,DSH_HOME:join(path,'dsh'),DSH_AGENTS_HOME:join(path,'agents'),
    HOME:join(path,'home'),USERPROFILE:join(path,'home'),LOCALAPPDATA:join(path,'local'),
    APPDATA:join(path,'appdata'),XDG_CONFIG_HOME:join(path,'config'),XDG_CACHE_HOME:join(path,'cache'),
    TMPDIR:join(path,'tmp'),TMP:join(path,'tmp'),TEMP:join(path,'tmp'),
    LANG:'zh_CN.UTF-8',DSH_TELEMETRY_DISABLED:'1',DSH_PERMISSION_MODE:'read-only',NO_PROXY:'127.0.0.1,localhost',
  }
}
async function openOfficial(entry, origin, page) {
  const url=new URL(entry)
  check(url.origin===origin && url.pathname==='/'&&!url.username&&!url.password,'DSH_ENTRY_UNAVAILABLE')
  if(page) {
    // In-process synthetic integration harness only. No URL is accepted from an HTTP caller.
    check(typeof page.goto==='function' && page.url()==='about:blank','DSH_TEST_PAGE_REQUIRED')
    await page.goto(entry,{waitUntil:'domcontentloaded',timeout:30000})
    return
  }
  if(process.platform==='win32'){
    const system=process.env.SystemRoot||'C:\\Windows'
    await execute(join(system,'System32','rundll32.exe'),['url.dll,FileProtocolHandler',entry],{windowsHide:true,timeout:10000})
  }else{
    const opener=process.platform==='darwin'?'/usr/bin/open':'/usr/bin/xdg-open'
    await execute(opener,[entry],{timeout:10000})
  }
}
export function createDsh({root,bundle=defaultBundle,onEvent,workbenchOrigin,startupTimeoutMs=90000,turnTimeoutMs=120000}={}) {
  const pending=new Map()
  let child,starting,closing,disposed=false,origin=workbenchOrigin&&localOrigin(workbenchOrigin)
  let snapshot={ready:false,status:'stopped',version:'0.4.0-alpha.1',url:null,plugins:[],tools:[],connectors:[]}
  const info=()=>structuredClone(snapshot)
  function setWorkbenchOrigin(value) {
    origin=localOrigin(value)
    if(child?.connected)child.send({op:'origin',value:origin},()=>{})
  }
  function complete(request, error, value) {
    const record=pending.get(request)
    if(!record)return
    pending.delete(request)
    clearTimeout(record.timer)
    record.signal?.removeEventListener('abort',record.abort)
    if(error){record.stepController.abort();record.reject(error)}
    else record.resolve(value)
  }
  function rejectAll(code) {
    for(const request of pending.keys())complete(request,problem(code))
  }
  async function message(source, msg) {
    if(child!==source||closing||!msg)return
    if(msg.op==='update'){
      if(Array.isArray(msg.info?.tools))snapshot.tools=[...msg.info.tools]
      return
    }
    const {request}=msg
    const record=pending.get(request)
    if(!record)return
    if(msg.op==='event'&&record.input) {
      const e={...msg.event,taskId:record.input.taskId,runId:record.input.runId,sessionId:record.input.sessionId,nodeId:record.input.nodeId}
      report(record.onEvent,e)
      if(onEvent!==record.onEvent)report(onEvent,e)
    }else if(msg.op==='step'){
      if(record.claimed||!record.input?.action||msg.action!==record.input.action)return
      record.claimed=true
      try {
        const signal=record.stepController.signal
        signal.throwIfAborted()
        const v=await record.onStep({action:msg.action,signal})
        signal.throwIfAborted()
        record.confirmed=v?.ok===true
      }catch{
        record.confirmed=false
      }
      if(source.connected&&pending.get(request)===record)
        source.send({op:'step-result',request,ok:record.confirmed},()=>{})
    }else if(msg.op==='result'&&record.input){
      if(!msg.result||msg.result.status!=='completed'||msg.result.dshSessionId!==record.spec.sid||
          msg.result.tool!==record.spec.tool || (record.input.action&&!record.confirmed)) {
        return complete(request,problem('DSH_RECEIPT_INCOMPLETE'))
      }
      complete(request,null,{...msg.result,sessionId:record.input.sessionId})
    }else if(msg.op==='entry'&&record.panel){
      try {
        await openOfficial(msg.entry,new URL(snapshot.url).origin,record.page)
        complete(request,null,{opened:true,panel:record.panel})
      }catch{complete(request,problem('DSH_OPEN_FAILED'))}
    }else if(msg.op==='error')complete(request,problem(codeOf(msg)))
  }
  function start(){
    if(closing||disposed)return Promise.reject(problem('DSH_STOPPED'))
    if(snapshot.ready)return Promise.resolve(info())
    if(starting)return starting
    starting=boot().catch(error=>{
      const code=codeOf(error)
      snapshot={...snapshot,ready:false,status:'unavailable',error:code,url:null}
      if(child?.connected)child.send({op:'stop'},()=>{})
      throw problem(code)
    }).finally(()=>{starting=undefined})
    return starting
  }
  async function boot() {
    check(typeof bundle==='string'&&isAbsolute(bundle)&&
      existsSync(join(bundle,'node_modules/@deepseek-ai/dsh/lib/bin.js')),'DSH_BUNDLE_MISSING')
    check(!child,'DSH_BUSY')
    const dir=home(root)
    snapshot={...snapshot,status:'starting',ready:false,url:null}
    const source=fork(join(here,'child.mjs'),[realpathSync.native(bundle)],{
      cwd:dir,env:environment(dir),execArgv:[],windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],
    })
    child=source
    return new Promise((resolveStart,rejectStart)=>{
      const timer=setTimeout(()=>{
        rejectStart(problem('DSH_START_TIMEOUT'))
        if(source.connected)source.send({op:'stop'},()=>{})
        const deadline=setTimeout(()=>{if(child===source)source.kill()},3000)
        deadline.unref()
      },startupTimeoutMs)
      const settleError=code=>{clearTimeout(timer);rejectStart(problem(code))}
      source.on('error',()=>{settleError('DSH_PROCESS_ERROR');rejectAll('DSH_PROCESS_ERROR')})
      source.once('exit',()=>{
        settleError('DSH_PROCESS_EXIT')
        if(child!==source)return
        child=undefined
        if(snapshot.ready||closing)snapshot={...snapshot,ready:false,url:null,status:closing?'stopped':'offline'}
        rejectAll('DSH_PROCESS_EXIT')
      })
      source.on('message',msg=>{
        if(child!==source)return
        if(msg?.op==='ready'&&!closing&&!disposed){
          clearTimeout(timer)
          try{
            const publicURL=localOrigin(new URL(msg.info.url).origin)+'/'
            const {error,...clean}=snapshot
            snapshot={...clean,...msg.info,ready:true,url:publicURL,status:'ready'}
            if(origin)setWorkbenchOrigin(origin)
            resolveStart(info())
          }catch{settleError('DSH_INVALID_ORIGIN')}
        }else if(msg?.op==='failed')settleError(codeOf(msg))
        else void message(source,msg).catch(()=>complete(msg.request,problem('DSH_PROCESS_ERROR')))
      })
    })
  }
  async function request(op, args) {
    args.signal?.throwIfAborted()
    await start()
    args.signal?.throwIfAborted()
    check(snapshot.ready&&child?.connected&&!closing&&!disposed,'DSH_UNAVAILABLE')
    check(pending.size<32,'DSH_BUSY')
    const source=child,id=randomUUID()
    return new Promise((resolveRequest,rejectRequest)=>{
      const cancel=code=>{
        if(!pending.has(id))return
        if(source.connected)source.send({op:'cancel',request:id},()=>{})
        complete(id,problem(code))
      }
      const record={...args,resolve:resolveRequest,reject:rejectRequest,stepController:new AbortController(),
        abort:()=>cancel('DSH_CANCELLED'),timer:setTimeout(()=>cancel('DSH_TIMEOUT'),op==='open'?45000:turnTimeoutMs)}
      pending.set(id,record)
      args.signal?.addEventListener('abort',record.abort,{once:true})
      source.send({op,request:id,task:args.input,panel:args.panel},error=>{
        if(error)complete(id,problem('DSH_PROCESS_ERROR'))
      })
    })
  }
  async function run({taskId,runId,sessionId,nodeId,prompt,action,signal,onStep,onEvent}={}) {
    const input={taskId,runId,sessionId,nodeId,...(action!=null?{action}:{prompt})}
    const spec=task(input)
    if(action!=null)check(typeof onStep==='function','DSH_STEP_CALLBACK_REQUIRED')
    return request('run',{input,spec,signal,onStep,onEvent})
  }
  async function open({panel='agent',page}={}) {
    check(panels.has(panel),'DSH_PANEL_UNKNOWN')
    return request('open',{panel,page})
  }
  async function stop() {
    if(closing)return closing
    disposed=true
    rejectAll('DSH_STOPPED')
    const source=child
    if(!source){snapshot={...snapshot,ready:false,status:'stopped',url:null};return}
    closing=new Promise((done)=>{
      const term=setTimeout(()=>{if(child===source)source.kill('SIGTERM')},4000)
      const forced=setTimeout(()=>{if(child===source)source.kill('SIGKILL')},9000)
      source.once('exit',()=>{clearTimeout(term);clearTimeout(forced);done()})
      if(source.connected)source.send({op:'stop'},()=>{})
      else source.kill()
    })
    return closing
  }
  return Object.freeze({start,open,run,info,stop,setWorkbenchOrigin})
}
