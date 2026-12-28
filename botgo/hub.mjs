import {randomUUID} from 'node:crypto'
import {Ledger, finished, correlation, kinds, problem} from './store.mjs'
import {browserPool} from './browser/provider.mjs'
import {createMailbox} from './team/mailbox.mjs'
import {createTeamScheduler} from './team/scheduler.mjs'
import {createBotNetwork} from './network/index.mjs'

const atEnd = '本次操作已失效，请核对当前任务'
const check=(v,msg=atEnd)=>{if(!v)throw problem(msg)}
const liveLimit=6
const captions={draft:'已生成校样草稿',read:'已重新识别并读回复核内容',submit:'已核实单次提交'}
const viewProof=r=>({id:r.receipt.id,turn:r.receipt.turn,tool:r.tool,
  startSeq:r.receipt.startSeq,callSeq:r.receipt.callSeq,resultSeq:r.receipt.resultSeq,endSeq:r.receipt.endSeq})

/** Each active entry owns one DSH run lineage and at most one Chromium Page.
 * Queue and task state never belong to a Web tab. The tab only leases human input. */
export function createHub({root,dsh,pool=browserPool({root}),leaseMs=18000,teamOptions={},networkOptions={}}) {
  const ledger=new Ledger(root),jobs=new Map()
  const mailbox=createMailbox({ledger})
  const team=createTeamScheduler({ledger,mailbox,...teamOptions})
  const network=createBotNetwork({ledger,team,mailbox,...networkOptions})
  let closing=false
  const current=j=>jobs.get(j.taskId)===j&&!j.signal.aborted&&!closing
  const data=j=>{check(current(j));const t=ledger.get(j.taskId);check(t?.runId===j.runId&&!finished(t.status));return t}
  function change(j,type,detail,patch={}){return ledger.write(data(j),type,detail,patch)}
  const state=(j,status,detail,patch={})=>change(j,status,detail,{status,...patch})
  function clearClaim(j){
    j.owner=null;j.deadline=0
  }
  function waitHuman(j,note,blocked=false){
    if(!current(j))return
    clearClaim(j)
    if(blocked)j.blocked=true
    state(j,'waiting_human',note,{controller:'none',blocked:j.blocked})
  }
  function losePage(j) {
    if(!current(j)||j.blocked)return
    waitHuman(j,'原页面已不可用，已停止推流。请取消本次任务以避免重复提交',true)
    void j.page?.close()
  }
  async function finish(j,status,detail,result){
    if(!current(j))return
    const done=ledger.closeRun(data(j),status,detail,result)
    clearClaim(j)
    jobs.delete(j.taskId)
    j.abort.abort()
    await j.page?.close()
    return done
  }
  function fail(j,error){
    if(!current(j)||j.blocked)return
    const message=error?.safe?error.message:error?.code?.startsWith('DSH_')?'本机 DSH 未完成核验 · '+error.code:'执行中断，未确认成功'
    return finish(j,'failed',message)
  }
  async function step(j,action,fn){
    const t=data(j)
    let invoked=false
    const r=await dsh.run({...correlation(t),action,signal:j.signal,onStep:async request=>{
      check(!invoked&&request.action===action&&current(j)&&!j.blocked)
      request.signal?.throwIfAborted()
      invoked=true
      await fn()
      request.signal?.throwIfAborted()
      check(current(j)&&!j.blocked)
      return {ok:true}
    }})
    check(r?.status==='completed'&&invoked&&r.receipt?.id&&!j.blocked,'DSH 未返回完整的步骤证据')
    if(j.dshSessionId)check(r.dshSessionId===j.dshSessionId,'DSH 原会话发生变化')
    j.dshSessionId=r.dshSessionId
    const previous=data(j)
    change(j,'dsh.'+action,captions[action],{dshSessionId:r.dshSessionId,proofs:[...(previous.proofs||[]),viewProof(r)]})
  }
  async function start(j){
    if(!current(j))return
    const t=state(j,'running','已交给本地 DSH',{controller:'agent'})
    if(t.kind!=='browser'){
      const r=await dsh.run({...correlation(t),prompt:kinds[t.kind],signal:j.signal})
      if(!current(j))return
      check(r?.status==='completed'&&r.receipt?.id&&typeof r.reply==='string'&&r.reply.trim(),'没有可核验的 DSH 答复')
      change(j,'dsh.result','已核对同一会话的工具与回合事件',{dshSessionId:r.dshSessionId,proofs:[viewProof(r)]})
      return finish(j,'completed','任务已完成',{reply:r.reply.slice(0,2600),tool:r.tool})
    }
    const page=await pool.create({onLost:()=>losePage(j)})
    if(!current(j)||j.blocked){await page.close();return}
    j.page=page
    change(j,'page','已创建独立合成页面',{pageId:page.pageId})
    await step(j,'draft',async()=>{j.draft=await page.draft()})
    if(!current(j)||j.blocked)return
    waitHuman(j,'草稿已就绪。接管后修改内容，再交还给 Bot')
  }
  const tracked=new Set()
  function track(p){tracked.add(p);p.then(()=>tracked.delete(p),()=>tracked.delete(p));return p}
  function create(input){
    if(closing)throw problem('主机正在退出',503)
    if(jobs.size>=liveLimit&&!ledger.get(input.taskId))throw problem('同时运行的任务过多，请稍后再试',429)
    const made=ledger.create(input)
    if(made.duplicate)return made
    const abort=new AbortController()
    const j={...correlation(made.task),abort,signal:abort.signal,blocked:false,page:null,owner:null,
      writer:Promise.resolve(),frame:null,serial:0}
    jobs.set(j.taskId,j)
    j.inflight=track(Promise.resolve().then(()=>start(j)).catch(e=>fail(j,e)))
    return made
  }
  function active(id,run){
    const j=jobs.get(id)
    check(j&&j.runId===run&&current(j))
    return j
  }
  function original(j,pageId){
    check(j.page&&j.page.pageId===pageId&&!j.blocked,'原页面标记不匹配或已暂停')
  }
  function owns(j,who){
    if(j.owner&&Date.now()>=j.deadline)waitHuman(j,'接管连接超时，请重新确认控制权')
    check(who&&j.owner===who&&data(j).status==='human'&&!j.blocked,'当前窗口没有控制权')
    j.deadline=Date.now()+leaseMs
  }
  async function take(id,run,pageId){
    const j=active(id,run)
    original(j,pageId)
    check(!j.taking&&!j.owner&&['running','waiting_human'].includes(data(j).status),'当前不可接管')
    j.taking=true
    try{
      change(j,'pause_requested','等待在途操作结束')
      await j.inflight
      await j.writer
      original(j,pageId)
      check(data(j).status==='waiting_human'&&!j.owner)
      j.owner=randomUUID();j.serial=0;j.edited=false
      j.deadline=Date.now()+leaseMs
      const task=state(j,'human','当前窗口已取得操作权',{controller:'human'})
      return {task,claim:j.owner}
    }finally{j.taking=false}
  }
  async function input(id,run,{claim,pageId,serial,action}){
    const j=active(id,run)
    original(j,pageId);owns(j,claim)
    check(!j.draining&&Number.isSafeInteger(serial)&&serial===j.serial+1,'输入顺序不符，请重新接管')
    j.serial=serial
    const p=j.writer.then(async()=>{
      owns(j,claim)
      await j.page.act(action)
      owns(j,claim)
      if(!j.edited){
        change(j,'interaction','已收到人工输入，内容不写入事件')
        j.edited=true
      }
      return {applied:serial}
    })
    j.writer=p.catch(()=>{})
    try{return await p}catch(error){
      if(current(j)&&j.owner===claim)waitHuman(j,'输入未确认，请核对页面后再接管')
      throw error
    }
  }
  function pulse(id,run,claim){
    const j=active(id,run)
    owns(j,claim)
    return {healthy:true}
  }
  function drop(id,run,claim){
    const j=active(id,run)
    if(claim&&j.owner===claim)waitHuman(j,'接管窗口已断开，等待重新接管')
    return {stopped:true}
  }
  async function resume(j){
    let value
    await step(j,'read',async()=>{value=await j.page.read()})
    if(!current(j)||j.blocked)return
    if(!value?.trim()||value===j.draft){
      waitHuman(j,'未发现有效修改，请重新接管并填写新的校样文字')
      return
    }
    check(!j.submitting,'已发起提交，不会重复操作')
    // The intent is durable before dispatch. Cancellation is not reported as successful
    // once a submit may already be on its way.
    j.submitting=true
    state(j,'submitting','同页标记和人工修改已核对，正在提交')
    let result
    await step(j,'submit',async()=>{result=await j.page.submit(value)})
    check(result&&result.pageId===j.page.pageId&&result.submissions===1,'无法确认提交次数')
    return finish(j,'completed','已在同一页面提交 1 次',{pageId:result.pageId,verified:true,changed:true,submissions:1})
  }
  async function giveBack(id,run,{claim,pageId}){
    const j=active(id,run)
    owns(j,claim);original(j,pageId)
    check(!j.draining,'交还已在进行')
    j.draining=true
    try{
      await j.writer
      owns(j,claim)
      clearClaim(j)
      const t=state(j,'returning','人工控制已释放，Bot 正在重读原页',{controller:'agent'})
      j.inflight=track(resume(j).catch(e=>fail(j,e)))
      return t
    }finally{j.draining=false}
  }
  async function capture(id,run,pageId){
    const j=active(id,run)
    original(j,pageId)
    j.frame??=j.page.capture().finally(()=>{j.frame=null})
    try{
      const buf=await j.frame
      original(j,pageId);data(j)
      return buf
    }catch(error){
      if(current(j)&&j.owner)waitHuman(j,'画面断流，已收回控制权')
      throw error
    }
  }
  async function cancel(id,run){
    const t=ledger.get(id)
    check(t&&t.runId===run)
    if(finished(t.status))return t
    const j=active(id,run)
    check(!j.submitting||j.blocked,'正在确认提交，不能将未知结果标记为已取消')
    return finish(j,j.submitting?'interrupted':'cancelled',j.submitting?'提交状态待核对，未重新提交':'已取消，后续回调将被忽略')
  }
  const watch=setInterval(()=>{
    for(const j of jobs.values())if(j.owner&&Date.now()>=j.deadline)waitHuman(j,'控制连接超时，请重新接管')
  },Math.min(1000,leaseMs))
  watch.unref()
  return {
    create,get:id=>ledger.get(id),list:()=>ledger.list(),events:(...a)=>ledger.events(...a),
    subscribe:f=>ledger.subscribe(f),streamEvents:(...a)=>ledger.streamEvents(...a),
    subscribeStream:f=>ledger.subscribeStream(f),team,mailbox,network,
    ack:(...a)=>ledger.ack(...a),cancel,capture,take,input,pulse,drop,giveBack,
    async close(){
      if(closing)return
      clearInterval(watch)
      team.close()
      const cleanup=[...jobs.values()].map(j=>finish(j,'interrupted','宿主退出，请核对原任务，不会自动重放'))
      closing=true
      await Promise.allSettled(cleanup)
      await Promise.allSettled([dsh.stop(),pool.close()])
      await Promise.allSettled([...tracked])
      ledger.close()
    },
  }
}
