/** Opt-in real DSH browser regression, with generated per-run data and no external messaging. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { replyDraft } from '../runtime/plugins/desk/reply.mjs';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const app=fileURLToPath(new URL('../runtime/launch.mjs',import.meta.url));
const root=mkdtempSync(join(realpathSync(tmpdir()),'pg-dual-'));
const digest=x=>createHash('sha256').update(x).digest('hex');
const sample=JSON.stringify(['demo-A','req-01',7,11,12,'msg-01',14,'answer-01',16]);
assert.equal(digest(sample),'40841d030dd7d482620086190b5560d8418509c3da5d7faf8a2b2b9eb8e519dc');
const voice=['PG-251','PG-253'];
const outputs=[];
let phase='initial';
const env={PG_REVIEW_ROOT:root,PG_REVIEW_SELF_TEST:'1',DSH_HOME:join(root,'dsh'),HOME:join(root,'home'),USERPROFILE:join(root,'home'),TMPDIR:join(root,'tmp'),LOCALAPPDATA:join(root,'local'),APPDATA:join(root,'appdata'),PATH:process.env.PATH,LANG:'zh_CN.UTF-8'};
if(process.platform==='win32')Object.assign(env,{SystemRoot:process.env.SystemRoot,windir:process.env.windir,TEMP:env.TMPDIR,TMP:env.TMPDIR});
for(const k of ['workspace','home','tmp','dsh','local','appdata'])mkdirSync(join(root,k));
async function pass(reopen){
 phase='start';
 const child=spawn(process.execPath,[app],{env,cwd:join(root,'workspace'),stdio:['pipe','pipe','ignore']});
 const exit=once(child,'exit');
 let browser;
 try {
   const hello=new Promise((res,rej)=>{
     let buf='';
     child.stdout.on('data',v=>{buf+=v;if(buf.includes('\n')){try{res(JSON.parse(buf.split('\n')[0]))}catch{rej(Error('handshake'))}}});
     exit.then(()=>rej(Error('early exit')));
   });
   const boot=await Promise.race([hello,pause(40000,null,{ref:false}).then(()=>{throw Error('startup timeout')})]);
   assert.ok(boot.type==='ready'&&/^http:\/\/127\.0\.0\.1:\d+\/\?token=/.test(boot.url));
   const origin=new URL(boot.url).origin;
   browser=await chromium.launch({headless:true,executablePath:process.env.PG_TEST_CHROMIUM||undefined,args:['--disable-background-networking','--disable-component-update','--disable-sync']});
   const context=await browser.newContext({locale:'zh-CN',viewport:{width:1360,height:860},acceptDownloads:false});
   const errors=[];
   await context.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.origin===origin||['about:','data:','blob:'].includes(u.protocol))return r.continue();
     errors.push('outbound');return r.abort();
   });
   const p=await context.newPage();
   p.setDefaultTimeout(12500);p.on('pageerror',()=>errors.push('page'));
   const api=endpoint=>p.evaluate(async path=>(await fetch('/api/paymentgo/'+path,{headers:{'X-Pg-Local':'1'}})).json(),endpoint);
   const q=sel=>p.locator(sel).first();
   const click=sel=>q(sel).click();
   const rly=(a,id)=>'[data-rly="'+a+'"]'+(id?'[data-id="'+id+'"]':'');
   const go=async label=>p.locator('nav').getByText(label,{exact:true}).first().click();
   const relay=async()=>{await go('我的待办');await click('[data-pg-action=todo-tab][data-val=relay]');await q(rly('simulate')).waitFor()};
   async function waitFor(fn,name){
      phase=name;
      for(let i=0;i<150;i++){const ok=await fn();if(ok)return ok;await pause(110)}
      throw Error(name);
   }
   await p.goto(boot.url,{waitUntil:'domcontentloaded'});
   await q('.pg-ticket').waitFor();
   if(await p.getByText(/预览版说明|Preview notice/i).count())await p.getByRole('button',{name:/^(继续|Continue)$/}).first().click();
   if(!reopen){
    for(const id of voice){
     phase='bind '+id;
     await go('SuperAgent');await q('#pg-target').selectOption(id);
     await q('#pg-ask').fill('开始独立演练 '+id);
     if(id==='PG-253'){
       // The submitter owns the task, not the panel the operator chose while it was in flight.
       const release=Promise.withResolvers();
       let waiting=false;
       await p.route(origin+'/api/paymentgo/scope',async route=>{
         const response=await route.fetch();
         waiting=true;
         await release.promise;
         await route.fulfill({response});
       },{times:1});
       try{
         await click('[data-pg-action=submit]');
         await waitFor(()=>waiting,'hold scope response');
         await go('快捷入口');
         await click('[data-pg-action=portalSection][data-val=native]');
         await q('[data-section=native]').waitFor();
       }finally{release.resolve()}
     }else await click('[data-pg-action=submit]');
     await waitFor(async()=>{
       const item=(await api('state')).value.items.find(x=>x.id===id);
       return item?.sessionId&&(await api('trace')).trace.some(x=>x.session===item.sessionId&&x.type==='turn/end');
     },'first turn '+id);
     if(id==='PG-253'){
       await waitFor(()=>p.evaluate(()=>window.__pgBusy===false),'submit completed');
       assert.equal(await p.locator('[data-pg-app=portals] [data-section=native]').count(),1);
     }
    }
    await relay();
    for(const id of voice){await click(rly('preview',id));await click(rly('confirm',id))}
    const inject=async value=>{await q(rly('sample')).selectOption(value);await click(rly('simulate'))};
    for(const x of ['plain','stranger','bot','echo','stale'])await inject(x);
    assert.equal(await p.locator('[data-rly=continue]').count(),0);
    await click(rly('offline'));
    for(const id of [...voice].reverse())await inject(id);
    assert.equal(await p.locator('[data-rly=continue]').count(),0);
    await click(rly('offline'));await click(rly('replay'));
    await waitFor(async()=>{
      const matched=(await api('state')).value.relay?.events.filter(v=>v.route==='matched')||[];
      return matched.length===voice.length&&voice.every(id=>matched.filter(m=>m.issue===id).length===1);
    },'two exact matches');
    const value=(await api('state')).value;
    const [d1,d2]=voice.map(id=>replyDraft(value,id));
    assert.ok(d1&&d2&&d1.resume.sessionId!==d2.resume.sessionId);
    const post=async data=>p.evaluate(async body=>(await fetch('/api/paymentgo/reserve-reply',{method:'POST',headers:{'Content-Type':'application/json','X-Pg-Local':'1'},body:JSON.stringify(body)})).status,data);
    for(const change of [{sessionId:d2.resume.sessionId},{messageId:d2.resume.messageId},{questionId:d2.resume.questionId},{version:'v9.1'}]){
      assert.equal(await post({...d1.resume,text:d1.text,...change}),409);
    }
    for(const d of [d2,d1]){
      const t=d.resume;
      phase='submit '+t.issueId;
      await click(rly('continue',t.issueId));
      await q('[data-reply-draft]').waitFor();
      assert.equal(await q('#pg-target').inputValue(),t.issueId);
      assert.ok(await q('#pg-target').isDisabled()&&await q('#pg-ask').getAttribute('readonly')!==null);
      await click('[data-pg-action=submit]');
      const result=await waitFor(async()=>(await api('trace')).replyRuns.find(x=>x.messageId===t.messageId&&x.status==='completed'),'receipt '+t.issueId);
      for(const [k,v] of Object.entries(t))assert.ok(result[k]===v);
      const a=result;
      assert.ok(a.runReceiptId==='PG-R-'+digest(JSON.stringify([a.sessionId,a.requestId,a.turn,a.startSeq,a.userSeq,a.userMessageId,a.assistantSeq,a.assistantMessageId,a.endSeq])));
      assert.equal(await post({...t,text:d.text}),409);
      outputs.push(result);
      await relay();await click(rly('replay'));
    }
   }
   phase=reopen?'reloaded':'cross-check';
   const {replyRuns,trace}=await api('trace');
   assert.equal(replyRuns.length,2);
   assert.equal(new Set(replyRuns.map(x=>x.sessionId)).size,2);
   assert.equal(new Set(replyRuns.map(x=>x.requestId)).size,2);
   assert.equal(new Set(replyRuns.map(x=>x.runReceiptId)).size,2);
   assert.equal(trace.filter(x=>x.type==='turn/start').length,4);
   assert.equal(trace.filter(x=>x.type==='turn/end'&&x.status==='completed').length,4);
   for(const t of outputs){
     assert.ok(replyRuns.some(x=>x.sessionId===t.sessionId&&x.requestId===t.requestId&&x.runReceiptId===t.runReceiptId));
     const own=trace.filter(x=>x.session===t.sessionId);
     assert.equal(own.filter(x=>x.type==='turn/end').length,2);
     assert.ok(own.some(x=>x.type==='user/message'&&x.correlation===t.requestId&&x.seq===t.userSeq));
     assert.ok(!trace.some(x=>x.session!==t.sessionId&&x.correlation===t.requestId));
   }
   assert.equal(errors.length,0);
   console.log(JSON.stringify({reopen,sessionCount:2,delivered:replyRuns.length,turns:trace.filter(x=>x.type==='turn/end').length,receiptTags:outputs.map(t=>digest(t.runReceiptId).slice(0,12))}));
 }finally{
   await browser?.close();
   if(child.stdin.writable)child.stdin.end('stop\n');
   const timer=setTimeout(()=>child.kill('SIGTERM'),9000);
   try{assert.equal((await exit)[0],0)}finally{clearTimeout(timer)}
 }
}
try{await pass(false);await pass(true)}
catch(e){console.error('Failure in '+phase, e.name, e.stack?.split('\n').find(s=>s.includes('dual-reply.integration.mjs'))?.split(':').slice(-2).join(':'));process.exitCode=1}
finally{rmSync(root,{recursive:true,force:true})}
