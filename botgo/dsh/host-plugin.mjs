/** Cordis host extension. Only the inherited, private child IPC channel accepts
 * work. All user-facing data and DSH history stay behind the upstream owner check. */
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { check,localOrigin,problem,task,verifyTurn,knownTools } from './protocol.mjs'

const compat = await import('./compat.mjs').catch(() => null)
export const name='botgo-dsh-wire'
export const inject=['webServer','webApp','agents','agentPresets','sessionPersistence','sessionQuery',
  'sessions','tools','paymentgoConnectors','botgoWorkspace']
const signalOf = value => value?.signal?.aborted
const states=['pending','loading','active','failed','disposed','unloading']
const exported = raw => /^[a-zA-Z0-9@._/+-]{1,144}$/.test(raw??'') && !raw.startsWith('/') ? raw : undefined
const knownEvents=['turn/start','user/message','tool/call','tool/result','assistant/message','turn/end']

function inventory(ctx, tools) {
  const catalog=ctx.paymentgoConnectors.list().rows
  const runtimePlugins=[]
  for(const entry of ctx.loader.entries()){
    const id=exported(entry.id.split(':').at(-1))
    if(!id) continue
    let version
    try {
      const source=entry.parent.tree.ctx.baseUrl
      version=exported(ctx.get('pluginPackages')?.packageOf(entry.options.name,source)?.version)
    } catch {}
    runtimePlugins.push({id,module:exported(entry.options.name),version,
      state:entry.disabled?'disabled':states[entry.fiber?.state]??'unloaded'})
  }
  return {
    url:localOrigin(ctx.webServer.getOrigin())+'/',version:'0.4.0-alpha.1',
    plugins:runtimePlugins.filter(p=>p.state==='active').map(p=>p.id),
    runtimePlugins,hostServices:inject.filter(key=>ctx.get(key)!==undefined),
    capabilities:compat?compat.probeCapabilities(ctx):null,
    tools,items:ctx.botgoWorkspace.itemCount(),
    connectors:catalog.map(({id,mode,available})=>({id,mode,available})),
  }
}

function connectBack(ctx, host) {
  const origin=ctx.webServer.getOrigin()
  return ctx.webServer.register({
    kind:'exact',path:'/api/botgo/host',auth:'required',
    handler(req,res,peer) {
      const ok = peer?.principal?.kind==='owner' && !signalOf(peer) &&
        req.method==='GET' && req.url==='/api/botgo/host' &&
        req.headers.host===new URL(origin).host && req.headers['x-pg-local']==='1' &&
        (req.headers.origin===undefined || req.headers.origin===origin)
      const workbenchOrigin=host.workbenchOrigin
      res.writeHead(ok?(workbenchOrigin?200:404):403,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(JSON.stringify(ok&&workbenchOrigin?{workbenchOrigin}:{}))
    },
  })
}

export function apply(ctx) {
  const host=globalThis[Symbol.for('botgo.web.host')]
  check(host,'DSH_NO_HOST')
  const owned=new Map(), busy=new Set()
  const activations=compat?compat.createActivationTracker():null
  let closed=false, published
  ctx.effect(()=>connectBack(ctx,host),'botgo: workspace link')
  const cwd=compat?compat.resolveWorkspacePath(ctx,process.cwd()):process.cwd()
  async function ensure(spec,signal) {
    const {sid}=spec
    if(owned.has(sid)) {
      const handle=owned.get(sid)
      check(ctx.agents.get(sid)===handle.agent,'DSH_SESSION_CONFLICT')
      return handle.agent
    }
    check(!ctx.agents.get(sid),'DSH_SESSION_BUSY')
    let resume=false
    try{
      const existing=await ctx.sessionQuery.observeSession(sid)
      try{
        check(existing.header.id===sid && existing.header.cwd===cwd &&
          !existing.header.parentSession && existing.projections?.values.agentPreset==='standard',
          'DSH_SESSION_CONFLICT')
        resume=true
      }finally{existing[Symbol.dispose]()}
    }catch(error){
      if(error.code!=='SESSION_QUERY_SESSION_NOT_FOUND')throw error
    }
    const options={
      agentOptions:{provider:'paymentgo-local',model:'paymentgo-rehearsal'},signal,
      setup:async agentCtx=>{
        installModelSelection(agentCtx)
        await ctx.agentPresets.mount(agentCtx,'standard')
      },
    }
    const handle=await (resume?
      ctx.agents.resume({resumeSessionId:sid,...options}):
      ctx.agents.create({sessionId:sid,meta:{cwd,agentPreset:'standard'},...options}))
    if(closed||signal.aborted||handle.agent.session.header.cwd!==cwd||
        ctx.agentPresets.presetForSession(handle.agent.session)!=='standard'){
      await handle.dispose()
      throw problem('DSH_SESSION_CONFLICT')
    }
    owned.set(sid,handle)
    return handle.agent
  }
  async function run(request,input,signal) {
    const spec=task(input)
    check(!closed&&!busy.has(spec.sid),'DSH_SESSION_BUSY')
    busy.add(spec.sid)
    let off, reservation, cancel
    try{
      const agent=await ensure(spec,signal)
      signal.throwIfAborted()
      check(agent.status==='idle','DSH_SESSION_BUSY')
      const tools=ctx.tools.getAll(agent).map(t=>t.name).filter(t=>knownTools.includes(t))
      check(tools.includes(spec.tool),'DSH_TOOL_UNAVAILABLE')
      host.update({tools})
      const messages=agent.session.deriveMessages()
      check(!messages.some(m=>m.role==='user'&&m.source?.rpcId===spec.rpc),'DSH_ALREADY_SUBMITTED')
      if(spec.issue)check(ctx.botgoWorkspace.bindEmptyIssue(spec.issue,spec.sid),'DSH_ISSUE_CONFLICT')
      const message=createUserMessage({content:[{type:'text',text:spec.text}],source:{kind:'user',rpcId:spec.rpc}})
      const captured=[]
      const first=agent.session.seq
      const onSessionEvent=(session,ev)=>{
        if(session!==agent.session || ev.seq<first || !knownEvents.includes(ev.type))return
        captured.push(ev)
        const detail={seq:ev.seq}
        if(ev.type==='tool/call' && knownTools.includes(ev.data?.name))detail.tool=ev.data.name
        host.event(request,{type:ev.type,detail})
      }
      off=compat?compat.subscribeAgentEvents(agent,ctx,onSessionEvent).dispose:agent.ctx.on('session/event',onSessionEvent)
      if(spec.action)reservation=host.steps.reserve({request,action:spec.action,message,agent,signal})
      cancel=()=>agent.cancel({kind:'user'})
      signal.addEventListener('abort',cancel,{once:true})
      signal.throwIfAborted()
      if(compat)compat.dispatchAgentMessage(agent,message)
      else agent.followup(message)
      await agent.whenIdle()
      await ctx.sessions.flush(agent.session)
      signal.throwIfAborted()
      check(!reservation || reservation.done(),'DSH_BROWSER_NOT_CONFIRMED')
      return verifyTurn(captured,spec)
    } finally {
      if(cancel) signal.removeEventListener('abort',cancel)
      reservation?.release()
      off?.()
      busy.delete(spec.sid)
    }
  }
  async function start() {
    await ctx.loader.await()
    if(closed)return
    published=inventory(ctx,[])
    check(published.plugins.includes('paymentgo') && published.plugins.includes('paymentgo-rehearsal') &&
      published.plugins.includes('paymentgo-connectors') && published.plugins.includes('session-persistence-sqlite'),
      'DSH_REQUIRED_PLUGIN_MISSING')
    host.start(published,{run,entry() {
      const entries=[]
      ctx.emit(ctx.webServer,'webserver/entry-url',ctx.webServer.getOrigin(),entries)
      return entries.find(e=>e.label==='dsh web'&&e.open===true)?.url
    }})
  }
  ctx.effect(()=>async()=>{
    closed=true
    host.shutdown()
    await activations?.disposeAll()
    await Promise.allSettled([...owned.values()].map(handle=>handle.dispose()))
    owned.clear()
  },'botgo: release owned agents')
  void start().catch(error=>host.failed(error))
}
