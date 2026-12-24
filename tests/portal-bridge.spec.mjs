import assert from 'node:assert/strict'
import test from 'node:test'
import { portalBridge } from '../runtime/portal-bridge.mjs'
import { createPortalClient, leasePane } from '../modules/native-portal.mjs'

function pipe(timeout = 1500) {
  const frames = []
  let stops = 0
  const host = portalBridge({write: s => frames.push(JSON.parse(s)), stop: () => ++stops, timeout})
  const read = (issueId = 'PG-252', signal) => host.read({issueId, requestId:'request-for-'+issueId, sessionId:'test-session', signal})
  const result = (index = 0, payload) => JSON.stringify({ ...frames[index], type:'portal-result', ...payload })+'\n'
  const answer = {ok:true, project:'demo-project', instanceId:'a'.repeat(32), marker:'b'.repeat(32), pipelineId:'DEMO-25202', status:'failed', source:'retained'}
  return {read, result, frames, host, answer, stops:() => stops}
}

test('the inherited pipe tolerates fragmented and reordered frames and binds the full request', async () => {
  const p=pipe()
  const a=p.read(), b=p.read('PG-251')
  assert.equal(p.frames[0].type,'portal-read')
  assert.equal(JSON.stringify(p.frames).includes('test-session'),false)
  assert.notEqual(p.frames[0].id,p.frames[1].id)
  const text=p.result(1,{ok:false,code:'NO_TAB'}) + p.result(0,p.answer)
  for (const c of text) p.host.receive(c)
  assert.deepEqual(await a,{...p.answer,issueId:'PG-252'})
  assert.deepEqual(await b,{ok:false,code:'NO_TAB'})
  assert.equal(p.stops(),0)
})

test('invalid, contradictory and cross-target responses never trigger the no-page fallback', async () => {
  const p=pipe()
  const bad={ok:false,code:'NO_TAB'}
  for (const payload of [
    {...bad,project:'demo-project'}, {...bad,request:'misdirected'}, {...bad,session:'wrong'},
    {...bad,issueId:'PG-253'}, {...bad,type:'portal-read'}, {...bad,code:'maybe'}, {...bad,ok:'true'},
    {...p.answer,marker:'broken'}, {...p.answer,status:'unauthorized'}, {...p.answer,project:'other'},
    {...p.answer,source:'fixture-api'}, {...p.answer,raw:'do not disclose'},
  ]) {
    const read=p.read()
    p.host.receive(p.result(p.frames.length-1,payload))
    assert.deepEqual(await read,{ok:false,code:'UNAVAILABLE'})
  }
  const pinned=()=>p.host.read({issueId:'PG-252',sessionId:'s',requestId:'r',expectedInstance:'b'.repeat(32)})
  const late=pinned()
  p.host.receive(p.result(p.frames.length-1,p.answer))
  assert.equal((await late).code,'CLOSED')
  const closed=pinned()
  p.host.receive(p.result(p.frames.length-1,bad))
  assert.equal((await closed).code,'CLOSED')
  const count=p.frames.length
  for (const issue of ['PG-002','PG-0','PG-1x','PG-11\nstop','',null,2]) assert.equal((await p.read(issue)).ok,false)
  assert.equal(p.frames.length,count)
})

test('oversized lines are discarded in full, shutdown is exact and pending calls expire once', async () => {
  const p=pipe()
  const a=p.read()
  p.host.receive(' '.repeat(5000))
  p.host.receive('stop\nerror\n{"note":"stop"}\nnotstop\n')
  p.host.receive(' '.repeat(4100)+p.result(0,{ok:false,code:'NO_TAB'}))
  assert.equal(p.stops(),0)
  p.host.receive('stop\r\nstop\n')
  assert.equal(p.stops(),1)
  assert.deepEqual(await a,{ok:false,code:'CLOSED'})
  assert.equal((await p.read()).ok,false)
  assert.equal(p.frames.length,1)
})

test('late results of aborted, timed out and saturated requests are never reused',async()=>{
  const p=pipe(12), c=new AbortController()
  const a=p.read('PG-252',c.signal)
  c.abort()
  await assert.rejects(a,{name:'AbortError'})
  const b=p.read()
  p.host.receive(p.result(0,p.answer))
  assert.deepEqual(await b,{ok:false,code:'TIMEOUT'})
  const pending=Array.from({length:8},()=>p.read())
  assert.deepEqual(await p.read(),{ok:false,code:'UNAVAILABLE'})
  p.host.shutdown()
  for(const promise of pending)assert.equal((await promise).code,'CLOSED')
  const rejected=portalBridge({write:()=>{throw Error('pipe unavailable')},stop:()=>{}})
  assert.deepEqual(await rejected.read({issueId:'PG-252',sessionId:'s',requestId:'r'}),{ok:false,code:'UNAVAILABLE'})
})

test('one stable subscription, late messages discarded, teardown resolves outstanding requests',async()=>{
  const listeners=new Set(), messages=[]
  const client=createPortalClient({addEventListener:(_,cb)=>listeners.add(cb),removeEventListener:(_,cb)=>listeners.delete(cb),
    postMessage:m=>messages.push(m)})
  const emit=m=>listeners.forEach(cb=>cb({data:m}))
  const first=client.request('list'),second=client.request('list')
  assert.equal(listeners.size,1)
  emit({...messages[0],channel:'wrong'})
  emit({...messages[1],ok:true})
  assert.equal((await second).ok,true)
  client.stop()
  emit({...messages[0],ok:true})
  assert.equal((await first).ok,false)
  assert.equal(listeners.size,0)
  assert.equal((await client.request('open')).ok,false)
})

test('unmount during bind releases only the old lease, old layout callbacks cannot touch the new view',async()=>{
  const ops=[], arrivals=[], watches=[]
  let attached=0
  function send(action,request) {
    ops.push([action,request])
    if(action==='bind')return new Promise(resolve=>arrivals.push(resolve))
    return Promise.resolve({ok:true})
  }
  const bind = () => leasePane(send,{tabId:'T'},cb=>{watches.push(cb);attached++;return ()=>attached--},assert.fail)
  const dispose=bind()
  dispose()
  const next=bind()
  arrivals[1]({ok:true,lease:'new'})
  arrivals[0]({ok:true,lease:'old'})
  await Promise.resolve()
  assert.equal(attached,1)
  assert.deepEqual(ops.at(-1),['release',{tabId:'T',lease:'old'}])
  await watches[0]({x:10})
  await watches[0]({x:10})
  const oldObserver=watches[0]
  next()
  next()
  await oldObserver({x:20})
  assert.equal(attached,0)
  assert.deepEqual(ops.slice(3),[['layout',{tabId:'T',lease:'new',x:10}],['release',{tabId:'T',lease:'new'}]])
})
