// This script only runs under --self-test with a new, generated review root.
// Its only affirmative approval is the synthetic, one-turn, in-memory counter.
const checkResult={done:false,ok:false,checks:[],reopened:window.__pgRestarted===true};
const delay=ms=>new Promise(res=>setTimeout(res,ms));
const one=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
const body=()=>document.body.innerText.replace(/\s+/g,'');
let stage='open';
const phase=name=>{stage=name;window.__pgStage=name};
function assert(value,name){
  phase(name);
  if(!value)throw Error(name);
  checkResult.checks.push(name)
}
async function until(test,name,timeout=10500){
  phase(name);
  const end=Date.now()+timeout;
  while(Date.now()<end){
    const v=await test();
    if(v)return v;
    await delay(90);
  }
  throw Error(name);
}
async function shot(name){
  await delay(230);
  const hidden=all('span,small,div,input,textarea,label,.xfer-code,.xfer-pair,.xfer-note').filter(n=>n.matches('.xfer-code,.xfer-pair,.xfer-note')||!n.childElementCount&&/(?:[a-z]:\\users\\|\/users\/|\/private\/tmp\/|PGX1\.|\b[0-9a-f]{8}-[0-9a-f]{4}\b)/i.test(n.value||n.textContent));
  hidden.forEach(el=>el.style.visibility='hidden');
  window.__pgShot=name;
  await until(()=>!window.__pgShot,'capture '+name,9800);
  hidden.forEach(el=>el.style.removeProperty('visibility'));
}
const pg=(name,val='')=>'[data-pg-action="'+name+'"]'+(val?'[data-val="'+val+'"]':'');
const std=k=>'[data-std="'+k+'"]';
const rly=(k,id)=>'[data-rly="'+k+'"]'+(id?'[data-id="'+id+'"]':'');
const ops=k=>'[data-ops-action="'+k+'"]';
const ptl=k=>'[data-ptl="'+k+'"]';
function click(sel){
 const el=one(sel);
 if(!el||el.disabled||el.closest('[inert]'))throw Error(stage);
 el.click();
}
function set(sel,value){
 const el=one(sel);
 if(!el||el.disabled)throw Error(stage);
 el.value=value;
 if(el.value!==value)throw Error(stage);
 el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
}
const labels={overview:'交付概览',agent:'SuperAgent',todos:'我的待办',ops:'运行中心',portals:'快捷入口',studio:'原型工坊',cases:'案例回流',hilog:'HiLog 工作台'};
async function go(k){
 const area=k==='hilog'?'[data-pg-hilog] iframe':'[data-pg-app="'+k+'"] .pg-page';
 if(!one(area)){
    const n=await until(()=>all('nav button,nav [role="button"],nav span,nav a').find(el=>el.textContent.trim()===labels[k]),'nav '+k);
    n.click();
    await until(()=>one(area),'show '+k);
 }
 await delay(110);
}
async function get(part){
 const resp=await fetch('/api/paymentgo/'+part,{headers:{'X-Pg-Local':'1'},cache:'no-store'});
 if(!resp.ok)throw Error(stage);
 return resp.json();
}
const state=async()=>(await get('state')).value;
const row=(s,id)=>s.items.find(r=>r.id===id);
const mine=(s,id)=>row(s,id)?.sessionId;
const assigned=s=>s.studio?.cards?.find(v=>v.issueId==='PG-251'&&v.status==='accepted'&&v.kind==='delegate');
const trace=async sid=>(await get('trace'+(sid?'?session='+encodeURIComponent(sid):''))).trace;
const logSince=async(sid,after)=>(await trace(sid)).filter(row=>row.id>after);
const last=async()=>(await trace())[0]?.id||0;
const hash=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].slice(0,6).map(b=>b.toString(16).padStart(2,'0')).join('');
const opt=label=>all('button').find(e=>e.textContent.trim()===label&&!e.disabled&&e.getClientRects().length);
async function send(id,msg,choice='',isReceiver=false){
 if(msg!==null){
   await go('agent');
   phase('select target');
   set('#pg-target',id);
   set('#pg-ask',msg);
 }else msg=one('#pg-ask').value;
 const prior=await last();
 phase('submit '+id);
 click(pg('submit'));
 const sid=await until(async()=>{
   const s=await state();
   return isReceiver?assigned(s)?.receiverSessionId:mine(s,id);
 },'bind '+id,15200);
 const active=await until(async()=>{
   const records=await logSince(sid,prior);
   return records.some(r=>r.type==='turn/start')&&records;
 },'turn starts '+id,15500);
 if(choice){
   const bound=await until(async()=>{
     const r=await logSince(sid,prior);
     return r.find(v=>v.type==='approval/asked'&&v.tool==='paymentgo_increment'&&v.correlation);
   },'bound counter request '+choice);
   const valid=()=>body().includes('演练计数')&&body().includes('paymentgo_increment')&&opt('拒绝')&&opt('允许一次');
   await until(valid,'native approval '+choice);
   assert(msg==='写入演练'&&!!bound&&!!valid(),'counter prompt '+choice);
   if(choice==='拒绝')await shot('06-approval');
   const current=await logSince(sid,prior);
   if(!valid()||current.some(e=>e.type==='approval/decided'||e.type==='turn/end'))throw Error(stage);
   opt(choice).click();
 }
 const records=await until(async()=>{
   const records=await logSince(sid,prior);
   return records.some(r=>r.type==='turn/end')&&records;
 },'turn finished '+id,16600);
 assert(records.filter(r=>r.type==='turn/start').length===1&&records.filter(r=>r.type==='turn/end').length===1&&!records.some(r=>r.type==='agent/error'),'one turn '+id+' '+(choice||msg.slice(0,6)));
 if(choice){
    const ask=records.find(r=>r.type==='approval/asked');
    const response=records.find(r=>r.type==='approval/decided');
    assert(ask?.correlation&&ask.correlation===response?.correlation&&ask.seq<response.seq&&response.status===(choice==='拒绝'?'rejected':'allowed-once'),'approval recorded '+choice);
 }
 return {sid,records};
}
async function shown(s,name){await until(()=>body().includes(s.replace(/\s+/g,'')),name);assert(true,name)}
async function initial(){
 await until(()=>one('[data-pg-app]'),'DSH plugin mounts',33000);
 await delay(820);
 if(/预览版说明|[Pp]review/.test(document.body.innerText)){
   const w=opt('继续')||opt('Continue');
   if(w)w.click();
 }
 await until(()=>one('[data-pg-app=overview] .pg-ticket'),'first page',12500);
 await until(async()=>!!(await state())?.items,'first save',13800);
 assert(!location.search&&!location.hash&&location.hostname==='127.0.0.1','login URL consumed');
 assert(all('nav').some(el=>Object.values(labels).every(k=>el.textContent.includes(k))),'native sidebar');
 assert(all('.pg-ticket').length===51,'board count');
}
async function dashboard(){
 await shot('01-overview');
 click(pg('connections'));
 await until(()=>all('[data-service]').length===7,'connections');
 assert(one('[data-service=auth]')&&one('[data-service=model]').textContent.includes('合成'),'capabilities from Cordis');
 await shot('21-capabilities');
 click('.pg-modal '+pg('dismiss'));
 set('#pg-business','游戏推荐');
 const cards=all('.pg-ticket');
 assert(cards.length>1&&cards.length<51&&cards.every(el=>el.querySelector('em')?.textContent==='游戏推荐'),'business filter');
 await go('todos');
 await go('overview');
 assert(one('#pg-business').value==='游戏推荐'&&all('.pg-ticket').length===cards.length,'remember filter');
 set('#pg-business','');
 click('#pg-focus');assert(all('.pg-ticket').length===3,'focus filter');click('#pg-focus');
 click(pg('view','version'));assert(all('.pg-ticket').length===51,'version view');
 click(pg('view','stage'));
 click('.pg-ticket[data-issue="PG-253"]');
 click('.pg-tabs '+pg('tab','work'));
 phase('bind OWL');
 click('[data-wsp-bind="owl"]');
 const isBound=one('[data-wsp-bind="owl"]').getAttribute('aria-pressed');
 if(isBound!=='true')click('[data-wsp-bind="owl"]');
 assert(one('[data-wsp-bind="owl"]').getAttribute('aria-pressed')==='true','OWL bound');
 set('[data-wsp-alias]','PG253-evidence');click('[data-wsp-save]');
 await shot('02-workspace');
 click('.pg-tabs '+pg('tab','evidence'));
 assert(one('[data-wsp-verdict="ALERT"]')&&one('[data-wsp-mismatch]'),'exposure mismatch');
 await shot('03-evidence');
 click('[data-wsp-mode=window]');assert(one('[data-wsp-verdict="UNVERIFIED"]'),'missing window');
 click('[data-wsp-mode=order]');assert(one('[data-wsp-verdict="ALERT"]'),'ordered mismatch');
 click('[data-wsp-mode=match]');assert(one('[data-wsp-verdict="MATCH"]'),'ordered match');
 for(const [v,flag] of [['write',false],['clone',false],['complete',true]]){
    phase('api '+v);
    set('[data-wsp-api]',v);
    assert(one('[data-wsp-complete]').dataset.wspComplete===String(flag),'cloud proof '+v);
 }
 click('.pg-drawer '+pg('dismiss'));
 await go('agent');set('#pg-target','');set('#pg-ask','PG-251 和 PG-252');
 assert(one(pg('submit')).disabled,'ambiguous target');
 set('#pg-ask','PG-251 汇报进度');
 assert(one('[data-route]').textContent.includes('PG-251')&&!one(pg('submit')).disabled,'automatic route');
 set('#pg-target','PG-252');
 assert(one(pg('submit')).disabled,'explicit mismatch blocked');
 set('#pg-target','');
 set('#pg-ask','SR-251 开发进展');
 assert(one('[data-route]').textContent.includes('PG-251')&&!one(pg('submit')).disabled,'SR alias');
 set('#pg-ask','PG-251 汇报进度');
 await shot('04-superagent');
}
async function conversation(){
 let streaming=0;
 const changes=new MutationObserver(()=>{
   const t=body();
   if(t.includes('本地工作台共')&&!t.includes('PG-213'))streaming++;
 });
 changes.observe(document.body,{childList:true,characterData:true,subtree:true});
 const a=await send('PG-251','汇报进度');
 changes.disconnect();
 assert(streaming>1,'partial response before tail');
 checkResult.partialFrames=streaming;
 const sid=a.sid;
 checkResult.owner=await hash(sid);
 assert(a.records.some(r=>r.tool==='paymentgo_report'&&r.type==='tool/call')&&a.records.some(r=>r.type==='tool/result'&&r.status==='returned'),'report tool');
 await shown('本地工作台共 51 项需求','live SQLite report');
 await shot('05-dsh-chat');
 let out=await send('PG-251','写入演练','拒绝');
 assert(out.sid===sid&&out.records.some(r=>r.type==='tool/result'&&r.status==='failed'),'denied receipt');
 await shown('写入演练被拒绝','denied reply');
 out=await send('PG-251','读取演练');
 assert(out.sid===sid&&out.records.some(r=>r.tool==='paymentgo_inspect'),'read same session');
 await shown('当前计数为 0','zero writes after denial');
 out=await send('PG-251','写入演练','允许一次');
 assert(out.sid===sid&&out.records.some(r=>r.type==='tool/result'&&r.status==='returned'),'permitted receipt');
 await shown('当前计数为 1','single write');
 await go('ops');
 await until(()=>one(pg('selectRun',sid)),'owner in sessions');
 click(pg('selectRun',sid));
 await shown('paymentgo_increment','trace includes tool');
 await shot('07-trajectory');
 await go('overview');click('.pg-ticket[data-issue="PG-252"]');
 click('.pg-tabs '+pg('tab','trace'));
 assert(!one('.pg-drawer .pg-run-info')&&!one('.pg-drawer '+pg('openSession',sid)),'empty issue has no other trace');
 click('.pg-drawer '+pg('dismiss'));
 const b=await send('PG-252','上一条是什么');
 checkResult.other=await hash(b.sid);
 assert(b.sid!==sid,'second issue isolated');
 await shown('这是本会话的第一条用户消息','empty second history');
 return sid;
}
async function handoff(owner){
 await go('studio');phase('prototype');
 assert(one(std('version'))?.value==='1','initial v1');
 const v1=one('[data-std-copy=button]').textContent;
 click(std('suggest'));click(std('save'));
 assert(one(std('version')).value==='2','new v2');
 const v2=one('[data-std-copy=button]').textContent;
 set(std('version'),'1');
 assert(v1!==v2&&one('[data-std-copy=button]').textContent===v1,'read original');
 set(std('version'),'2');
 await shot('08-prototype');
 click(std('prd'));assert(one('[data-std-prd="2"]'),'PRD v2');
 click(std('start-handoff'));
 assert(['only','review','delegate','cancel-choice'].every(x=>one(std(x))),'four choices');
 click(std('delegate'));
 assert(!(await state()).studio?.cards?.length,'preview sends nothing');
 click(std('confirm'));
 assert(one('[data-std-card]')&&!one(std('accept')),'sender cannot accept');
 click(std('receiver'));
 assert(one(std('read-prd'))&&one(std('accept'))&&one(std('return')),'receiver choices');
 click(std('accept'));
 assert(one('[data-std-card][data-status=accepted]')&&!one(std('accept'))&&all('.std-result li').length===4,'accept once and split');
 await shot('09-accepted');
 const card=await until(async()=>assigned(await state()),'store delegation');
 assert(!card.receiverSessionId&&row(await state(),'PG-251').se.id==='SE-251','no unconfirmed receiver run');
 click(std('execute'));
 await until(()=>one('#pg-ask')?.value==='核对交接 PG-251','handoff draft');
 const b=await send('PG-251',null,'',true);
 assert(owner!==b.sid&&b.records.some(r=>r.tool==='paymentgo_handoff')&&b.records.some(r=>r.type==='tool/result'&&r.status==='returned'),'receiver separate tool');
 checkResult.receiver=await hash(b.sid);
 await shown('已核对 PG-251 交接','receiver run confirmed');
 await shot('10-receiver-dsh');
 await go('agent');
 set('#pg-ask','PG-252 下一步');
 assert(one('#pg-target').value===''&&one('[data-route]').textContent.includes('PG-252')&&!one('[data-route]').textContent.includes('模拟接收方'),'inferred target cleared');
 const out=await send('PG-251','核对交接 PG-251');
 assert(out.sid===owner&&out.records.some(r=>r.type==='tool/result'&&r.status==='failed'),'owner cannot impersonate');
 await shown('未能核对交接','owner rejected');
}
// Exactly one question remains open. A plain reply must still not trigger a turn.
async function ambiguousReplies(owner, other) {
 const seq = await last()
 for (const id of ['PG-251','PG-253']) {
   click(rly('close',id))
   click(rly('reset',id))
   click(rly('preview-same',id))
   click(rly('confirm',id))
 }
 const questions = all('.rly-thread > p')
 assert(questions.length===2&&questions[0].textContent===questions[1].textContent, 'same text questions')
 click(rly('close','PG-253'))
 const count=all('.rly-inbox-row').length
 set(rly('sample'),'plain');click(rly('simulate'))
 assert(all('.rly-inbox-row').length===count+1&&!one(rly('continue')),'no unique fallback')
 set(rly('sample'),'PG-253');click(rly('simulate'))
 await until(()=>window.__pgBusy===false,'save closed question')
 const snapshot=await state()
 const questionsSent=snapshot.relay.events.filter(e=>e.kind==='question').slice(-2)
 const messages=snapshot.relay.events.filter(e=>e.kind==='incoming').slice(-2)
 assert(owner!==other&&questionsSent[0].sessionId===owner&&questionsSent[1].sessionId===other&&
   messages[0].route==='inbox'&&!messages[0].ref&&messages[1].route==='held'&&
   messages[1].ref===questionsSent[1].id&&!one(rly('continue'))&&!one('.rly-conclusion')&&
   (await get('trace')).replyRuns.length===0&&await last()===seq,'ambiguous reply refused')
 set(rly('sample'),'PG-251');click(rly('simulate'))
 click(rly('replay'))
 assert(all(rly('continue')).length===1&&one(rly('continue','PG-251'))&&await last()===seq,'only precise open quote can continue')
 checkResult.ambiguous={unquotedRuns:0,closedRuns:0,distinctSessions:true}
}
function nativeCommand(action, fields = {}) {
 const channel='paymentgo.native.v1', id=crypto.randomUUID().replaceAll('-','')
 const port=window.chrome.webview
 return new Promise((resolve,reject)=>{
   const stop=()=>{clearTimeout(timer);port.removeEventListener('message',receive)}
   const receive=e=>{
     if(e.data?.channel!==channel||e.data.id!==id)return
     stop();resolve(e.data)
   }
   const timer=setTimeout(()=>{stop();reject(Error('native timeout'))},16000)
   port.addEventListener('message',receive)
   port.postMessage({...fields,channel,id,action})
 })
}
const probe=(op,fields)=>nativeCommand('probe',{op,...fields})
const stats=()=>probe('stats')
const np=(k,id)=>'[data-native="'+k+'"]'+(id?'[data-tab="'+id+'"]':'')
async function waitNative(issue) {
 return until(async()=>{
   if (!one('[data-native-active="'+issue+'"]')||!one('[data-native-area]'))return
   const s=await stats()
   return s.visible===1&&s.tabs.find(t=>t.tabId===s.selected)?.issueId===issue&&s
 },'visible pane '+issue,24000)
}
async function nativeSuite() {
 assert(!!window.chrome?.webview,'native WebView2 channel')
 const id='PG-252', read='读取原生门户 '+id, latest='查询最近流水线 '+id
 const owner=mine(await state(),id)
 const tool='paymentgo_portal_native_read'
 const reply=out=>out.records.find(e=>e.tool===tool&&e.type==='tool/result')
 const denied=async (out,reason)=>{
   const result=reply(out), s=await stats()
   assert(out.sid===owner&&result?.status==='failed'&&!result.nativeProof&&s.outcome===reason,'refused '+reason)
 }
 const evidence=async (out,source)=>{
   const result=reply(out),proof=result?.nativeProof,call=out.records.find(e=>e.type==='tool/call'&&e.tool===tool)
   const s=await stats()
   assert(out.sid===owner&&result?.status==='returned'&&proof?.source===source&&
     proof.issueId===id&&proof.callSeq===call?.seq&&proof.turnId>0&&proof.requestId===call?.correlation&&
     proof.requestId===result.correlation&&/^PG-N-[0-9a-f]{64}$/.test(proof.localReceiptId)&&
     s.session===await hash(owner)&&s.request===await hash(proof.requestId),'bound proof '+source)
   return proof
 }
 await go('portals')
 click(pg('portalSection','native'))
 await until(()=>one(np('open')),'native controls ready')
 assert((await stats()).created===0,'no eager pane')
 set('[data-native-issue]','PG-251')
 click(np('open'));const a=await waitNative('PG-251')
 set('[data-native-issue]',id)
 click(np('open'));const b=await waitNative(id)
 const tab=b.tabs.find(t=>t.tabId===b.selected)
 const address={tabId:tab.tabId,instanceId:tab.instanceId,scope:b.scope}
 const lookup={scope:b.scope,owner:'local-owner',workspace:'local-workbench',project:'demo-project',
   origin:'https://portal.example.invalid',issueId:id}
 const details=()=>probe('inspect',address)
 const waitUnbound=()=>until(async()=>{const s=await stats();return !s.visible&&!s.focused&&!s.lease&&s},'pane hidden without focus')
 assert(a.created===1&&b.created===2&&a.tabs[0].instanceId!==tab.instanceId,'two distinct native tabs')
 assert((await nativeCommand('open',{scope:b.scope,issueId:'PG-247'})).code==='SCOPE_MISMATCH','unconfigured sample refused')
 const other=await nativeCommand('find-retained',{...lookup,issueId:'PG-251'})
 assert(other.instanceId===a.tabs[0].instanceId&&other.source==='retained'&&other.status==='success','exact object on same origin')
 const first=await nativeCommand('find-visible',lookup)
 assert(first.ok&&first.instanceId===tab.instanceId&&first.source==='active'&&first.pipelineId==='DEMO-25202'&&first.status==='failed','visible matching object')
 await shot('28-native-pipeline')
 const scrolled=await probe('scroll',address)
 assert(scrolled.ok&&scrolled.scrollY>0,'scrolled live document')
 assert((await probe('focus',address)).ok,'native focus probe')
 click(np('read'))
 await until(()=>one('#pg-ask')?.value===read,'draft for native pane')
 const hidden=await waitUnbound()
 one('#pg-ask').focus()
 assert(!hidden.focused&&document.activeElement===one('#pg-ask')&&
   (await nativeCommand('find-visible',lookup)).code==='NO_TAB','hidden is not visible')
 const retained=await nativeCommand('find-retained',lookup)
 assert(retained.source==='retained'&&retained.marker===first.marker,'retained lookup')
 const result=await send(id,null)
 const proof=await evidence(result,'retained')
 const r=await stats()
 assert(proof.instanceId===first.instanceId&&proof.marker===first.marker&&proof.status==='failed'&&
   r.instance===tab.instanceId&&r.visible===0&&r.reads===1&&r.pinned,'native retained DSH receipt')
 await shown('已读取原生门户保留页','native result rendered')
 await shot('29-native-receipt')
 await go('portals')
 const back=await waitNative(id), end=await details()
 checkResult.native={
   createdBefore:b.created,createdAfter:back.created,destroyedBefore:b.destroyed,destroyedAfter:back.destroyed,
   instanceBefore:tab.instanceId.slice(0,12),instanceRead:proof.instanceId.slice(0,12),instanceAfter:end.instanceId?.slice(0,12),
   markerBefore:first.marker.slice(0,12),markerAfter:end.marker?.slice(0,12),scrollBefore:scrolled.scrollY,scrollAfter:end.scrollY,
   navigationBefore:scrolled.nav,navigationAfter:end.nav,source:proof.source,session:r.session,request:r.request,
   turn:proof.turnId,localReceipt:proof.localReceiptId.slice(0,17),events:back.history
 }
 assert(back.selected===tab.tabId&&end.instanceId===tab.instanceId&&end.marker===first.marker&&
   end.nav===scrolled.nav&&end.scrollY===scrolled.scrollY&&b.created===back.created&&b.destroyed===back.destroyed,'native portal lifetime')
 const stale={...address,lease:b.lease}
 assert(back.lease!==b.lease&&(await nativeCommand('release',stale)).code==='STALE'&&
   (await nativeCommand('layout',{...stale,x:0,y:0,width:340,height:260})).code==='STALE'&&
   (await stats()).lease===back.lease,'obsolete callbacks refused')
 click(pg('help'));await waitUnbound()
 assert(!!one('.pg-modal'),'modal unobstructed')
 click('.pg-modal '+pg('dismiss'));await waitNative(id)
 for (const next of ['overview','cases','ops','agent','todos','studio','agent','agent']) {
   await go(next)
   const off=await waitUnbound()
   assert(off.bindings===off.releases,'no lingering binding '+next)
   await go('portals');await waitNative(id)
 }
 const after=await stats()
 assert(after.bindings-after.releases===1&&after.created===b.created&&after.destroyed===b.destroyed&&
   after.selected===b.selected&&(await details()).marker===first.marker,'native switch stress')
 Object.assign(checkResult.native,{switches:8,bindings:after.bindings,releases:after.releases,stale:after.stale})
 for(const key of ['owner','workspace','project','origin']){
   assert((await nativeCommand('find-retained',{...lookup,[key]:'other'})).code==='SCOPE_MISMATCH','refuse wrong '+key)
 }
 click(np('take'))
 await until(()=>one(np('return')),'take pending')
 await denied(await send(id,latest),'HUMAN_CONTROL')
 await go('portals');await waitNative(id)
 click(np('return'))
 await until(()=>one(np('take')),'returned control')
 await waitNative(id)
 assert((await probe('edit',address)).editing,'dirty in page')
 await denied(await send(id,latest),'EDITING')
 await go('portals');await waitNative(id)
 assert((await details()).editing,'dirty preserved')
 assert((await probe('reset',address)).editing===false,'cleared synthetic edit')
 const duplicate=await probe('duplicate',{issueId:id})
 assert(duplicate.ok&&duplicate.tabs.length===3&&(await nativeCommand('find-retained',lookup)).code==='AMBIGUOUS','multiple exact matches refused')
 const copy=duplicate.tabs.find(t=>t.tabId===duplicate.selected)
 await nativeCommand('close',{scope:b.scope,tabId:copy.tabId,instanceId:copy.instanceId})
 assert((await nativeCommand('find-retained',lookup)).instanceId===tab.instanceId,'restored read after handback')
 const beforeRace=await stats()
 assert((await probe('hold')).ok,'arm read barrier')
 // Leave the composer in the same task as clicking Send. The pending scope lookup must
 // not navigate back to DSH once the user has explicitly chosen the portal.
 await go('agent');await waitUnbound()
 set('#pg-target',id);set('#pg-ask',latest)
 const raceStart=await last()
 const portalLink=all('nav button,nav [role="button"],nav span,nav a').find(el=>el.textContent.trim()===labels.portals)
 assert(!!portalLink,'native navigation target')
 click(pg('submit'));portalLink.click()
 await waitNative(id)
 await until(async()=>{const current=await stats();return current.waiting&&current.selected===tab.tabId&&current.visible===1},'hold between two native reads')
 const held=await logSince(owner,raceStart)
 assert(held.filter(e=>e.type==='tool/call'&&e.tool===tool).length===1&&!held.some(e=>e.type==='turn/end')&&
   one('[data-pg-app=portals]')&&one(np('close',tab.tabId)),'late send preserves portal')
 click(np('close',tab.tabId))
 await until(async()=>{const current=await stats();return current.waiting&&!current.tabs.some(t=>t.tabId===tab.tabId)},'close while reading')
 const repeated=await nativeCommand('close',address)
 await probe('resume')
 const records=await until(async()=>{const events=await logSince(owner,raceStart);return events.some(e=>e.type==='turn/end')&&events},'closed read settled')
 assert(records.filter(e=>e.type==='turn/start').length===1&&records.filter(e=>e.type==='turn/end').length===1&&
   !records.some(e=>e.type==='agent/error')&&one('[data-pg-app=portals]'),'late result does not change view')
 await denied({sid:owner,records},'CLOSED')
 await go('agent')
 const closed=await waitUnbound()
 assert(repeated.code==='CLOSED'&&closed.destroyed===beforeRace.destroyed+1&&closed.created===beforeRace.created&&
   !closed.tabs.some(t=>t.issueId===id),'native close race')
 const afterClose=await send(id,latest)
 const api=await evidence(afterClose,'fixture-api')
 await shown('重试用例未通过','pipeline failure reason')
 const noTab=await stats()
 assert(api.repository==='transit-service'&&api.startedAt==='2026-12-23T09:20:00.000Z'&&api.evidenceId==='EVID-25202'&&
   api.pipelineId==='DEMO-25202'&&api.status==='failed'&&noTab.outcome==='NO_TAB'&&noTab.selected===closed.selected&&
   noTab.visible===0&&noTab.created===closed.created,'native no-tab pipeline')
 Object.assign(checkResult.native,{closedOnce:closed.destroyed-beforeRace.destroyed,noTab:api.source,run:api.pipelineId,
   status:api.status,proof:api.evidenceId,apiRequest:noTab.request,apiTurn:api.turnId,apiReceipt:api.localReceiptId.slice(0,17)})
 await shot('30-no-tab')
 await go('ops');click('[data-ops-tab=sessions]');click(pg('selectRun',owner))
 click(pg('refreshRun',owner))
 await until(()=>all('.np-trace').length>=2,'native evidence in trajectory')
 await go('portals');await waitNative('PG-251')
 const survivor=a.tabs[0]
 click(np('read'))
 await until(()=>one(pg('cancelPortal')),'pin old draft')
 await go('portals');await waitNative('PG-251')
 click(np('close',survivor.tabId))
 await until(()=>one('.np-intro'),'last tab closes')
 set('[data-native-issue]','PG-251');click(np('open'))
 const renewed=await waitNative('PG-251')
 const original=renewed.tabs.find(t=>t.tabId===renewed.selected)
 assert(original.instanceId!==survivor.instanceId,'explicit reopen is a new instance')
 await go('agent')
 const unchanged=await last()
 click(pg('submit'))
 await until(()=>one('.pg-toast:not([hidden])')?.textContent.includes('原标签已关闭'),'reject replaced draft')
 assert(unchanged===await last()&&one(pg('cancelPortal')),'pinned draft cannot read replacement')
 click(pg('cancelPortal'))
 await go('portals');await waitNative('PG-251')
 assert((await probe('navigate',original)).code==='NAV_CHANGED'&&
   (await nativeCommand('find-retained',{...lookup,issueId:'PG-251'})).code==='NAV_CHANGED','same-origin object changed')
 const isolated=await probe('other')
 const prior=await nativeCommand('find-retained',lookup)
 const blocked=await nativeCommand('open',{scope:isolated.scope,issueId:id})
 const restored=await probe('restore')
 const invalid=await nativeCommand('bind',{...original,scope:b.scope})
 const final=await stats()
 assert(isolated.scope!==b.scope&&restored.scope!==isolated.scope&&prior.code==='SCOPE_MISMATCH'&&
   invalid.code==='SCOPE_MISMATCH'&&blocked.code==='SCOPE_MISMATCH'&&!final.tabs.length&&
   final.bindings===final.releases&&final.created===final.destroyed,'native isolation')
 Object.assign(checkResult.native,{created:final.created,destroyed:final.destroyed,finalVisible:final.visible})
 await go('agent')
}
async function relay(owner){
 const peer=await send('PG-253','需求会话核对 PG-253');
 assert(peer.sid!==owner,'independent peer session');
 await go('todos');
 phase('relay setup');
 click(pg('todo-tab','relay'));
 for(const id of ['PG-251','PG-253']){
   click(rly('preview',id));
   click(rly('confirm',id));
 }
 set(rly('sample'),'plain');
 click(rly('simulate'));
 assert(all('.rly-inbox-row').length===1&&!one('.rly-conclusion'),'ambiguous held');
 set(rly('sample'),'PG-251');click(rly('simulate'));
 assert(one(rly('continue','PG-251'))&&!one('[data-rly-thread="PG-253"] .rly-conclusion'),'one precise reply');
 set(rly('sample'),'PG-253');click(rly('simulate'));
 assert(all('.rly-conclusion').length===2,'two different threads');
 const n=all('.rly-event').length;
 click(rly('replay'));
 assert(all('.rly-event').length===n&&all('.rly-conclusion').length===2,'no duplicate after replay');
 await shot('11-private-routing');
 await ambiguousReplies(owner,peer.sid);
 const seq=await last();
 click(rly('continue','PG-251'));
 await until(()=>one('#pg-ask')?.value?.includes('林然的模拟回复'),'verify draft');
 assert(await last()===seq&&one('#pg-target').value==='PG-251'&&one('#pg-target').disabled&&one('#pg-ask').readOnly,'manual draft no submit');
 const out=await send('PG-251',null);
 assert(out.sid===owner,'reply to original session');
 await shown('林然的模拟回复','owner sees verified draft');
 await verifyReply(owner);
 await go('todos');
 click(pg('todo-tab','relay'));
 await until(()=>one('[data-rly-run=completed]'),'receipt visible');
 assert(!one(rly('continue','PG-251')),'consumed reply cannot be sent twice');
 click(rly('replay'));
 await until(()=>window.__pgBusy===false,'duplicate ignored');
 assert((await get('trace')).replyRuns.length===1,'no duplicate run');
 await shot('27-receipt');
 assert((await trace(peer.sid)).filter(e=>e.type==='turn/start').length===1,'other same-text session untouched');
 checkResult.ambiguous.quotedRuns=1;
}
async function verifyReply(owner){
 const list=(await get('trace')).replyRuns;
 const r=list?.[0];
 assert(list?.length===1&&r.issueId==='PG-251'&&r.sessionId===owner&&r.status==='completed'&&/^PG-R-[0-9a-f]{64}$/.test(r.runReceiptId),'verified local run receipt');
 const events=await trace(owner);
 const at=(key,t)=>events.find(v=>v.seq===r[key]&&v.type===t&&v.session===owner);
 assert(r.startSeq<r.userSeq&&r.userSeq<r.assistantSeq&&r.assistantSeq<r.endSeq&&at('startSeq','turn/start')&&
  at('userSeq','user/message')?.correlation===r.requestId&&at('assistantSeq','assistant/message')&&at('endSeq','turn/end')?.status==='completed','native event chain');
 const data=JSON.stringify([owner,r.requestId,r.turn,r.startSeq,r.userSeq,r.userMessageId,r.assistantSeq,r.assistantMessageId,r.endSeq]);
 const expected=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))),b=>b.toString(16).padStart(2,'0')).join('');
 assert(r.runReceiptId==='PG-R-'+expected,'receipt recomputed');
 checkResult.runReceiptTag=await hash(r.runReceiptId);
}
async function tools(){
 await go('portals');
 phase('portal');
 click(ptl('open')+'[data-id=issues]');click(ptl('takeover'));
 const note='[data-ptl-field=note]';
 set(note,'合成草稿');
 assert(one('[data-ptl-owner=human]'),'human takeover');
 click(ptl('return'));click(ptl('suggest'));set(note,'本人已修订');
 assert(one('[data-ptl-owner=human]')&&!one(ptl('apply'))&&one(note).value==='本人已修订','user input drops old plan');
 await shot('12-takeover');
 click(ptl('return'));click(ptl('pause'));click(ptl('resume'));click(ptl('suggest'));click(ptl('apply'));
 assert(one('[data-ptl-owner=agent]'),'return to agent');
 click(ptl('offline'));
 assert(one(ptl('save')).disabled,'disconnected save denied');
 click(ptl('offline'));click(ptl('save'));click(ptl('close'));
 assert(!one('[data-ptl=switch]'),'last portal closed');
 click(ptl('new'));
 assert(one(ptl('open')+'[data-id=issues]'),'catalog after close');
 await shot('13-portals');
 click(ptl('open')+'[data-id=repo]');
 click(ptl('select')+'[data-id="PG-252"]');
 click(ptl('audit'));
 await until(()=>one('#pg-ask')?.value==='核对门户 PG-252','review portal prompt');
 const entry=await send('PG-252',null);
 await shown('已核对 PG-252 的本地合成门户','bound portal result');
 const receipt=entry.records.find(r=>r.type==='tool/result'&&r.tool==='paymentgo_portal');
 assert(receipt?.issueId==='PG-252'&&receipt.portalId==='repo'&&receipt.status==='returned','DSH portal data bound');
 await go('portals');
 click(ptl('receive-audit'));
 await until(()=>one(ptl('apply')),'import matching portal evidence');
 assert(one(note).value===''&&body().includes('DSH已核对当前标签'),'receipt does not write');
 await shot('26-portal-proof');
 click(ptl('apply'));
 assert(one(note).value.includes('PG-252')&&!one(ptl('apply')),'use receipt once');
 click(ptl('takeover'));
 assert(!one(ptl('audit'))||one(ptl('audit')).disabled,'human owns tab');
 click(ptl('return'));
 click(ptl('save'));
 await go('cases');phase('expert');
 click('[data-cse-tab=tree]');
 assert(all('.cse-node').length>=3&&one('.cse-tree').textContent.includes('CASE-'),'case tree');
 await shot('14-experts');
 click('[data-cse-tab=ontology]');
 await shot('15-ontology');
 await go('ops');phase('bots');
 click('[data-ops-tab=team]');
 await until(()=>one('[data-team-for="PG-251"]'),'team');
 set('[data-team-note]','演练产品口径，首屏以展示实例计数');
 click('[data-team-action=record]');
 click('[data-team-key=se]');
 set('[data-team-note]','演练拆分，端侧与云侧并行补证');
 click('[data-team-action=record]');
 assert(one('[data-team-key=device][data-team-status=ready]')&&one('[data-team-key=cloud][data-team-status=ready]'),'parallel work ready');
 await shot('22-team');
 click('[data-ops-tab=bots]');
 click(ops('offline'));click('[data-ops-bot=server-review]');click(ops('run'));
 assert(one('.ops-run-meta')?.textContent.includes('PC 离线')&&!one('[data-ops-outcome=blocked]'),'simulated server run PC off');
 await shot('16-server-bot');
 click(ops('offline'));
 click('[data-ops-tab=models]');
 await shot('17-models');
 await go('studio');click(pg('studioSection','designer'));
 phase('card designer');
 click('[data-des=suggest]');click('[data-des=save]');
 assert(one('[data-des=version] option[value="2"]'),'card v2');
 set('[data-des=issue]','PG-252');
 click('[data-des=dsl]');
 const raw=one('[data-des=source]').value;
 set('[data-des=source]',JSON.stringify({...JSON.parse(raw),url:'not-permitted'}));
 click('[data-des=validate]');
 assert(one('[data-des-status][data-kind=error]'),'card rejects unknown fields');
 set('[data-des=source]',raw);
 click('[data-des=apply]');
 set('[data-des=issue]','PG-253');
 await shot('23-card-designer');
 await go('portals');click(pg('portalSection','devices'));phase('device test');
 click('[data-dev-device="phone"]');set('[data-dev-issue]','PG-253');
 set('[data-dev-mode]','duplicate');
 click('[data-dev-action=replay]');
 assert(one('[data-dev-verdict=ALERT]'),'device sample mismatch');
 set('[data-dev-mode]','window');click('[data-dev-action=replay]');
 assert(one('[data-dev-verdict=UNVERIFIED]'),'device sample unknown');
 click('[data-dev-action=evidence]');
 assert(one('[data-wsp-verdict=UNVERIFIED]'),'device drill into evidence');
 click('.pg-drawer '+pg('dismiss'));
 set('[data-dev-mode]','order');click('[data-dev-action=replay]');
 await shot('24-device');
 let result;
 const handler=e=>{
   if(e.source===one('[data-pg-hilog] iframe')?.contentWindow&&e.origin==='null'&&e.data?.type==='pg-hilog-check')result=e.data;
 };
 window.__pgHiLogTest=true;
 window.addEventListener('message',handler);
 await go('hilog');
 await until(()=>result,'HiLog plugin check');
 window.removeEventListener('message',handler);
 delete window.__pgHiLogTest;
 assert(result.ok&&result.records===455&&result.count>=15,'sandbox HiLog');
 checkResult.hilogChecks=result.count;
 checkResult.hilogRecords=result.records;
 await shot('18-hilog');
 await go('overview');
 phase('monitor');
 click(pg('brief'));
 await until(()=>one('[data-pg-report]')?.innerText.includes('已允许 1 次、拒绝 1 次'),'monitor aggregate');
 assert(one('[data-pg-report]').innerText.includes('缺少起始时间'),'unknown wait age');
 await shot('25-my-report');
 click('.pg-modal '+pg('dismiss'));
}
async function restart(){
 const s=await state(),owner=mine(s,'PG-251'),other=mine(s,'PG-252'),receiver=assigned(s)?.receiverSessionId;
 assert(owner&&other&&receiver&&new Set([owner,other,receiver]).size===3,'all session bindings survived');
 await verifyReply(owner);
 const empty=await stats();
 assert(empty.created===0&&!empty.tabs.length,'restart does not relaunch a tab');
 const proofs=(await trace(other)).filter(e=>e.nativeProof);
 assert(proofs.some(e=>e.nativeProof.source==='retained')&&proofs.some(e=>e.nativeProof.source==='fixture-api'),'native evidence survived restart');
 checkResult.owner=await hash(owner);checkResult.receiver=await hash(receiver);checkResult.other=await hash(other);
 assert(row(s,'PG-251').stories.length===4&&s.studio.projects['PG-251'].versions.length===2,'handoff survived');
 const first=await trace(owner),before=await trace(receiver);
 assert(first.filter(x=>x.type==='turn/end').length===6&&before.filter(x=>x.type==='turn/end').length===1,'no replay before opening history');
 click('.pg-ticket[data-issue="PG-253"]');click('.pg-tabs '+pg('tab','work'));
 assert(one('[data-wsp-alias]').value==='PG253-evidence','workspace survived');
 click('.pg-drawer '+pg('dismiss'));
 await go('ops');
 await until(()=>one(pg('selectRun',receiver)),'receiver in new DSH');
 click(pg('selectRun',receiver));click(pg('openSession',receiver));
 await shown('已核对 PG-251 交接','native receiver history survived');
 assert((await trace(receiver)).filter(x=>x.type==='turn/end').length===1,'receiver opened once');
 await go('overview');click('.pg-ticket[data-issue="PG-251"]');
 click('.pg-drawer-head '+pg('chat','PG-251'));
 await shown('林然的模拟回复','native owner history survived');
 await shot('19-reopened');
 const out=await send('PG-251','上一条是什么');
 assert(out.sid===owner,'owner continued after reboot');
 await shown('你上一条发的是','context retrieved');
 assert((await trace(owner)).filter(x=>x.type==='turn/end').length===7,'exact one new turn');
 await go('ops');click(pg('selectRun',owner));
 await shot('20-after-restart');
}
async function pair(role){
 const x=key=>'[data-xfer="'+key+'"]';
 const publish=async(kind,value)=>{
   window.__pgPairOut={kind,value};
   await until(()=>!window.__pgPairOut,'publish '+kind,55000);
 };
 const take=async kind=>{
   window.__pgPairIn=null;
   window.__pgPairRequest=kind;
   const parcel=await until(()=>window.__pgPairIn?.kind===kind&&window.__pgPairIn,'receive '+kind,62000);
   window.__pgPairIn=null;
   return parcel.value;
 };
 const enter=async()=>{
   await go('studio');
   click(pg('studioSection','transfer'));
   await until(()=>one(x('pair'))?.value&&window.__pgBusy===false,'prepare transfer');
 };
 const accept=async(value,marker)=>{
   phase('review '+marker);
   set(x('incoming'),value);click(x('preview'));
   assert(one(x('accept'))&&!one(x(marker)),'explicit local preview');
   click(x('accept'));await until(()=>one(x(marker)),'accept '+marker);
   set(x('incoming'),value);click(x('preview'));
   assert(!one(x('accept')),'reject repeated envelope');
 };
 checkResult.role=role;
 if(role==='A'){
   const a=await send('PG-251','汇报进度');
   checkResult.originSession=await hash(a.sid);
   await shown('本地工作台共 51 项需求','A report');
   await enter();
   const b=await take('peer');
   assert(b!==one(x('pair')).value,'different workstations');
   set(x('target'),b);click(x('issue'));
   const msg=await until(()=>one(x('outgoing'))?.value,'sample code');
   assert(/^PGX1\.H\.PG-251\./.test(msg),'fixed scenario');
   await publish('offer',msg);
   const slip=await take('receipt');
   assert(msg.split('.').at(-1)===slip.split('.').at(-1),'receipt matches offer');
   await accept(slip,'received');
   const s=await state();
   assert(mine(s,'PG-251')===a.sid&&!assigned(s)&&row(s,'PG-251').stage==='discover','A session and status unaffected');
   assert((await trace()).filter(r=>r.type==='turn/start').length===1,'A no hidden rerun');
   await go('ops');await shot('pair-A-trajectory');
 }else{
   await enter();
   await publish('peer',one(x('pair')).value);
   const msg=await take('offer');
   await accept(msg,'accepted');
   assert(!assigned(await state())?.receiverSessionId&&!(await trace()).some(r=>r.type==='turn/start'),'B no implicit prompt');
   click(x('receipt'));
   assert(!one(x('reply')),'B no receipt without tool');
   click(x('verify'));
   await until(()=>one('#pg-ask')?.value==='核对交接 PG-251','B draft');
   const run=await send('PG-251',null,'',true);
   const call=run.records.find(r=>r.type==='tool/call'&&r.tool==='paymentgo_handoff');
   assert(call?.correlation&&run.records.some(r=>r.type==='tool/result'&&r.correlation===call.correlation&&r.status==='returned'&&r.seq>call.seq),'B actual DSH receipt');
   await shown('已核对 PG-251 交接','B result rendered');
   checkResult.receiverSession=await hash(run.sid);
   await shot('pair-B-execution');
   await enter();
   await until(()=>one(x('verified')),'transfer reads receiver evidence');
   click(x('receipt'));
   const value=await until(()=>one(x('reply'))?.value,'B creates receipt');
   assert(/^PGX1\.R\.PG-251\./.test(value),'B fixed reply');
   await publish('receipt',value);
   const s=await state();
   assert(!mine(s,'PG-251')&&assigned(s)?.receiverSessionId===run.sid&&row(s,'PG-251').stories.length===4,'B own session and stories');
 }
}
async function crashTest(){
 if(!checkResult.reopened){
   const a=await send('PG-251','离线恢复标记 PG-251');
   await shown('已收到','saved history');
   checkResult.owner=await hash(a.sid);
   await until(()=>!window.__pgBusy,'owner committed');
   await go('agent');set('#pg-target','PG-252');set('#pg-ask','长回复');click(pg('submit'));
   const id=await until(async()=>mine(await state(),'PG-252'),'in flight binding');
   await shown('正在演示流式回复','stream begins');
   checkResult.inFlight=await hash(id);
   const events=await trace(id);
   assert(events.some(e=>e.type==='turn/start')&&!events.some(e=>e.type==='turn/end')&&!body().includes('第12段本地合成文字'),'interrupt only own live stream');
   checkResult.restart=true;
 }else{
   const s=await state(), owner=mine(s,'PG-251'),interrupted=mine(s,'PG-252');
   assert(owner&&interrupted&&owner!==interrupted,'recover distinct session bindings');
   checkResult.owner=await hash(owner);checkResult.inFlight=await hash(interrupted);
   const prior=await trace(owner),second=await trace(interrupted);
   assert(prior.filter(r=>r.type==='turn/end').length===1&&second.filter(r=>r.type==='turn/start').length===1,'no automatic replay after failure');
   await go('ops');await until(()=>one(pg('selectRun',interrupted)),'interrupted in catalog');
   click(pg('selectRun',interrupted));click(pg('openSession',interrupted));
   await shown('长回复','interrupted user entry');
   await delay(650);
   await shot('recovery-interrupted');
   assert(!body().includes('第12段本地合成文字'),'interrupted answer not completed');
   const reply=await send('PG-251','上一条是什么');
   assert(reply.sid===owner,'after crash original workspace');
   await shown('你上一条发的是','render previously committed history');
   await shown('离线恢复标记 PG-251','marker survives');
   await shot('recovery-first-session');
   const events=await trace(interrupted);
   assert(events.filter(e=>e.type==='turn/start').length===1&&!events.some(e=>e.type==='tool/call'),'no repeated execution after recovery');
 }
}
try{
 await initial();
 if(window.__pgRecovery){
   await crashTest();
 }else if(window.__pgPairRole){
   await pair(window.__pgPairRole);
 }else if(checkResult.reopened){
   await restart();
 }else{
   await dashboard();
   const sid=await conversation();
   await handoff(sid);
   await relay(sid);
   await tools();
   await nativeSuite();
   checkResult.restart=true;
 }
 if(!window.__pgRecovery||checkResult.reopened)await until(()=>window.__pgBusy===false,'no pending activity');
 checkResult.ok=true;
}catch(error){
 checkResult.fail=stage;
 checkResult.kind=error.name;
 try{await shot(checkResult.reopened?'restart-failed':'check-failed')}catch(captureError){checkResult.captureFailed=true}
}
window.__pgCheckResult={...checkResult,done:true};
