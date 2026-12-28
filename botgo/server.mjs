import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {createHub} from './hub.mjs'
import {profileRoot,exclusive,openControl} from './control.mjs'
import {createCuaGate} from './cua/index.mjs'
import {createPeerAdapter} from './peer-contract.mjs'
import {createDsh} from './dsh/index.mjs'
import {problem,checkId,correlation} from './store.mjs'
import {viewport} from './browser/provider.mjs'

const staticFiles=new Map([['/','index.html'],['/takeover','index.html'],['/app.js','app.js'],['/style.css','style.css'],['/icon.svg','icon.svg']])
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml'}
const textHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; style-src 'self'; script-src 'self'; img-src 'self' blob:; connect-src 'self'"}
async function body(req){
  if(req.headers['content-type']!=='application/json')throw problem('请求格式错误',415)
  const data=[]
  let len=0
  for await(const chunk of req){len+=chunk.length;if(len>4096)throw problem('请求过长',413);data.push(chunk)}
  try{
    const v=JSON.parse(Buffer.concat(data).toString('utf8'))
    if(v&&typeof v==='object'&&!Array.isArray(v))return v
  }catch{}
  throw problem('请求内容不符',400)
}
function publicDsh(dsh){
  const {status,ready,version,plugins,connectors,tools}=dsh.info()
  return {status,ready,version,pluginCount:plugins?.length??0,connectorCount:connectors?.length??0,toolCount:tools?.length??0}
}
function emptyNetworkState(){
  return {
    available:false,
    bots:[],
    edges:[],
    memories:[],
    routingLogs:[],
    stats:{botCount:0,onlineBots:0,edgeCount:0,memoryCount:0,sharedMemoryCount:0,totalRoutes:0,foundRoutes:0,avgHops:0,reuseCount:0},
  }
}
function readNetworkState(hub){
  const net=hub?.network
  if(!net)return emptyNetworkState()
  const raw=typeof net.state==='function'?net.state()
    :typeof net.snapshot==='function'?net.snapshot()
    :typeof net.plazaSummary==='function'?net.plazaSummary()
    :null
  if(!raw||typeof raw!=='object')return emptyNetworkState()
  return {
    available:true,
    bots:Array.isArray(raw.bots)?raw.bots:[],
    edges:Array.isArray(raw.edges)?raw.edges:[],
    memories:Array.isArray(raw.memories)?raw.memories:[],
    routingLogs:Array.isArray(raw.routingLogs)?raw.routingLogs:[],
    stats:raw.stats&&typeof raw.stats==='object'?raw.stats:{},
  }
}
function buildTakeoverUrl(origin,taskId,runId){
  const q=`taskId=${encodeURIComponent(taskId)}&runId=${encodeURIComponent(runId)}&mode=takeover`
  return origin?`${origin}/takeover?${q}`:`/takeover?${q}`
}
function buildPlazaSnapshot(hub,dsh,origin){
  const dshInfo=publicDsh(dsh)
  const netRaw=hub?.network?.plazaSummary?.()??hub?.network?.state?.()??null
  const rawBots=Array.isArray(netRaw?.bots)?netRaw.bots:[]
  const rawEdges=Array.isArray(netRaw?.edges)?netRaw.edges:[]
  const domains=[...new Set(rawBots.flatMap(b=>Array.isArray(b.domains)?b.domains:[]).filter(d=>typeof d==='string'))]
  const bots=rawBots.slice(0,24).map(b=>({
    botId:b.botId,
    displayName:b.displayName||b.botId,
    runtime:b.runtime||'dsh',
    status:b.status||'idle',
    domains:Array.isArray(b.domains)?b.domains:[],
    capabilities:b.capabilities&&typeof b.capabilities==='object'?b.capabilities:undefined,
    stats:b.stats&&typeof b.stats==='object'?b.stats:{},
    memoryCount:Number(b.memoryCount)||0,
    sharedMemoryCount:Number(b.sharedMemoryCount)||0,
  }))
  const edges=[...rawEdges]
    .sort((a,b)=>(Number(b.weight)||0)-(Number(a.weight)||0))
    .slice(0,12)
    .map(e=>({
      fromBot:e.fromBot,
      toBot:e.toBot,
      domain:e.domain,
      weight:Number(e.weight)||0,
      successCount:Number(e.successCount)||0,
      failCount:Number(e.failCount)||0,
      avgLatencyMs:Number(e.avgLatencyMs)||0,
    }))
  const tasks=hub.list().map(t=>({
    taskId:t.taskId,
    runId:t.runId,
    sessionId:t.sessionId,
    turnId:t.runId,
    source:t.source,
    kind:t.kind,
    status:t.status,
    controller:t.controller,
    seq:t.seq,
    blocked:t.blocked===true,
    acknowledged:t.acknowledged===true,
    takeoverUrl:t.status==='waiting_human'||t.status==='human'?buildTakeoverUrl(origin,t.taskId,t.runId):null,
  }))
  const waitingHuman=tasks
    .filter(t=>t.status==='waiting_human')
    .map(t=>({
      taskId:t.taskId,
      runId:t.runId,
      sessionId:t.sessionId,
      status:t.status,
      seq:t.seq,
      takeoverUrl:t.takeoverUrl,
    }))
  const teamSnap=hub.team?.snapshot?.()||{tasks:[],mailbox:[],stats:{}}
  const teamTasks=Array.isArray(teamSnap.tasks)?teamSnap.tasks:[]
  const mailList=Array.isArray(teamSnap.mailbox)?teamSnap.mailbox:[]
  const streamRows=typeof hub.streamEvents==='function'?hub.streamEvents(0):[]
  const seq=streamRows.length?streamRows[streamRows.length-1].seq:tasks.reduce((m,t)=>Math.max(m,Number(t.seq)||0),0)
  return {
    nodeCard:{
      nodeId:'botgo-local',
      botId:bots[0]?.botId||'botgo-dsh',
      displayName:'BotGo Local Runtime',
      runtime:'dsh',
      protocol:'botgo.peer/2',
      status:dshInfo.ready?'online':(dshInfo.status==='starting'?'idle':'offline'),
      domains,
      capabilities:{
        skills:[],
        tools:dshInfo.toolCount,
        plugins:dshInfo.pluginCount,
        topics:['browser-takeover','dsh-runtime','team-dag'],
      },
      takeoverUrl:origin?`${origin}/takeover?mode=takeover`:'/takeover?mode=takeover',
    },
    tasks,
    waitingHuman,
    team:{
      summary:teamSnap.stats&&typeof teamSnap.stats==='object'?teamSnap.stats:{},
      dag:teamTasks.map(t=>({
        taskId:t.taskId,
        status:t.status,
        deps:Array.isArray(t.deps)?t.deps:[],
        assignee:t.assignee||t.executorId||null,
        acceptor:t.acceptor||t.acceptorId||null,
        version:t.version??1,
        attempts:t.attempts??0,
      })),
    },
    mailbox:{
      total:mailList.length,
      pending:mailList.filter(m=>m.state==='queued').length,
      delivered:mailList.filter(m=>m.state==='delivered').length,
      acked:mailList.filter(m=>m.state==='acked').length,
    },
    network:{
      available:Boolean(hub?.network),
      bots,
      edges,
      stats:netRaw?.stats&&typeof netRaw.stats==='object'?netRaw.stats:{botCount:bots.length,edgeCount:rawEdges.length},
    },
    seq,
    at:Date.now(),
  }
}
const allowedPanels=new Set(['agent','overview','todos','portals','studio','cases','ops','hilog','sessions'])

export async function serve({profile,bundle,dshFactory=createDsh,pool,leaseMs,onStop}={}){
  const root=profileRoot(profile),unlock=exclusive(root)
  let origin,hub,dsh,command,closing,stopped=false
  const cua=createCuaGate()
  const openFeeds=new Set()
  const server=createServer({maxHeaderSize:8192,requestTimeout:12000},(req,res)=>{
    const reply=(status,data,contentType='application/json; charset=utf-8')=>{
      res.writeHead(status,{...textHeaders,'Content-Type':contentType})
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))
    }
    async function route(){
      if(!hub||stopped)throw problem('工作台未就绪',503)
      const h=req.headers
      if(h.host!==new URL(origin).host||h.origin&&h.origin!==origin||
         (h['sec-fetch-site']&&!['same-origin','none'].includes(h['sec-fetch-site'])))throw problem('仅限本机工作台',403)
      if(!req.url.startsWith('/')||req.url.startsWith('//'))throw problem('路径不符',400)
      const url=new URL(req.url,origin)
      const path=url.pathname
      const file=staticFiles.get(path)
      if(file&&req.method==='GET')return reply(200,readFileSync(new URL('./web/'+file,import.meta.url)),types[file.split('.').at(-1)])
      if(h['x-botgo-view']!=='workspace')throw problem('仅限 BotGo 工作台',403)
      if(req.method==='GET'){
        if(path==='/api/state')return reply(200,{product:'BotGo',version:'0.3.0',dsh:publicDsh(dsh),cua:cua.status(),viewport,
          tasks:hub.list(),protocol:'botgo.peer/1'})
        if(path==='/api/team/state')return reply(200,hub.team.snapshot())
        if(path==='/api/network/state')return reply(200,readNetworkState(hub))
        if(path==='/api/plaza/snapshot')return reply(200,buildPlazaSnapshot(hub,dsh,origin))
        if(path==='/api/events'){
          const wantsSse=(h.accept||'').includes('text/event-stream')||url.searchParams.get('stream')==='1'
          const rawCursor=h['last-event-id']??url.searchParams.get('lastEventId')??url.searchParams.get('after')??'0'
          const after=Number(rawCursor)
          if(!Number.isSafeInteger(after)||after<0)throw problem('无效的事件游标',400)
          const id=url.searchParams.get('taskId'),run=url.searchParams.get('runId')
          if(!wantsSse){
            const t=hub.get(id)
            if(!t||t.runId!==run)throw problem('找不到此次执行',404)
            return reply(200,{...correlation(t),events:hub.events(id,after)})
          }
          let taskMatch=null
          if(id){
            const t=hub.get(id)
            if(!t||t.runId!==run)throw problem('找不到此次执行',404)
            taskMatch=t
          }
          res.writeHead(200,{...textHeaders,'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive','X-Accel-Buffering':'no'})
          req.setTimeout?.(0);res.setTimeout?.(0)
          res.flushHeaders?.()
          res.write(': connected\n\n')
          openFeeds.add(res)
          const writeSse=(evId,evName,payload)=>{
            if(res.destroyed||res.writableEnded)return
            res.write(`id: ${evId}\nevent: ${evName}\ndata: ${JSON.stringify(payload)}\n\n`)
          }
          let sentSeq=after
          let unsub
          if(taskMatch){
            for(const ev of hub.events(taskMatch.taskId,after)){
              sentSeq=Math.max(sentSeq,ev.seq)
              writeSse(ev.seq,ev.type,ev)
            }
            unsub=hub.subscribe((task,ev)=>{
              if(task.taskId===taskMatch.taskId&&task.runId===taskMatch.runId&&ev.seq>sentSeq){
                sentSeq=ev.seq
                writeSse(ev.seq,ev.type,ev)
              }
            })
          }else{
            for(const row of hub.streamEvents(after)){
              sentSeq=Math.max(sentSeq,row.seq)
              writeSse(row.seq,row.type,row.payload)
            }
            unsub=hub.subscribeStream(row=>{
              if(row.seq>sentSeq){
                sentSeq=row.seq
                writeSse(row.seq,row.type,row.payload)
              }
            })
          }
          const ping=setInterval(()=>{if(!res.destroyed&&!res.writableEnded)res.write(': ping\n\n')},15000)
          ping.unref?.()
          const cleanup=()=>{clearInterval(ping);unsub?.();openFeeds.delete(res)}
          req.once('close',cleanup)
          res.once('close',cleanup)
          return
        }
        const id=url.searchParams.get('taskId'),run=url.searchParams.get('runId')
        const t=hub.get(id)
        if(!t||t.runId!==run)throw problem('找不到此次执行',404)
        if(path==='/api/frame'){
          const image=await hub.capture(id,run,url.searchParams.get('pageId'))
          return reply(200,image,'image/jpeg')
        }
      }
      if(req.method!=='POST')throw problem('接口不存在',404)
      if(h.origin!==origin)throw problem('需要从当前工作台操作',403)
      const json=await body(req)
      const {taskId:id,runId:run,pageId,claim}=json
      if(path==='/api/new'){
        const key=checkId(json.requestId||randomUUID())
        const result=hub.create({taskId:'bg-'+key.slice(0,64),runId:'run-'+key.slice(0,64),sessionId:'s-'+key.slice(0,64),
          source:'web',nodeId:'web',kind:json.kind})
        return reply(result.duplicate?200:201,result)
      }
      if(path==='/api/open'){
        if(!allowedPanels.has(json.panel))throw problem('未知面板',400)
        return reply(200,await dsh.open({panel:json.panel}))
      }
      if(path==='/api/emergency-stop')return reply(200,cua.emergencyStop())
      if(path==='/api/team/tasks')return reply(201,{task:hub.team.addTask(json)})
      if(path==='/api/team/tasks/complete')return reply(200,{task:hub.team.completeExecution(json.taskId,json)})
      if(path==='/api/team/tasks/accept')return reply(200,{task:hub.team.acceptTask(json.taskId,json)})
      if(path==='/api/team/tasks/reject')return reply(200,{task:hub.team.rejectTask(json.taskId,json)})
      if(path==='/api/team/mailbox/send'){
        const result=hub.mailbox.send(json)
        return reply(result.duplicate?200:201,result)
      }
      if(path==='/api/team/mailbox/deliver')return reply(200,hub.mailbox.deliver(json.id??json.deliveryKey,{recipient:json.recipient}))
      if(path==='/api/team/mailbox/ack')return reply(200,hub.mailbox.ack(json.id??json.deliveryKey,{recipient:json.recipient,note:json.note}))
      if(path==='/api/network/route'){
        const net=hub?.network
        if(!net||typeof net.route!=='function'){
          return reply(200,{available:false,found:false,matchedBot:null,targetBot:null,path:[],hops:0,confidence:0,referredBy:null,candidates:[]})
        }
        if(typeof json.domain!=='string'||!json.domain.trim())throw problem('缺少路由领域 domain',400)
        const result=await net.route({
          domain:json.domain.trim(),
          fromBot:typeof json.fromBot==='string'&&json.fromBot.trim()?json.fromBot.trim():undefined,
          maxHops:Number.isSafeInteger(json.maxHops)?json.maxHops:undefined,
          visited:Array.isArray(json.visited)?json.visited.filter(v=>typeof v==='string'):undefined,
          pattern:typeof json.pattern==='string'&&json.pattern.trim()?json.pattern.trim():undefined,
          taskId:typeof json.taskId==='string'&&json.taskId.trim()?json.taskId.trim():undefined,
          recordReuse:typeof json.recordReuse==='boolean'?json.recordReuse:undefined,
        })
        return reply(200,{available:true,...result})
      }
      const t=hub.get(id)
      if(!t||t.runId!==run)throw problem('任务已变化',409)
      switch(path){
        case '/api/cancel':return reply(200,{task:await hub.cancel(id,run)})
        case '/api/take':return reply(200,await hub.take(id,run,pageId))
        case '/api/input':return reply(200,await hub.input(id,run,json))
        case '/api/pulse':return reply(200,hub.pulse(id,run,claim))
        case '/api/drop':return reply(200,hub.drop(id,run,claim))
        case '/api/return':return reply(200,{task:await hub.giveBack(id,run,json)})
        default:throw problem('接口不存在',404)
      }
    }
    route().catch(e=>{
      if(res.destroyed||res.writableEnded)return
      if(!res.headersSent)reply(e.safe?e.status:500,{error:e.safe?e.message:'本机服务暂不可用，请检查运行状态'})
      else res.end()
    })
  })
  server.headersTimeout=8000
  server.on('clientError',(_e,s)=>s.destroy())
  function close(){
    if(closing)return closing
    stopped=true
    closing=(async()=>{
      try{
        for(const client of openFeeds)client.end()
        const done=server.listening?new Promise(resolve=>server.close(resolve)):Promise.resolve()
        server.closeAllConnections()
        cua.revoke()
        await Promise.allSettled([done,command?.(),hub?.close()||dsh?.stop()])
      }finally{unlock();onStop?.()}
    })()
    return closing
  }
  try{
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
    origin='http://127.0.0.1:'+server.address().port
    dsh=dshFactory({root,bundle,workbenchOrigin:origin})
    hub=createHub({root,dsh,pool,leaseMs})
    command=await openControl(root,async msg=>{
      if(msg.op==='status')return {ok:true,origin,service:'botgo',dsh:publicDsh(dsh)}
      if(msg.op==='stop'){
        if(hub.list().some(t=>!t.receipt))return {ok:false,error:'BUSY'}
        setTimeout(()=>void close(),60)
        return {ok:true}
      }
      if(msg.op==='peer')return createPeerAdapter(hub,{nodeId:checkId(msg.nodeId)}).request(msg.message)
      throw Error('unsupported')
    })
    const ready=dsh.start().catch(()=>dsh.info())
    return {origin,root,hub,dsh,cua,ready,close}
  }catch(e){await close();throw e}
}
