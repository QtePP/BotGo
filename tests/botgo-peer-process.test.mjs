/** Actual CLI, local control transport, HTTP host and SQLite, with synthetic
 * browser and DSH drivers. No remote relay or production profile is used. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { serve } from '../botgo/server.mjs'
import { correlation, finished } from '../botgo/store.mjs'

const command=fileURLToPath(new URL('../botgo/peer.mjs',import.meta.url))
const summary='本地工作台共 **51** 项需求，已完成 10 项，执行中 34 项，待我处理 3 项，等待协作 4 项。'
const frame=(key,op,fields={})=>({op,...key,...fields})
const task=(key,kind)=>frame(key,'submit',{kind})
function cli(root,nodeId) {
  return async (messages,exit=0,extra=[])=>{
    const proc=spawn(process.execPath,[command,'--profile',root,'--node',nodeId,...extra],{
      stdio:['pipe','pipe','pipe'],cwd:root,windowsHide:true,
      env:{HOME:root,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{})},
      timeout:10000,
    })
    const closed=once(proc,'close')
    let out='',err=''
    proc.stdout.setEncoding('utf8').on('data',s=>{out+=s})
    proc.stderr.setEncoding('utf8').on('data',s=>{err+=s})
    proc.stdin.end(messages.map(v=>typeof v==='string'?v:JSON.stringify(v)).join('\n')+'\n')
    const [code,signal]=await closed
    assert.equal(signal,null)
    assert.equal(err,'')
    assert.equal(code,exit)
    assert(!out.includes(root))
    assert(!out.includes('LOCAL_ONLY'))
    const results=out.trim().split('\n').map(line=>JSON.parse(line))
    assert.equal(results.length,messages.length)
    return results
  }
}
async function web(origin,op,body) {
  const response=await fetch(origin+'/api/'+op,{
    method:body?'POST':'GET',
    headers:{'X-BotGo-View':'workspace','Content-Type':'application/json',Origin:origin},
    body:body?JSON.stringify(body):undefined,
    redirect:'error',signal:AbortSignal.timeout(3000),
  })
  assert.equal(response.ok,true)
  return response.json()
}

async function waitFor(hub,id,predicate){
  const now=hub.get(id)
  if(now&&predicate(now))return now
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{unsub();reject(Error('No matching lifecycle transition'))},5000)
    const unsub=hub.subscribe(t=>{
      if(t.taskId===id&&predicate(t)){clearTimeout(timer);unsub();resolve(t)}
    })
  })
}

test('Two stdio submitters share exactly one Web/SQLite task lineage, with same-page human control and ACK after restart', {timeout:30000},async t=>{
  const profile=mkdtempSync(join(tmpdir(),'botgo-peer-stdio-'))
  t.after(()=>rmSync(profile,{force:true,recursive:true}))
  const steps=[]
  let creates=0,submits=0
  const config={
    profile,
    dshFactory:()=>({
      start:async()=>{},stop:async()=>{},info:()=>({ready:true,status:'synthetic'}),
      async run({taskId,action,sessionId,onStep,signal}){
        steps.push([taskId,action??'report'])
        if(action)await onStep({action,signal})
        return {status:'completed',dshSessionId:'local-'+sessionId,tool:action?'botgo_browser_step':'paymentgo_report',
          reply:action?'ok':summary+'\nLOCAL_ONLY',
          receipt:{id:'synthetic-'+steps.length,turn:steps.length,startSeq:1,callSeq:3,resultSeq:4,endSeq:6}}
      },
    }),
    pool:{
      async create(){
        let value=''
        const pageId='proof-'+(++creates)
        return {pageId,async close(){},async draft(){value='LOCAL_ONLY';return value},
          async act(action){value=action.text},async read(){return value},
          async submit(content){
            assert.equal(content,'LOCAL_ONLY_CHANGED')
            assert.equal(value,content)
            return {pageId,submissions:++submits}
          }}
      },
      async close(){},
    },
  }
  let host=await serve(config)
  t.after(async()=>host.close())
  await host.ready
  const a=cli(profile,'node1'),b=cli(profile,'node2')
  const k={taskId:'task-1',runId:'run-1',sessionId:'ss-1'}
  const j={taskId:'task-2',runId:'run-2',sessionId:'ss-2'}
  const [[first],[retry],[second]]=await Promise.all([
    a([task(k,'browser')]),a([task(k,'browser')]),b([task(j,'report')]),
  ])
  assert(first.ok&&second.ok&&retry.ok)
  assert.notEqual(first.duplicate,retry.duplicate)
  const waiting=await waitFor(host.hub,k.taskId,t=>t.status==='waiting_human')
  const report=await waitFor(host.hub,j.taskId,t=>finished(t.status))
  assert.equal(report.status,'completed')
  const [{tasks}]=await Promise.all([web(host.origin,'state')])
  assert.equal(tasks.length,2)
  assert.deepEqual(correlation(tasks.find(t=>t.kind==='browser')),{...k,nodeId:'node1'})
  const [{error}, {task:reported}]=await b([frame(k,'status'),frame(j,'status')],2)
  assert.equal(error,'NO_MATCH')
  assert.equal(reported.result.reply,summary)
  const page={...k,pageId:waiting.pageId}
  const grabbed=await web(host.origin,'take',page)
  const human={...page,claim:grabbed.claim}
  await web(host.origin,'input',{...human,serial:1,action:{text:'LOCAL_ONLY_CHANGED'}})
  await web(host.origin,'return',human)
  const done=await waitFor(host.hub,k.taskId,t=>finished(t.status))
  assert.equal(done.status,'completed')
  const [proof]=await a([frame(k,'events',{after:waiting.seq})])
  assert.equal(proof.events[0].seq,waiting.seq+1)
  assert(proof.events.every(e=>e.taskId===k.taskId&&e.nodeId==='node1'))
  assert.equal(proof.task.result.pageId,waiting.pageId)
  assert.equal(proof.task.result.submissions,1)
  assert.equal(proof.task.acknowledged,false)
  assert.equal(creates,1)
  assert.equal(submits,1)
  const receiptId=proof.task.receipt.receiptId
  const ack=frame(k,'ack',{receiptId})
  await host.close()
  host=await serve(config)
  await host.ready
  const [replay,confirmed,repeated]=await a([task(k,'browser'),ack,ack])
  assert.equal(replay.task.receipt.receiptId,receiptId)
  assert.equal(replay.duplicate,true)
  assert(confirmed.task.acknowledged&&!confirmed.duplicate&&repeated.duplicate)
  assert.deepEqual(steps.filter(v=>v[0]===k.taskId).map(v=>v[1]),['draft','read','submit'])
  assert.equal(submits,1)
  const [plain]=await b(['汇报进度'],0,['--delivery','report-3'])
  assert.equal(plain.task.result.reply,summary)
  assert.equal(plain.task.status,'completed')
  const [again]=await b(['汇报进度'],0,['--delivery','report-3'])
  assert.equal(again.duplicate,true)
  assert.equal(again.task.receipt.receiptId,plain.task.receipt.receiptId)
  assert.equal(steps.length,5)
})
