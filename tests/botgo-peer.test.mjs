import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { Ledger, correlation } from '../botgo/store.mjs'
import { createPeerAdapter, peerProtocol } from '../botgo/peer-contract.mjs'
import { frames, runPeer } from '../botgo/peer.mjs'

const key=n=>({taskId:'t-'+n,sessionId:'s-'+n,runId:'r-'+n})
const msg=(n,op='submit',extra={})=>({op,...key(n),...(op==='submit'?{kind:'browser'}:{}),...extra})
const inspect='本地演练 · 已读取本会话内存计数。当前计数为 **0**。没有发起真实支付。'
function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'botgo-peer-'))
  let ledger=new Ledger(root), executions=0
  t.after(()=>{ledger.close();rmSync(root,{recursive:true,force:true})})
  // Use the actual ledger with no OS/browser/model/remote effects.
  const hub={
    create(x) {
      const r=ledger.create(x)
      if (!r.duplicate) executions++
      return r
    },
    get:id=>ledger.get(id),
    events:(...args)=>ledger.events(...args),
    cancel(id,runId) {
      const task=ledger.get(id)
      assert.equal(task.runId,runId)
      return ledger.closeRun(task,'cancelled','被取消')
    },
    ack:(...args)=>ledger.ack(...args),
  }
  const peer=nodeId=>createPeerAdapter(hub,{nodeId})
  return {hub,root,peer,call:peer('node-a').request,
    get ledger(){return ledger},get executions(){return executions},
    reopen(){ledger.close();ledger=new Ledger(root)}}
}

test('PeerNode adapter persists identities, deduplicates and pages one stream while two tasks interleave',async t=>{
  const p=fixture(t)
  const [a,b,redelivered]=await Promise.all([p.call(msg(1)),p.call(msg(2)),p.call(msg(1))])
  assert(a.ok && b.ok && !a.duplicate && !b.duplicate && redelivered.duplicate)
  assert.equal(p.executions,2)
  assert.deepEqual(a.task,redelivered.task)
  assert.equal(a.task.receipt,null)
  assert.equal(a.task.result,null)
  assert.equal(a.protocol,peerProtocol)
  let task=p.hub.get('t-1')
  for(let i=0;i<70;i++)task=p.ledger.write(task,'running','LOCAL_ONLY',{status:'running'})
  p.ledger.write(p.hub.get('t-2'),'waiting_human','LOCAL_ONLY',{status:'waiting_human'})
  const first=await p.call(msg(1,'events'))
  assert.equal(first.events.length,64)
  assert.equal(first.nextAfter,64)
  assert.equal(first.hasMore,true)
  assert.equal(JSON.stringify(first).includes('LOCAL_ONLY'),false)
  const second=await p.call(msg(1,'events',{after:first.nextAfter}))
  assert.equal(second.hasMore,false)
  assert.equal(second.nextAfter,71)
  const joined=first.events.concat(second.events)
  joined.forEach((e,i)=>{
    assert.equal(e.seq,i+1)
    assert.deepEqual(correlation(e),{...key(1),nodeId:'node-a'})
  })
  assert.deepEqual((await p.call(msg(1,'events',{after:71}))).events,[])
  assert.equal((await p.call(msg(1,'events',{after:72}))).error,'CURSOR_AHEAD')
  assert.equal((await p.call(msg(2,'status'))).task.status,'waiting_human')
  p.reopen()
  const recovered=await p.call(msg(1))
  assert(recovered.duplicate)
  assert.equal(recovered.task.status,'interrupted')
  assert.equal(recovered.task.receipt.status,'interrupted')
  assert.equal(recovered.task.result,null)
  assert.equal(p.executions,2)
})

test('No cross-node, web, session, run, free text, credential, browser-input or CUA access',async t=>{
  const p=fixture(t)
  assert.throws(()=>p.peer('web'))
  assert.throws(()=>p.peer('WEB'))
  await p.call(msg(1))
  const other=p.peer('node-b')
  for(const op of ['status','events','cancel','submit','ack']){
    const data=msg(1,op,op==='ack'?{receiptId:'wrong'}:{})
    assert.equal((await other.request(data)).error,'NO_MATCH')
    for(const changed of [{sessionId:'other'},{runId:'other'}]){
      assert.equal((await p.call({...data,...changed})).error,'NO_MATCH')
    }
  }
  p.ledger.create({...key('web'),source:'web',kind:'report',nodeId:'node-a'})
  assert.equal((await p.call(msg('web','status'))).error,'NO_MATCH')
  assert.equal((await other.request(msg(2,'submit',{sessionId:'s-1'}))).error,'NO_MATCH')
  assert.equal((await p.call(msg(3,'submit',{runId:'r-1'}))).error,'TASK_CONFLICT')
  assert.equal((await p.call(msg(1,'submit',{kind:'report'}))).error,'TASK_CONFLICT')
  for(const data of [null,[],true,'text',{},msg(1,'open'),msg(1,'read'),msg(1,'input'),msg(1,'approve'),
      msg(1,'events',{after:-1}),msg(1,'events',{after:1.5}),msg(1,'events',{after:'1'}),
      msg(1,'ack'),msg(1,'__proto__'),msg(1,'constructor'),msg(1,'submit',{taskId:'bad/selector'}),
      msg(1,'submit',{nodeId:'web'}),msg(1,'submit',{op:'cancel',kind:'browser'}),
      ...['userDataDir','url','script','prompt','cookies','token','source','receipt','protocol'].map(k=>msg(1,'submit',{[k]:'LOCAL_ONLY'}))]){
    const result=await p.call(data)
    assert.equal(result.error,'INVALID_MESSAGE')
    assert.equal(JSON.stringify(result).includes('LOCAL_ONLY'),false)
  }
  assert.equal(p.hub.get('t-1').status,'queued')
  assert.equal(p.executions,1)
})

test('The remote may acknowledge a real terminal receipt, never manufacture a completion or expose the draft',async t=>{
  const p=fixture(t)
  await p.call(msg(1))
  assert.equal((await p.call(msg(1,'ack',{receiptId:'stale'}))).error,'RECEIPT_MISMATCH')
  const pageId='c4f7c59ae0910125d58d4ab7'
  const waiting=p.ledger.write(p.hub.get('t-1'),'waiting_human','LOCAL_ONLY',{status:'waiting_human',pageId})
  assert.equal((await p.call(msg(1,'status'))).task.result,null)
  const result={pageId,verified:true,changed:true,submissions:1}
  const done=p.ledger.closeRun(waiting,'completed','LOCAL_ONLY',{...result,value:'LOCAL_ONLY'})
  const stat=await p.call(msg(1,'status'))
  assert.deepEqual(stat.task.result,result)
  assert.equal(JSON.stringify(stat).includes('LOCAL_ONLY'),false)
  assert.equal(stat.task.acknowledged,false)
  assert.equal((await p.call(msg(1,'cancel'))).error,'ALREADY_FINISHED')
  const ack=msg(1,'ack',{receiptId:done.receipt.receiptId})
  assert.equal((await p.call({...ack,receiptId:'wrong'})).error,'RECEIPT_MISMATCH')
  const confirmed=await p.call(ack)
  assert(confirmed.ok && confirmed.task.acknowledged && !confirmed.duplicate)
  assert.equal(confirmed.task.seq,done.seq+1)
  p.reopen()
  const repeated=await p.call(ack)
  assert(repeated.duplicate)
  assert.deepEqual(repeated.task,confirmed.task)
  assert.equal((await p.call(msg(1))).task.receipt.receiptId,done.receipt.receiptId)
  assert.equal(p.executions,1)
})

test('Cancellation cannot be overwritten by a late callback and stale receipts cannot move between tasks',async t=>{
  const p=fixture(t)
  await p.call(msg(1))
  await p.call(msg(2))
  const old=p.hub.get('t-1')
  const cancelled=await p.call(msg(1,'cancel'))
  assert.equal(cancelled.task.status,'cancelled')
  assert.equal(cancelled.task.receipt.status,'cancelled')
  assert.throws(()=>p.ledger.closeRun(old,'completed','late'))
  assert((await p.call(msg(1,'cancel'))).duplicate)
  const second=await p.call(msg(2,'cancel'))
  assert.equal((await p.call(msg(1,'ack',{receiptId:second.task.receipt.receiptId}))).error,'RECEIPT_MISMATCH')
  assert.equal((await p.call(msg(1,'status'))).task.seq,cancelled.task.seq)
})

test('Malformed host events and errors do not become partial results',async t=>{
  const p=fixture(t)
  await p.call(msg(1))
  const e=p.ledger.events('t-1')[0]
  for(const bad of [[],[{...e,sessionId:'bogus'}],[{...e,nodeId:'node-b'}],[{...e,seq:4}]]){
    p.hub.events=()=>bad
    assert.equal((await p.call(msg(1,'events'))).error,'EVENT_GAP')
  }
  p.hub.get=()=>{throw Error('LOCAL_ONLY')}
  assert.deepEqual(await p.call(msg(1,'status')),{ok:false,protocol:peerProtocol,error:'HOST_ERROR'})
})

async function io(p,chunks,params={}) {
  let written=''
  const code=await runPeer({
    argv:['--node','node-a','--profile',p.root],input:Readable.from(chunks),
    output:new Writable({write(chunk,_enc,cb){written+=chunk;cb()}}),
    defaultProfile:()=>p.root,
    control:(profile,{op,nodeId,message})=>{
      assert.equal(profile,p.root)
      assert.equal(op,'peer')
      return p.peer(nodeId).request(message)
    },
    ...params,
  })
  return {code,lines:written.trim().split('\n').map(line=>JSON.parse(line))}
}
test('UTF-8 JSONL handles partial buffers, invalid data, bounds, CRLF, and final line without newline',async t=>{
  const p=fixture(t), request=JSON.stringify(msg('text'))
  const lines=Buffer.from('汇报进度\n读取演练\n')
  const text=[]
  for await (const line of frames(Readable.from(Array.from(lines,n=>Buffer.from([n])))))text.push(line)
  assert.deepEqual(text,['汇报进度','读取演练'])
  const out=await io(p,[Buffer.alloc(5010,0x61),Buffer.from([10,255,10]),request.slice(0,3),
    request.slice(3)+'\r\nunsupported\n'+JSON.stringify(msg('text','status'))])
  assert.equal(out.code,2)
  assert.deepEqual(out.lines.map(line=>line.error??line.task.status),
    ['INVALID_FRAME','INVALID_FRAME','queued','INVALID_MESSAGE','queued'])
  assert.equal(p.executions,1)
})

test('Text mode follows status, reuses explicit delivery IDs and returns only an aggregate',async t=>{
  const p=fixture(t), summary='本地工作台共 **51** 项需求，已完成 10 项，执行中 34 项，待我处理 3 项，等待协作 4 项。'
  let queries=0
  const out=await io(p,['汇报进度\n汇报进度\n'],{
    argv:['--node','node-a','--delivery','sample'],
    control:async(_,{message})=>{
      if (message.op==='status'){
        queries++
        p.ledger.closeRun(p.hub.get(message.taskId),'completed','LOCAL_ONLY',{tool:'paymentgo_report',reply:summary+'\nLOCAL_ONLY'})
      }
      return p.call(message)
    }})
  assert.equal(out.code,0)
  assert.equal(p.executions,1)
  assert.equal(queries,1)
  assert.equal(out.lines[0].task.result.reply,summary)
  assert(out.lines[1].duplicate)
  assert.equal(JSON.stringify(out).includes('LOCAL_ONLY'),false)
  const waiting=await io(p,['读取演练'],{timeoutMs:0})
  assert(waiting.lines[0].pending)
  assert.equal(waiting.lines[0].task.receipt,null)
  const inspectTask=p.hub.get(waiting.lines[0].task.taskId)
  p.ledger.closeRun(inspectTask,'completed','ok',{tool:'paymentgo_inspect',reply:inspect})
  assert.equal((await p.call({op:'status',...correlation(inspectTask)})).task.result.reply,inspect)
})

test('Invalid arguments or unavailable host receive a fixed diagnostic without dumping paths', async t=>{
  const p=fixture(t)
  for (const argv of [[],['--node','web'],['--node','A','--node','B'],['--node','A','--profile','relative']]){
    const x=await io(p,['读取演练'],{argv})
    assert.equal(x.lines[0].error,'INVALID_OPTIONS')
    assert.equal(p.executions,0)
  }
  const err=await io(p,[JSON.stringify(msg('test'))],{control:()=>{throw Error('LOCAL_ONLY')}})
  assert.equal(err.lines[0].error,'HOST_UNAVAILABLE')
  assert.equal(JSON.stringify(err).includes('LOCAL_ONLY'),false)
})
