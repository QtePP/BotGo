/** Isolated, owner-only board. Only event metadata enters the monitor, never the DSH message body. */
import { DatabaseSync } from 'node:sqlite';
import { createHash,randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { replyDraft,matchesReply } from './reply.mjs';
import { join,resolve } from 'node:path';
import { lstatSync,mkdirSync,realpathSync,existsSync } from 'node:fs';

export const name='paymentgo';
export const inject=['webServer'];
const observe=new Set(['user/message','agent/inbox/spliced','turn/start','turn/end','tool/call','tool/result','approval/asked','approval/decided','assistant/message','agent/error','step/start','step/end','agent/created','session/title','session/created']);
const fail=(status)=>Object.assign(new Error('request rejected'),{http:status});
const idPattern=/^PG-[0-9]{1,9}$/;
const sites=new Set(['issues','repo','cases','logs','devices','cloud','events','db','bot']);
const nativeTool='paymentgo_portal_native_read';
const nativeRequest=id=>typeof id==='string'&&/^pg-[A-Za-z0-9_-]{1,157}$/.test(id);
const ordinal=n=>Number.isSafeInteger(n)&&n>0;
/** The portal pane accepts only a receipt from its own DSH call. URLs and form contents never enter the trace. */
export function portalReceipt(row,event){
  if(row?.type!=='tool/result'||row.tool!=='paymentgo_portal'||row.status!=='returned'||!row.correlation)return;
  const msg=event.data?.message;
  if(msg?.isError!==false||msg.toolCallId!==row.correlation||msg.source?.callId!==row.correlation)return;
  const m=event.data?.meta;
  if(!m||Object.keys(m).length!==4||typeof m.tabId!=='string'||!/^[1-9]\d{0,15}$/.test(m.tabId)||!Number.isSafeInteger(+m.tabId)||
     typeof m.issueId!=='string'||!idPattern.test(m.issueId)||!sites.has(m.portalId)||
     !Number.isSafeInteger(m.revision)||m.revision<0)return;
  return {portalId:m.portalId,tabId:m.tabId,issueId:m.issueId,revision:m.revision};
}
export function summarize(event) {
  if(!observe.has(event?.type)) return null;
  const d=event.data||{};
  const msg=d.message;
  const action=d.name||d.toolName||d.tool?.name||msg?.source?.name||msg?.source?.toolName;
  let status='';
  if(event.type==='tool/result'){
    const unknown=msg?.isError===true && [msg?.error?.code,d.error?.code,d.code].includes('TOOL_OUTCOME_UNKNOWN') || JSON.stringify(msg?.content||[]).includes('TOOL_OUTCOME_UNKNOWN');
    status=unknown?'unknown':msg?.isError===true?'failed':msg?.isError===false?'returned':'received';
  }
  if(event.type==='turn/end')status=String(d.status?.kind??d.status??d.reason?.kind??'ended').slice(0,40);
  if(event.type==='approval/decided')status=['allowed-once','cancelled','unavailable','rejected'].includes(d.outcome)?d.outcome:'unknown';
  const type=event.type==='user/message'&&d.source?.kind!=='user'?'context/input':event.type;
  let ref=event.type.startsWith('approval/')?d.id:type==='user/message'?d.source.rpcId:(d.callId??msg?.source?.callId??msg?.toolCallId??d.requestId??d.id);
  const nativeResult=type==='tool/result'&&(action===nativeTool||d.meta?.issueId&&d.meta?.requestId!==undefined);
  if((type==='tool/call'&&action===nativeTool||nativeResult)&&!nativeRequest(ref))ref='';
  return {seq:Number(event.seq),at:Number(event.time),type,tool:!nativeResult&&typeof action==='string'?action.slice(0,64):'',status,
    correlation: String(ref??'').slice(0,160)};
}

// The installed desk plugin lives in the isolated profile, separately from rehearsal/pipeline.mjs.
// Permit only the public fixture rows, including the exact failure text for the failed pipeline.
const fixtureRows=new Map([
  ['PG-251',['game-card','25102','09:10','success']],
  ['PG-252',['transit-service','25202','09:20','failed']],
  ['PG-253',['event-tracker','25302','09:30','running']],
]);
function nativeMetadata({issueId,mode,requestId},meta){
  if(!nativeRequest(requestId)||!['native','latest'].includes(mode)||
      typeof issueId!=='string'||!/^PG-[1-9]\d{0,8}$/.test(issueId))return;
  const project='demo-project';
  const {source,pipelineId,status,instanceId,marker}=meta??{};
  let value;
  if(source==='fixture-api'&&mode==='latest'&&fixtureRows.has(issueId)){
    const [repository,number,time,outcome]=fixtureRows.get(issueId);
    value={issueId,project,source,pipelineId:'DEMO-'+number,status:outcome,requestId,repository,
      startedAt:'2026-12-23T'+time+':00.000Z',failureReason:outcome==='failed'?'重试用例未通过':'',evidenceId:'EVID-'+number};
  }else if(['active','retained'].includes(source)&&typeof pipelineId==='string'&&/^DEMO-[1-9]\d{0,8}$/.test(pipelineId)&&
      ['success','failed','running'].includes(status)&&[instanceId,marker].every(id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id))){
    value={issueId,project,source,pipelineId,status,requestId,instanceId,marker};
  }
  if(value&&isDeepStrictEqual(value,meta))return value;
}

/** Validate the stored projection before exposing any of its fields outside SQLite. */
function sessionTraceRow({proof,...row}){
  if(typeof proof!=='string'||row.type!=='tool/result'||row.tool!==nativeTool||row.status!=='returned')return row;
  let stored;
  try{stored=JSON.parse(proof)}
  catch(error){
    if(error instanceof SyntaxError)return row;
    throw error;
  }
  const {mode,turnId,callSeq,localReceiptId,...meta}=stored??{};
  if(ordinal(turnId)&&ordinal(callSeq)&&callSeq<row.seq&&typeof localReceiptId==='string'&&
      /^PG-N-[a-f0-9]{64}$/.test(localReceiptId)&&nativeMetadata({issueId:meta.issueId,mode,requestId:row.correlation},meta)){
    row.nativeProof=stored;
  }
  return row;
}

/** Keep only live call coordinates and public arguments. A restart cannot complete a pending call. */
function createNativeTrace(db){
  db.exec(`CREATE TABLE IF NOT EXISTS native_proof (
    event INTEGER PRIMARY KEY REFERENCES trace(id) ON DELETE CASCADE,
    callEvent INTEGER NOT NULL UNIQUE REFERENCES trace(id) ON DELETE CASCADE,
    startEvent INTEGER NOT NULL REFERENCES trace(id) ON DELETE CASCADE,proof TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS native_start ON native_proof(startEvent)`);
  // The trace may have been compacted while a tab was loading. Never recreate a missing parent.
  const record=db.prepare(`INSERT INTO native_proof(event,callEvent,startEvent,proof)
    SELECT r.id,c.id,s.id,? FROM trace r
    JOIN trace c ON c.session=r.session AND c.correlation=r.correlation
    JOIN trace s ON s.session=r.session WHERE r.id=? AND c.id=? AND s.id=?
    AND NOT EXISTS (SELECT 1 FROM trace other WHERE other.session=r.session AND other.correlation=r.correlation
      AND other.type IN ('tool/call','tool/result') AND other.id NOT IN (c.id,r.id))`);
  const active=new Map();
  return (sessionId,event,row,eventId)=>{
    const {type,seq,data}=event;
    const current=active.get(sessionId);
    if(!eventId||!data||!Number.isSafeInteger(seq)||seq<0||!Number.isSafeInteger(event.time)||event.time<0||
        (current&&seq<=current.lastSeq)||type==='turn/end'||type==='agent/error'){
      active.delete(sessionId);
      return;
    }
    if(type==='turn/start'){
      active.delete(sessionId);
      if(ordinal(data.turn)&&typeof sessionId==='string'&&sessionId.trim()===sessionId&&
          sessionId.length>0&&sessionId.length<=180&&!sessionId.includes('\0')){
        active.set(sessionId,{turnId:data.turn,startEvent:eventId,startSeq:seq,lastSeq:seq,calls:new Map()});
      }
      return;
    }
    if(!current)return;
    current.lastSeq=seq;
    const {turnId,startEvent,startSeq,calls}=current;
    if(type==='step/end'||type==='step/start'){
      calls.clear();
      current.step=type==='step/start'&&data.turn===turnId?data.step:null;
      return;
    }
    if(type!=='tool/call'&&type!=='tool/result')return;
    const requestId=row.correlation;
    if(!nativeRequest(requestId))return;
    const {turn,step}=data;
    if(type==='tool/call'){
      // Only accept the two literal argument strings produced for a given issue by the local adapter.
      const match=typeof data.arguments==='string'&&/^\{"issueId":"(PG-[1-9]\d{0,8})","mode":"(native|latest)"\}$/.exec(data.arguments);
      if(data.name===nativeTool&&Object.keys(data).length===5&&turn===turnId&&ordinal(step)&&
          (current.step===undefined||current.step===step)&&data.callId===requestId&&match){
        calls.set(requestId,{issueId:match[1],mode:match[2],requestId,step,callSeq:seq,callEvent:eventId});
      }
      return;
    }
    const call=calls.get(requestId);
    calls.delete(requestId);
    const msg=data.message;
    if(!call||row.tool!==nativeTool||row.status!=='returned'||turn!==turnId||step!==call.step||
        event.surfaceOp!=='append'||!isDeepStrictEqual(event.sourceEventSeqs,[call.callSeq])||
        Object.keys(data).length!==4||msg?.role!=='tool'||Object.keys(msg).length!==6||
        msg.isError!==false||msg.toolCallId!==requestId||
        typeof msg.id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(msg.id)||
        !isDeepStrictEqual(msg.source,{kind:'tool',callId:requestId}))return;
    const value=nativeMetadata(call,data.meta);
    if(!value||!isDeepStrictEqual(msg.content,[{type:'text',text:JSON.stringify(data.meta)}]))return;
    const {mode,callSeq,callEvent}=call;
    const coordinates=[sessionId,turnId,startSeq,step,callSeq,seq,msg.id,mode,value];
    const localReceiptId='PG-N-'+createHash('sha256').update(JSON.stringify(coordinates)).digest('hex');
    record.run(JSON.stringify({...value,mode,turnId,callSeq,localReceiptId}),eventId,callEvent,startEvent);
  };
}

/**
 * A reservation is a one-shot fence. Losing confirmation after submission must
 * never cause another prompt. A completed receipt comes only from live DSH
 * events bearing the reserved request ID, not from an HTTP acknowledgement.
 */
export function createReplyLedger(db,readState){
  db.exec(`CREATE TABLE IF NOT EXISTS reply_runs(
    source TEXT NOT NULL,messageId TEXT NOT NULL,questionId TEXT NOT NULL,
    issueId TEXT NOT NULL,version TEXT NOT NULL,sessionId TEXT NOT NULL,
    requestId TEXT UNIQUE NOT NULL,status TEXT NOT NULL,
    turn INTEGER,startSeq INTEGER,userSeq INTEGER,userMessageId TEXT,
    assistantSeq INTEGER,assistantMessageId TEXT,endSeq INTEGER,
    runReceiptId TEXT UNIQUE,PRIMARY KEY(source,messageId),UNIQUE(source,questionId));
    UPDATE reply_runs SET status='unverified' WHERE status IN ('reserved','running')`);
  const insert=db.prepare(`INSERT OR IGNORE INTO reply_runs
    (source,messageId,questionId,issueId,version,sessionId,requestId,status)
    VALUES(?,?,?,?,?,?,?,'reserved')`);
  const byRequest=db.prepare('SELECT * FROM reply_runs WHERE requestId=? AND sessionId=?');
  const list=db.prepare('SELECT * FROM reply_runs ORDER BY rowid DESC');
  const begin=db.prepare(`UPDATE reply_runs SET status='running',turn=?,startSeq=?,userSeq=?,userMessageId=?
    WHERE requestId=? AND status='reserved'`);
  const hold=db.prepare("UPDATE reply_runs SET status='unverified' WHERE requestId=? AND status IN ('reserved','running')");
  const commit=db.prepare(`UPDATE reply_runs SET status='completed',assistantSeq=?,assistantMessageId=?,endSeq=?,runReceiptId=?
    WHERE requestId=? AND status='running'`);
  const active=new Map();
  const validSeq=v=>Number.isSafeInteger(v)&&v>=0;
  const messageId=v=>typeof v==='string'&&!!v&&v.length<=180&&v===v.trim();
  function reserve(input) {
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==7)throw fail(400);
    const draft=replyDraft(readState(),input.issueId);
    if(!draft||!matchesReply(draft.resume,input)||draft.text!==input.text)throw fail(409);
    const {source,messageId,questionId,issueId,version,sessionId}=draft.resume;
    const requestId=randomUUID();
    if(!insert.run(source,messageId,questionId,issueId,version,sessionId,requestId).changes)throw fail(409);
    return {requestId};
  }
  function invalidate(turn) {
    if(!turn)return;
    turn.invalid=true;
    if(turn.run)hold.run(turn.run.requestId);
  }
  function observe(sessionId,event){
    const {type,seq,data}=event;
    const current=active.get(sessionId);
    if(type==='turn/start'){
      invalidate(current);
      if(validSeq(data.turn)&&validSeq(seq))active.set(sessionId,{turn:data.turn,startSeq:seq,lastSeq:seq,users:0});
      else active.delete(sessionId);
      return;
    }
    if(!current)return;
    if(!validSeq(seq)||seq<=current.lastSeq)invalidate(current);
    current.lastSeq=seq;
    if(type==='user/message'&&data.source?.kind==='user'){
      if(++current.users!==1)invalidate(current);
      const requestId=data.source.rpcId;
      if(typeof requestId!=='string')return;
      const run=byRequest.get(requestId,sessionId);
      if(run?.status!=='reserved')return;
      const draft=replyDraft(readState(),run.issueId);
      if(current.invalid||!draft||!matchesReply(draft.resume,run)||data.role!=='user'||
          data.source.principal!==undefined||!messageId(data.id)||data.content?.length!==1||
          data.content[0]?.type!=='text'||data.content[0].text!==draft.text){
        hold.run(requestId);
        return;
      }
      if(begin.run(current.turn,current.startSeq,seq,data.id,requestId).changes){
        current.run=run;
        current.userSeq=seq;
        current.userMessageId=data.id;
      }
    }
    if(type==='agent/error'||(type==='tool/result'&&data.message?.isError!==false))invalidate(current);
    if(type==='assistant/message'&&current.run){
      const msg=data.message;
      if(data.turn!==current.turn||data.interrupted||msg?.role!=='assistant'||msg.source?.kind!=='model'||
          !messageId(msg.id)||msg.id===current.userMessageId)invalidate(current);
      else if(msg.content.some(part=>part.type==='text'&&typeof part.text==='string'&&part.text.trim())){
        current.assistantSeq=seq;
        current.assistantMessageId=msg.id;
      }
    }
    if(type!=='turn/end')return;
    active.delete(sessionId);
    const run=current.run;
    if(!run)return;
    if(current.invalid||data.turn!==current.turn||data.reason?.kind!=='completed'||
        !(current.startSeq<current.userSeq&&current.userSeq<current.assistantSeq&&current.assistantSeq<seq)||
        !matchesReply(replyDraft(readState(),run.issueId)?.resume,run)){
      invalidate(current);
      return;
    }
    const sourceEvents=[sessionId,run.requestId,current.turn,current.startSeq,current.userSeq,current.userMessageId,
      current.assistantSeq,current.assistantMessageId,seq];
    // DSH alpha.1 exposes turn and event coordinates, not a native runReceiptId.
    const receipt='PG-R-'+createHash('sha256').update(JSON.stringify(sourceEvents)).digest('hex');
    commit.run(current.assistantSeq,current.assistantMessageId,seq,receipt,run.requestId);
  }
  return {reserve,observe,rows:()=>list.all()};
}

export function apply(ctx) {
  const root=process.env.PG_REVIEW_ROOT;
  if(!root||resolve(root,'dsh')!==process.env.DSH_HOME)throw new Error('PaymentGo requires a private runtime root');
  const workspace=join(root,'workspace');
  const out=join(root,'workbench.sqlite');
  if(existsSync(out)&&lstatSync(out).isSymbolicLink())throw new Error('unexpected storage alias');
  const db=new DatabaseSync(out);
  ctx.effect(()=>()=>db.close());
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY,rev INTEGER NOT NULL,body TEXT); INSERT OR IGNORE INTO workspace VALUES(1,0,NULL); CREATE TABLE IF NOT EXISTS trace (id INTEGER PRIMARY KEY,session TEXT NOT NULL,seq INTEGER NOT NULL,at INTEGER NOT NULL,type TEXT NOT NULL,tool TEXT,status TEXT,correlation TEXT,UNIQUE(session,seq)); CREATE INDEX IF NOT EXISTS trace_session ON trace(session,id);');
  const stmt=db.prepare('INSERT OR IGNORE INTO trace(session,seq,at,type,tool,status,correlation) VALUES (?,?,?,?,?,?,?)');
  const state=db.prepare('SELECT rev,body FROM workspace WHERE id=1');
  const currentState=()=>JSON.parse(state.get().body||'{}');
  const ledger=createReplyLedger(db,currentState);
  const change=db.prepare('UPDATE workspace SET rev=rev+1,body=? WHERE id=1 AND rev=?');
  const host=globalThis[Symbol.for('botgo.web.host')];
  if(host){
    // Only this owner plugin writes workbench state. Seed the same synthetic
    // board on first boot even when a worker runs before the first Web tab.
    const first=state.get();
    if(first.rev===0&&first.body===null)change.run(JSON.stringify(host.seed()),0);
    ctx.provide('botgoWorkspace',Object.freeze({
      itemCount(){return currentState().items?.length??0},
      bindEmptyIssue(id,sessionId){
        if(!idPattern.test(id)||!/^bg-[a-f0-9]{40}$/.test(sessionId))return false;
        const current=state.get(),board=JSON.parse(current.body||'{}');
        if(board.schema!==1||!Array.isArray(board.items)||board.personal===sessionId||
           board.studio?.cards?.some(c=>c.receiverSessionId===sessionId))return false;
        const item=board.items.find(row=>row.id===id);
        if(!item||board.items.some(row=>row!==item&&row.sessionId===sessionId))return false;
        if(item.sessionId)return item.sessionId===sessionId;
        item.sessionId=sessionId;
        return change.run(JSON.stringify(board),current.rev).changes===1;
      }
    }));
  }
  const page=db.prepare('SELECT * FROM trace ORDER BY id DESC LIMIT 400');
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS portal_proof (event INTEGER PRIMARY KEY REFERENCES trace(id) ON DELETE CASCADE, portalId TEXT NOT NULL, tabId TEXT NOT NULL, issueId TEXT NOT NULL, revision INTEGER NOT NULL)');
  const observeNative=createNativeTrace(db);
  const single=db.prepare(`SELECT t.*,p.portalId,p.tabId,p.issueId,p.revision,n.proof
    FROM trace t LEFT JOIN portal_proof p ON t.id=p.event LEFT JOIN native_proof n ON t.id=n.event
    WHERE t.session=? ORDER BY t.id DESC LIMIT 150`);
  const recordProof=db.prepare('INSERT INTO portal_proof(event,portalId,tabId,issueId,revision) VALUES (?,?,?,?,?)');
  const lookup=db.prepare("SELECT tool FROM trace WHERE session=? AND correlation=? AND type=? ORDER BY id DESC LIMIT 1");
  db.exec("CREATE INDEX IF NOT EXISTS trace_parent ON trace(session,correlation,type);");
  const pending=db.prepare(`SELECT a.session,a.seq,a.at,a.tool FROM trace a
    WHERE a.type='approval/asked' AND a.correlation<>'' AND NOT EXISTS (
        SELECT 1 FROM trace b WHERE b.session=a.session AND b.type='approval/decided' AND b.correlation=a.correlation AND b.seq>a.seq
    ) ORDER BY a.id DESC LIMIT 50`);
  const overview=db.prepare(`SELECT count(DISTINCT session) as tracked, COUNT(*) FILTER(WHERE type='turn/end') as turns,
     COUNT(*) FILTER(WHERE type='tool/call') as calls,COUNT(*) FILTER(WHERE type='tool/result' AND status='failed') as failed,
     COUNT(*) FILTER(WHERE type='approval/decided' AND status='allowed-once') as allowed,
     COUNT(*) FILTER(WHERE type='approval/decided' AND status='rejected') as rejected,
     MAX(id) AS newest FROM trace`);
  const compact=db.prepare('DELETE FROM trace WHERE id <= ?');
  let diagnostic='';
  ctx.on('session/event',(session,e)=>{
    try{
      const row=summarize(e);
      if(!row||!Number.isSafeInteger(row.seq)||!Number.isFinite(row.at))return;
      if(row.correlation&&(row.type==='tool/result'||row.type==='approval/decided')){
        row.tool=lookup.get(session.id,row.correlation,row.type==='tool/result'?'tool/call':'approval/asked')?.tool||'';
      }
      const info=stmt.run(session.id,row.seq,Math.floor(row.at),row.type,row.tool,row.status,row.correlation);
      if(info.changes)ledger.observe(session.id,e);
      observeNative(session.id,e,row,info.changes&&info.lastInsertRowid);
      const proof=portalReceipt(row,e);
      if(info.changes&&proof)recordProof.run(info.lastInsertRowid,proof.portalId,proof.tabId,proof.issueId,proof.revision);
      if(info.changes&&info.lastInsertRowid%500===0)compact.run(info.lastInsertRowid-10000);
    }catch(error){diagnostic='本机运行记录写入失败，请检查磁盘空间'}
  });
  async function body(req){
    let length=0;const chunks=[];
    for await(const chunk of req){length+=chunk.length;if(length>3*1024*1024)throw fail(413);chunks.push(chunk)}
    try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw fail(400)}
  }
  function route(path,verb,fn){
    ctx.effect(()=>ctx.webServer.register({kind:'exact',auth:'required',path:'/api/paymentgo/'+path,async handler(req,res,peer){
      const send=(status,payload)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(payload))};
      if(peer?.principal?.kind!=='owner'||req.headers.host!==new URL(ctx.webServer.getOrigin()).host||
        (req.headers.origin!==undefined&&req.headers.origin!==ctx.webServer.getOrigin())||req.headers['x-pg-local']!=='1')return send(403,{error:'owner-only'});
      if(req.method!==verb)return send(405,{error:'method'});
      if(verb==='POST'&&(req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json'))return send(403,{error:'origin'});
      try{const data=await fn(req);send(200,data)}
      catch(e){send(e?.http||500,{error:e?.http===409?'conflict':'request-failed'})}
    }}),'paymentgo:'+path);
  }
  route('state','GET',()=>{const d=state.get();return {rev:d.rev,value:d.body?JSON.parse(d.body):null}});
  route('reserve-reply','POST',async req=>ledger.reserve(await body(req)));
  route('save','POST',async(req)=>{
    const data=await body(req);
    if(!Number.isSafeInteger(data?.rev)||data?.value?.schema!==1||!Array.isArray(data.value.items))throw fail(400);
    const ids=new Set(),sessions=new Set();
    function record(key){
      if(key==null||key==='')return;
      if(typeof key!=='string'||key!==key.trim()||key.length>180||sessions.has(key))throw fail(400);
      sessions.add(key);
    }
    record(data.value.personal);
    for(const item of data.value.items){
      if(!item||typeof item.title!=='string'||!idPattern.test(item.id)||ids.has(item.id))throw fail(400);
      ids.add(item.id);
      record(item.sessionId);
    }
    const cards=data.value.studio?.cards??[];
    if(!Array.isArray(cards))throw fail(400);
    const seen=new Set();
    for(const card of cards){
      if(!card||typeof card.id!=='string'||!card.id||seen.has(card.id)||!ids.has(card.issueId))throw fail(400);
      if(card.receiverSessionId&&(card.kind!=='delegate'||card.status!=='accepted'))throw fail(400);
      seen.add(card.id);record(card.receiverSessionId);
    }
    // The UI publishes relay events by appending, never rewriting a past
    // question to point at a newly bound session.
    const previous=currentState().relay?.events??[];
    const next=data.value.relay?.events??[];
    if(!Array.isArray(next)||previous.length>next.length||
        !previous.every((event,index)=>isDeepStrictEqual(event,next[index])))throw fail(409);
    for(const event of next.slice(previous.length)){
      if(event?.kind!=='question')continue;
      const item=data.value.items.find(r=>r.id===event.issue);
      if(!item||item.version!==event.version||(item.sessionId||'')!==event.sessionId)throw fail(409);
    }
    if(!change.run(JSON.stringify(data.value),data.rev).changes)throw fail(409);
    return {rev:data.rev+1};
  });
  route('trace','GET',req=>{
    const id=new URL(req.url,'http://127.0.0.1').searchParams.get('session');
    const trace=id?single.all(id).map(sessionTraceRow):page.all();
    return {trace,diagnostic,...(!id&&{overview:overview.get(),pending:pending.all(),replyRuns:ledger.rows()})};
  });
  route('scope','POST',async req=>{
    const {id,assignment}=await body(req);
    if(typeof id!=='string'||!(idPattern.test(id)||id==='personal'))throw fail(400);
    let name=id;
    if(assignment!==undefined){
      if(typeof assignment!=='string'||!assignment.length||assignment.length>100)throw fail(400);
      const cards=JSON.parse(state.get().body||'{}')?.studio?.cards||[];
      if(cards.filter(card=>card.id===assignment&&card.status==='accepted'&&card.kind==='delegate'&&card.issueId===id).length!==1)throw fail(409);
      name+='-review-'+createHash('sha256').update(assignment).digest('hex').slice(0,10);
    }
    const path=join(workspace,name);
    if(!existsSync(path))mkdirSync(path);
    if(lstatSync(path).isSymbolicLink()||!lstatSync(path).isDirectory()||realpathSync.native(path).toLowerCase()!==path.toLowerCase()) throw fail(409);
    return {path};
  });
}
