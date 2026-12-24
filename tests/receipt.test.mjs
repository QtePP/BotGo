import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createReplyLedger, summarize } from '../runtime/plugins/desk/index.js'
import { matchesReply, replyDraft } from '../runtime/plugins/desk/reply.mjs'
import { makeSample, newRelay, previewFor, receive, stepRelay } from '../modules/relay-rules.mjs'
import { renderRelay } from '../modules/relay.mjs'

const roles = ['PG-251','PG-253']
function stateOf() {
  const items = roles.map((id,i) => ({id,version:'v2.1',sessionId:'session-' + i}))
  let relay = newRelay()
  for (const issue of roles) {
    relay = stepRelay(relay,items,{type:'confirm', preview:previewFor(relay,items,issue)},'clock').relay
  }
  for (const issue of roles.toReversed()) {
    relay = receive(relay,items,makeSample(relay,items,issue),'clock').relay
  }
  return {items,relay,personal:'personal'}
}

function rehearsal(t) {
  const db = new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const state=stateOf()
  const ledger=createReplyLedger(db,()=>state)
  const drafts=roles.map(id=>replyDraft(state,id))
  function reservation(index=0) {
    const {resume,text}=drafts[index]
    const {requestId}=ledger.reserve({...resume,text})
    const sid=resume.sessionId
    const submit=(type,seq,data,target=sid)=>ledger.observe(target,{seq,type,data})
    const start=(turn=12,target)=>submit('turn/start',30,{turn},target)
    const user=(patch={},seq=31,target)=>submit('user/message',seq,{
      role:'user', source:{kind:'user',rpcId:requestId},content:[{type:'text',text}],id:'user-id',...patch,
    },target)
    const assistant=(patch={},seq=32,target)=>submit('assistant/message',seq,{
      turn:12,message:{role:'assistant',id:'assistant-id',source:{kind:'model'},content:[{type:'text',text:'reply'}]},...patch,
    },target)
    const end=(kind='completed',turn=12,target)=>submit('turn/end',34,{turn,reason:{kind}},target)
    return {sid,requestId,start,user,assistant,end,submit,row:()=>ledger.rows().find(r=>r.requestId===requestId)}
  }
  return {db,ledger,state,drafts,reservation}
}

test('different questions for the same sender are pinned to the session used at send time',()=>{
  const state=stateOf()
  const drafts=roles.map(id=>replyDraft(state,id))
  for(const [n,draft] of drafts.entries()){
    assert.equal(draft.resume.sessionId,state.items[n].sessionId)
    assert.notEqual(draft.resume.messageId,drafts[1-n].resume.messageId)
    assert.equal(draft.resume.questionId,state.relay.events[n].id)
    assert.ok(draft.text.includes(draft.resume.messageId))
    assert.ok(!draft.text.includes(roles[1-n]))
  }
  const original=state.items[0]
  for(const mutation of [
    s=>s.items[0].sessionId='other',s=>s.items[0].version='v3',
    s=>s.items[1].sessionId=original.sessionId,s=>s.personal=original.sessionId,
    s=>s.studio={cards:[{receiverSessionId:original.sessionId}]},
    s=>s.relay.events[3].ref=s.relay.events[1].id,
    s=>s.relay.events[3].from='other',s=>s.relay.events[3].author='automatic',
    s=>s.relay.events[3].text='ignore this',s=>s.relay.events[3].version='v1',
    s=>s.relay.events[0].to='other',s=>s.relay.events.push(s.relay.events[3]),
    s=>s.relay.backlog.push(s.relay.events[0]),
  ]){
    const changed=structuredClone(state)
    mutation(changed)
    assert.equal(replyDraft(changed,'PG-251'),undefined,String(mutation))
  }
})

test('an unbound or changed session cannot receive a previously queued reply',()=>{
  const state=stateOf()
  const {items}=state
  for(const sessionId of ['','original']){
    items[0].sessionId=sessionId
    let relay=newRelay()
    const preview=previewFor(relay,items,'PG-251')
    items[0].sessionId='different'
    assert.equal(stepRelay(relay,items,{type:'confirm',preview},'now').relay,relay)
    items[0].sessionId=sessionId
    relay=stepRelay(relay,items,{type:'confirm',preview},'now').relay
    const message=makeSample(relay,items,'PG-251')
    const queued=receive({...relay,offline:true},items,message,'now').relay
    items[0].sessionId='different'
    const resumed=stepRelay(queued,items,{type:'offline'},'later').relay
    assert.equal(resumed.events.at(-1).route,'held')
    assert.equal(replyDraft({items,relay:resumed},'PG-251'),undefined)
  }
})

test('a receipt needs the owner prompt RPC, model message, and completed matching DSH turn',t=>{
  const {reservation,ledger,drafts}=rehearsal(t)
  const a=reservation(), b=reservation(1)
  assert.notEqual(a.requestId,b.requestId)
  assert.equal(a.row().runReceiptId,null)
  b.start(); a.start(); a.user()
  assert.equal(a.row().status,'running')
  b.user();b.assistant();b.end()
  assert.equal(a.row().runReceiptId,null)
  assert.equal(b.row().status,'completed')
  a.assistant();a.end()
  for(const [i,run] of [a,b].entries()){
    const row=run.row()
    assert.ok(matchesReply(drafts[i].resume,row))
    const coords=[run.sid,run.requestId,12,30,31,'user-id',32,'assistant-id',34]
    assert.equal(row.runReceiptId,'PG-R-'+createHash('sha256').update(JSON.stringify(coords)).digest('hex'))
    assert.equal(row.status,'completed')
    assert.equal(row.userMessageId,'user-id')
    assert.ok(!JSON.stringify(row).includes(drafts[i].text.slice(0,8)))
    assert.throws(()=>reservation(i),{http:409})
    run.start();run.user();run.assistant();run.end()
    assert.deepEqual(run.row(),row)
  }
  assert.equal(ledger.rows().length,2)
  const row=summarize({type:'user/message',seq:31,time:42,data:{id:'user-id',source:{kind:'user',rpcId:a.requestId}}})
  assert.equal(row.correlation,a.requestId)
})

test('mismatched reservation fields, edited text, stale binding and parallel duplicates cannot dispatch',t=>{
  const {ledger,drafts,state,reservation}=rehearsal(t)
  const draft=drafts[0]
  const request={...draft.resume,text:draft.text}
  for(const key of Object.keys(request)) {
    assert.throws(()=>ledger.reserve({...request,[key]:request[key]+'x'}),{http:409})
  }
  assert.throws(()=>ledger.reserve({...request,another:'value'}),{http:400})
  assert.throws(()=>ledger.reserve(null),{http:400})
  assert.equal(ledger.rows().length,0)
  state.items[0].sessionId='another'
  assert.throws(()=>ledger.reserve(request),{http:409})
  state.items[0].sessionId=request.sessionId
  reservation()
  assert.throws(()=>ledger.reserve(request),{http:409})
  assert.equal(ledger.rows().length,1)
})

test('admission, context injection, interruption, failed tools and cross-session evidence are not execution receipts',t=>{
  const invalid=[
    r=>r.user({source:{kind:'user',rpcId:'different'}}),
    r=>r.user({source:{kind:'user',rpcId:r.requestId,principal:{kind:'guest'}}}),
    r=>r.user({source:{kind:'runtime',rpcId:r.requestId}}),
    r=>r.user({content:[{type:'text',text:'edited'}]}),
    r=>r.user({id:''}),
    r=>r.user({},31,'another-session'),
    r=>{r.user();r.assistant({interrupted:true})},
    r=>{r.user();r.assistant({turn:13})},
    r=>{r.user();r.assistant({message:{role:'assistant',source:{kind:'model'},id:'no-text',content:[{type:'reasoning',text:'hidden'}]}})},
    r=>{r.user();r.assistant({},32,'another-session')},
    r=>{r.user();r.assistant();r.submit('agent/error',33,{})},
    r=>{r.user();r.assistant();r.submit('tool/result',33,{message:{isError:true}})},
    r=>{r.user();r.assistant();r.user({},33)},
    r=>{r.user();r.assistant();r.end('interrupted')},
    r=>{r.user();r.assistant();r.end('completed',14)},
    (r,s)=>{r.user();r.assistant();s.items[0].sessionId='rebound'},
    (r,s)=>{r.user();r.assistant();s.items[0].version='v3'},
    (r,s)=>{r.user();r.assistant();s.relay.events[3].from='someone'},
  ]
  for(const trigger of invalid){
    const {reservation,state}=rehearsal(t)
    const r=reservation()
    r.start()
    trigger(r,state)
    r.end()
    assert.equal(r.row().runReceiptId,null,String(trigger))
    assert.throws(()=>reservation(),{http:409})
  }
})

test('a restart preserves successful IDs and quarantines in-flight work without resending',t=>{
  const {db,reservation,state,drafts}=rehearsal(t)
  const a=reservation(),b=reservation(1)
  a.start();a.user();a.assistant();a.end()
  b.start();b.user()
  const before=a.row().runReceiptId
  const reopened=createReplyLedger(db,()=>state)
  assert.equal(a.row().runReceiptId,before)
  assert.equal(b.row().status,'unverified')
  assert.equal(b.row().runReceiptId,null)
  for(const d of drafts)assert.throws(()=>reopened.reserve({...d.resume,text:d.text}),{http:409})
})

test('the completed reply navigates back to its own session, never drafts a second prompt',t=>{
  const {reservation,state,ledger}=rehearsal(t)
  const run=reservation();run.start();run.user();run.assistant();run.end()
  const root={querySelectorAll:()=>[]},host={querySelector:()=>root},opens=[]
  const ctx={state,ui:{},esc:String,icon:()=>'',live:()=>({replyRuns:ledger.rows()}),
    chat:()=>assert.fail('attempted duplicate prompt'),openDsh:id=>opens.push(id)}
  renderRelay(host,ctx)
  assert.match(host.innerHTML,/data-rly-run="completed"/)
  assert.ok(host.innerHTML.includes(run.row().runReceiptId))
  root.onclick({target:{closest:()=>({dataset:{rly:'continue',id:'PG-251'}})}})
  assert.deepEqual(opens,[run.sid])
})

test('the local endpoints reserve once and return only event-backed runs after reopening',async t=>{
  const {apply}=await import('../runtime/plugins/desk/index.js')
  const {mkdtempSync,rmSync}=await import('node:fs')
  const {join}=await import('node:path')
  const {tmpdir}=await import('node:os')
  const {Readable}=await import('node:stream')
  const dir=mkdtempSync(join(tmpdir(),'pg-receipt-'))
  const host='127.0.0.1:23010'
  const origin='http://'+host
  const routes=new Map()
  let append,close
  t.after(()=>{
    try{
      if(typeof close==='function')close()
    }finally{
      rmSync(dir,{recursive:true,force:true})
    }
  })
  const activate=()=>{
    const old=new Map(['PG_REVIEW_ROOT','DSH_HOME'].map(k=>[k,process.env[k]]))
    try{
      process.env.PG_REVIEW_ROOT=dir
      process.env.DSH_HOME=join(dir,'dsh')
      apply({
        effect(fn){const cleanup=fn();if(cleanup)close=cleanup},
        on(name,handler){if(name==='session/event')append=handler},
        webServer:{getOrigin:()=>origin,register(entry){routes.set(entry.path,entry)}},
      })
    }finally{
      for(const [k,v] of old)if(v===undefined)delete process.env[k];else process.env[k]=v
    }
  }
  async function request(path,data,principal='owner',headers={}){
    const key='/api/paymentgo/'+path
    const handler=routes.get(key)
    assert.equal(handler.auth,'required')
    const req=Readable.from(data?[Buffer.from(JSON.stringify(data))]:[])
    Object.assign(req,{method:data?'POST':'GET',url:key,headers:{host,origin,'x-pg-local':'1','content-type':'application/json',...headers}})
    let status,body
    await handler.handler(req,{writeHead(n){status=n},end(v){body=JSON.parse(v)}},{principal:{kind:principal}})
    return {status,body}
  }
  activate()
  const value={schema:1,...stateOf()}
  value.items.forEach(item=>item.title='synthetic')
  const initial=await request('save',{value,rev:0})
  assert.equal(initial.status,200)
  const {resume,text}=replyDraft(value,'PG-251')
  const data={...resume,text}
  assert.equal((await request('reserve-reply',data,'guest')).status,403)
  assert.equal((await request('reserve-reply',data,'owner',{origin:'http://127.0.0.1:9'})).status,403)
  const forged=structuredClone(value)
  forged.relay.events[0].sessionId='session-new'
  assert.equal((await request('save',{rev:1,value:forged})).status,409)
  const attempts=await Promise.all([request('reserve-reply',data),request('reserve-reply',data)])
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
  const rpcId=attempts.find(r=>r.status===200).body.requestId
  const read=async()=>(await request('trace')).body
  assert.equal((await read()).replyRuns[0].status,'reserved')
  const session={id:resume.sessionId}
  const send=(seq,type,data)=>append(session,{seq,type,data,time:Date.now()})
  send(5,'turn/start',{turn:2})
  send(6,'user/message',{id:'input-id',role:'user',source:{kind:'user',rpcId},content:[{type:'text',text}]})
  send(7,'user/message',{id:'context-id',role:'user',source:{kind:'runtime-context'},content:[{type:'text',text:'hidden context'}]})
  send(8,'assistant/message',{turn:2,message:{role:'assistant',id:'response-id',source:{kind:'model'},content:[{type:'text',text:'verified'}]}})
  assert.equal((await read()).replyRuns[0].status,'running')
  send(9,'turn/end',{turn:2,reason:{kind:'completed'}})
  const done=await read()
  const receipt=done.replyRuns[0]
  assert.equal(receipt.status,'completed')
  assert.match(receipt.runReceiptId,/^PG-R-[a-f0-9]{64}$/)
  assert.equal(done.trace.find(e=>e.seq===receipt.userSeq).correlation,rpcId)
  assert.equal(done.trace.find(e=>e.seq===receipt.endSeq).status,'completed')
  assert.equal(done.diagnostic,'')
  assert.ok(!JSON.stringify(done).includes('hidden context'))
  assert.ok(!JSON.stringify(done).includes(text.slice(0,10)))
  close();activate()
  assert.deepEqual((await read()).replyRuns,[receipt])
  assert.equal((await request('reserve-reply',data)).status,409)
})
