import {icon,esc} from './icons.mjs';
import {pages,filtered,stages,labels,addNote} from './data.mjs';
import {board,line,action,tool,seg,drawer,fillDrawer,modal,submit} from './board.mjs';
import {renderCases,recommend} from '../modules/cases.mjs';
import {renderRelay,getRelaySummary,refreshReplyRuns} from '../modules/relay.mjs';
import {renderOps} from '../modules/ops.mjs';
import {renderStudio} from '../modules/studio.mjs';
import {renderPortals} from '../modules/portals.mjs';
import {updateSignal,reportDialog} from './monitor.mjs';
import {resolveTeamAlias} from '../modules/team.mjs';
import {renderDevices} from '../modules/devices.mjs';
import {renderDesigner} from '../modules/designer.mjs';
import {renderTransfer} from '../modules/transfer.mjs';

const attrs=val=>'data-val="'+esc(val)+'"';
const subtitle={agent:'本机对话 · 需求与案例路由',overview:'先处理需要你判断的事项，其他需求按阶段跟进。',todos:'本人汇报、协作回复与待决事项',portals:'门户库、原生流水线与真机演练',studio:'原型版本、产品需求与交接',cases:'已验证的方法与本地候选',ops:'DSH 会话、Bot 和模型用量'};
const localTime=t=>Number.isFinite(t)&&t>0?new Date(t).toLocaleTimeString('zh-CN',{hour12:false}):'';
const key=id=>String(id||'').replace(/^session-/,'').slice(0,8);
const names={'turn/start':'回合开始','turn/end':'回合结束','agent/inbox/spliced':'输入已接收','tool/call':'请求工具','tool/result':'工具回执','agent/error':'运行异常','user/message':'用户消息','assistant/message':'助手回复','approval/asked':'等待审批','approval/decided':'审批决定','step/start':'步骤开始','step/end':'步骤结束','session/title':'会话标题','session/created':'创建会话'};
const status={failed:'失败',returned:'已返回',received:'收到记录',unknown:'结果待核实',cancelled:'已取消',completed:'已结束',interrupted:'已中断',ended:'结束',aborted:'已停止',ok:'完成'};

names['context/input']='上下文注入';
Object.assign(status,{'allowed-once':'允许一次',rejected:'拒绝',unavailable:'不可用',decided:'已决定'});
function rowsFor(live,ctx){
 return live.sessions.map(s=>({...s,activity:live.trace.filter(e=>e.session===s.id)}))
  .filter(s=>s.bound||s.id===ctx.state.personal||!s.blank||s.activity.length>0);
}
function nativeDetail({nativeProof:p}){
 if(!p)return '';
 const source={active:'可见原生页',retained:'保留的原生页','fixture-api':'合成接口'}[p.source];
 const status={success:'成功',failed:'失败',running:'运行中'}[p.status];
 return `<div class="np-trace"><strong>${esc(source)} · ${esc(p.issueId)}</strong>
   <span>${esc(p.pipelineId)} · ${esc(status)}</span>
   ${p.instanceId?`<span>页面 ${esc(p.instanceId.slice(0,8))}</span>`:`<span>${esc(p.repository)} · ${esc(p.evidenceId)} ${esc(p.failureReason)}</span>`}
   <code>回合 ${esc(p.turnId)} · 本地回执 ${esc(p.localReceiptId.slice(0,13))}</code></div>`;
}
function runHTML(ctx,limitTo){
 const info=ctx.live();
 const rows=rowsFor(info,ctx);
 const selected=limitTo?limitTo.sessionId:ctx.ui.liveId;
 const current=limitTo?rows.find(s=>s.id===selected):rows.find(s=>s.id===selected)||rows.find(s=>s.running)||rows[0];
 const label=limitTo?'这条需求还没有关联的本机会话':'还没有运行记录';
 if(!current)return `<div class="pg-empty pg-card">${icon('log',25)}<strong>${limitTo?.sessionId?'已绑定的会话暂不可用':label}</strong>
 <span class="pg-sub">从工作台进入对话后，此处记录真实 DSH 回合、工具和审批事件。</span>
 ${action(limitTo?'chat':'agent',limitTo?'打开需求会话':'打开 SuperAgent','chat','primary',attrs(limitTo?.id||''))}</div>`;
 const older=ctx.ui.traceDetail?.id===current.id?ctx.ui.traceDetail.rows:[];
 const all=[...new Map([...current.activity,...older].map(row=>[row.id,row])).values()].sort((a,b)=>b.id-a.id);
 const timeline=all.slice(0,120);
 return `<div class="pg-run-grid ${limitTo?'single':''}">
  ${limitTo?'':`<div class="pg-card pg-session-list"><div class="pg-row pg-run-hd">${icon('monitor')}本机 · ${rows.length} 个会话</div>
  ${rows.map(s=>`<button class="pg-run-option" data-pg-action="selectRun" data-val="${esc(s.id)}" aria-pressed="${s===current}"><div><b>${esc(s.title)}</b><span>${s.running?'运行中':'空闲'}</span></div><small>${esc(s.bound||'个人')}${s.receiver?' · 接收方':''} · ${esc(key(s.id))}</small></button>`).join('')}</div>`}
  <section class="pg-card pg-run-info">
   <div class="pg-row pg-wrap"><span class="pg-pill">DSH 会话</span><span class="pg-code">${esc(current.id)}</span><span class="pg-grow"></span>${action('openSession','回到对话','chat','',attrs(current.id))}</div>
   <h3>${esc(current.title)}</h3>
   <div class="pg-row pg-wrap pg-sub">${esc(current.bound||'个人工作区')}${current.receiver?' · 接收方':''}　·　${current.running?'运行中':'空闲'}　·　最近 ${timeline.length} 条元数据
     <span class="pg-grow"></span>${action('refreshRun','更新记录','refresh','quiet',attrs(current.id))}</div>
   <div class="pg-timeline">${timeline.length?timeline.map(e=>`<div class="pg-evt"><time>${esc(localTime(e.at))}</time><b>${esc(names[e.type]||e.type)}</b><span>${esc(e.tool||e.type)}</span><em>${esc(status[e.status]||e.status||'')}</em></div>${nativeDetail(e)}`).join(''):'<p class="pg-sub">尚未收到会话事件。请从原对话发送第一条消息。</p>'}</div>
  </section></div>`;
}
export function showRun(host,ctx,item){
 host.innerHTML='<div class="pg-live-content" data-live-issue="'+esc(item?.id||'')+'">'+runHTML(ctx,item)+'</div>';
}
export function renderRefresh(host,ctx){
 updateSignal(host,ctx);
 refreshReplyRuns(host,ctx);
 const live=ctx.live();
 host.querySelectorAll('[data-session-count]').forEach(el=>el.textContent=live.sessions.filter(x=>x.running).length+' 个会话运行中');
 const panel=host.querySelector('.pg-live-content');
 if(panel&&!panel.contains(document.activeElement)){
  const y=panel.querySelector('.pg-timeline')?.scrollTop||0;
  panel.innerHTML=runHTML(ctx,ctx.get(panel.dataset.liveIssue));
  const list=panel.querySelector('.pg-timeline');if(list)list.scrollTop=y;
 }
}

function todos(host,ctx){
 const {state,ui}=ctx;
 const tab=ui.todos?.tab||'pending';
 const summary=getRelaySummary(state);
 const list=state.items.filter(r=>r.health==='attention');
 const waits=state.items.filter(r=>r.health==='waiting');
 host.innerHTML=`<div class="pg-row pg-wrap pg-todo-bar">${seg([['pending','待我处理 '+list.length,'todos'],['waiting','等待协作 '+waits.length,'clock'],['relay','私聊协作'+(summary.pending?' '+summary.pending:''),'chat'],['history','本地动态','log']],tab,'todo-tab')}</div><div data-todo-body></div>`;
 const sub=host.querySelector('[data-todo-body]');
 if(tab==='relay')return renderRelay(sub,ctx);
 if(tab==='history'){
  sub.innerHTML=state.activities.length?state.activities.map(a=>`<button class="pg-activity" data-issue="${esc(a.id)}"><span>${esc(a.id)}</span><strong>${esc(a.title)}</strong><span>${esc(a.note)}</span></button>`).join(''):'<div class="pg-empty pg-card">还没有处理记录</div>';
  return;
 }
 const data=tab==='pending'?list:waits;
 sub.innerHTML=`<section class="pg-card pg-todo-list"><h3>${tab==='pending'?'需要你决定':'等待同事或外部证据'}</h3>${data.map(line).join('')||'<div class="pg-empty">当前没有待办</div>'}</section>
 <div class="pg-card pg-collab"><div><h3>${icon('chat',18)} 私聊协作</h3><p>${summary.pending?summary.pending+' 条需要本人核对':'两个需求发给同一位同事，模拟回复归属与去重。'} 对内汇报只显示在本机。</p></div>${action('relay','打开演练','arrow')}</div>`;
}

function agent(host,ctx){
 const {state,ui}=ctx;
 const data=ui.agent??={id:'',draft:''};
 const matched=ctx.get(data.id);
 const summary=getRelaySummary(state);
 const sessions=rowsFor(ctx.live(),ctx);
 const lists=state.items.filter(r=>r.health==='attention');
 host.innerHTML=`<div class="pg-agent-wrap">
 <div class="pg-agent-title">${icon('agent',28)}<h2>今天，有 ${lists.length} 件事需要你判断</h2></div>
 <div class="pg-agent-summary">${state.items.filter(x=>x.health==='waiting').length} 项等待协作　·　<span data-session-count></span>　·　${summary.pending} 条私聊待处理</div>
 <div class="pg-compose">
  <textarea id="pg-ask" aria-label="向 SuperAgent 提问" placeholder="说说你想做什么，或输入需求编号…" maxlength="4000">${esc(data.draft||'')}</textarea>
  <div class="pg-composer-tools pg-row pg-wrap">
   <select class="pg-input" id="pg-target" aria-label="目标会话"><option value="">自动识别需求</option>
    <option value="personal" ${data.id==='personal'?'selected':''}>个人工作区</option>
    ${state.items.map(r=>`<option value="${esc(r.id)}" ${matched===r?'selected':''}>${esc(r.id)} · ${esc(r.title)}</option>`).join('')}
   </select>
   <span class="pg-grow"></span><span class="pg-sub">本地演练模型</span>
   ${data.resume?action('exitReply','取消续接'):data.pin?action('cancelPortal','取消核对'):''}
   ${action('submit',data.resume?'确认发送到原会话':'发送','send','primary')}
  </div>
 </div>
 <div class="pg-route" data-route></div>
 <div class="pg-asks">${data.resume||data.pin?'':['汇报进度','读取演练','写入演练','长回复','查询最近流水线 PG-252'].map(x=>action('example',x,null,'',attrs(x))).join('')}</div>
 <section class="pg-two">
   <div class="pg-card pg-small-panel"><div class="pg-row"><h3>需要我处理</h3><span class="pg-grow"></span>${action('todos','全部','right','quiet')}</div>${lists.slice(0,4).map(r=>`<button type="button" data-issue="${esc(r.id)}"><span class="pg-code">${r.id}</span><b>${esc(r.next)}</b>${icon('right',13)}</button>`).join('')||'<p>本机没有待决项。</p>'}</div>
   <div class="pg-card pg-small-panel"><div class="pg-row"><h3>最近对话</h3><span class="pg-grow"></span>${action('ops','运行中心','right','quiet')}</div>${sessions.slice(0,4).map(s=>`<button data-pg-action="openSession" data-val="${esc(s.id)}"><span class="pg-code">${esc(s.bound||'个人')}</span><b>${esc(s.title)}</b>${icon('right',13)}</button>`).join('')||'<p>发送后，回复与审批会在官方对话中显示。这里只列本机已有会话。</p>'}
   </div>
 </section>
 <p class="pg-sub pg-explain">发送只进入本机 DSH。回复由本地规则生成，读写演练使用内存计数器，不会发给同事。</p>
 </div>`;
 const sel=host.querySelector('#pg-target'),ask=host.querySelector('#pg-ask');
 if(data.pin){sel.disabled=true;ask.readOnly=true;}
 if(data.resume){sel.value=data.resume.issueId;sel.disabled=true;ask.readOnly=true;}
 const target=()=>{
   if(data.resume){
     const ref=data.resume;
     const item=ctx.get(ref.issueId);
     return item&&sel.value===ref.issueId&&item.version===ref.version&&item.sessionId===ref.sessionId&&
       ask.value===data.draft&&!data.assignment?item:false;
   }
   const ids=ask.value.toUpperCase().match(/\b(?:PG|AR|SR)[-_]?[A-Z\d]+(?:[-_][A-Z\d]+)*\b/g)||[];
   const resolved=ids.length?resolveTeamAlias(state,ask.value):'';
   if(sel.value==='personal')return null;
   if(sel.value)return ids.length&&resolved!==sel.value?false:ctx.get(sel.value);
   if(ids.length)return resolved?ctx.get(resolved):false;
   const candidates=state.items.filter(r=>ask.value.length>=4&&ask.value.includes(r.title));
   if(candidates.length===1)return candidates[0];
   return null;
 };
 function route(){
   const r=target(), c=recommend(ask.value+' '+(r?.title||''),state)[0];
   if(data.resume){
     const ref=data.resume;
     host.querySelector('[data-route]').innerHTML=r===false?'<span class="pg-bad">绑定已变更，请取消续接并核对原会话</span>':
       '<span data-reply-draft class="pg-pill">仅续接原会话</span> '+esc(ref.issueId+' '+ref.version+' · 原问题 '+ref.questionId+' · 回复 '+ref.messageId+' · 会话 '+key(ref.sessionId));
     host.querySelector('[data-pg-action=submit]').disabled=r===false;
     return;
   }
   if(data.id!==sel.value)delete data.assignment;
   data.draft=ask.value;data.id=sel.value;
   host.querySelector('[data-route]').innerHTML=r===false?`<span class="pg-bad">需求编号不唯一或不存在，请明确选择目标</span>`:`<div class="pg-row pg-wrap">${icon('branch',14)} <b>${r?esc(r.id+' · '+r.title):'个人工作区'}</b><span>${(r?r.sessionId:state.personal)?'继续原会话':'发送时创建独立会话'}</span>
   ${c?action('case-ref','参考 '+c.id,'book','quiet',attrs(c.id)):''}</div>`;
   if(data.pin&&r!==false){
     host.querySelector('[data-route]').innerHTML='<span class="pg-pill">仅核对原生标签</span> '+esc(data.id+' · 实例 '+data.pin.instanceId.slice(0,8))+'　关闭或重开后请重新发起';
   }
   if(data.assignment&&r!==false){
     const card=state.studio?.cards?.find(c=>c.id===data.assignment);
     host.querySelector('[data-route]').innerHTML='<span class="pg-pill">模拟接收方</span> '+esc(sel.value)+' · '+(card?.receiverSessionId?'回到接收方原会话':'发送时建立独立接收会话')+'　<button type="button" class="pg-btn quiet" data-pg-action="exitHandoff">退出接收方</button>';
   }
   host.querySelector('[data-pg-action=submit]').disabled=r===false||!ask.value.trim();
 }
 ask.oninput=sel.onchange=route;route();renderRefresh(host,ctx);
 host.querySelectorAll('[data-pg-action=example]').forEach(b=>b.onclick=()=>{ask.value=b.dataset.val;route();ask.focus()});
 function send(){const r=target();if(r===false||!ask.value.trim())return;void ctx.start(r?.id||'',ask.value.trim(),data.assignment,data.resume,data.pin)}
 host.querySelector('[data-pg-action=submit]').onclick=send;
 ask.onkeydown=e=>{if(!data.resume&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}};
}

function sections(host,ctx,key){
 const tools=key==='studio';
 const tab=tools?(ctx.ui.studioSection||'prototype'):(ctx.ui.portalSection||'library');
 const menu=tools?[['prototype','产品需求与交接','studio'],['designer','AI 卡片设计','layers'],['transfer','双端联调','branch']]:[['library','门户库 · 多标签','grid'],['native','原生门户','monitor'],['devices','鸿蒙设备与自动化','phone']];
 host.innerHTML=`<div class="pg-subnav">${seg(menu,tab,tools?'studioSection':'portalSection')}</div><div data-section="${tab}"></div>`;
 const body=host.querySelector('[data-section]');
 const view={prototype:renderStudio,designer:renderDesigner,library:renderPortals,native:ctx.nativePortals.mount,devices:renderDevices,transfer:renderTransfer}[tab];
 view(body,ctx);
}
export function showPage(host,ctx,key){
 const {ui,state}=ctx;
 const busy=ui.issue||ui.layer;
 const actions=key==='overview'?action('import','导入需求','download')+action('new-request','新建需求','plus','primary'):key==='agent'?action('openDsh','原生对话','chat'):key==='todos'?action('create','创建 Issue','plus','primary'):'';
 const n=state.items.length;
 host.innerHTML=`<div class="pg-shell" ${busy?'inert':''}>
  <header class="pg-top"><div class="pg-brand">${icon('brand',20)}</div><b>PaymentGo</b><span class="pg-slash">/</span><span>${esc(pages[key])}</span><div class="pg-grow"></div>
   ${ctx.account?'<div class="pg-account-tools">':''}
   <button class="pg-btn quiet pg-signal" data-pg-action="brief" title="专属汇报">${icon('agent',15)}<span data-signal>向我汇报</span></button>
   <button type="button" class="pg-connect" data-pg-action="connections" title="查看插件连接" aria-label="查看插件连接"><i></i><span data-pg-live>本机启动中</span></button>
   ${ctx.account?`<button type="button" class="pg-btn pg-account-button" data-pg-account="details" aria-haspopup="dialog" title="账号详情">${ctx.account.badge()}</button>`:''}
   <span class="pg-pill pg-env">合成演练</span>${tool('help','工作台说明','help')}${ctx.account?'</div>':''}</header>
  <div class="pg-content pg-surface-${key}"><div class="pg-inner">
    <div class="pg-heading"><div><h1>${esc(pages[key])}</h1><p>${esc(subtitle[key])}</p></div>
    <div class="pg-grow"></div><div class="pg-row pg-wrap">${actions}</div></div>
    <div class="pg-page"></div>
    <div class="pg-status"><span>${n} 条需求 · 独立工作区</span><span data-pg-save></span><span>${ctx.account?'PaymentGo UAT 0.3.0　·　':''}DSH 0.4.0-alpha.1</span></div>
  </div></div>
 </div>${ui.issue?drawer(ctx):['brief','connections'].includes(ui.layer)?reportDialog(ctx):modal(ctx)}<div class="pg-toast" data-pg-toast hidden role="status"></div>`;
 if(ctx.account)host.querySelector('[data-pg-account="details"]').onclick=ctx.account.open;
 const page=host.querySelector('.pg-page');
 const mounts={overview:board,agent,todos,portals:sections,studio:sections,cases:renderCases,ops:renderOps};
 mounts[key](page,ctx,key);
 fillDrawer(host,ctx);
 updateSignal(host,ctx);
 host.onclick=async e=>{
   const n=e.target.closest('[data-pg-action],[data-issue]');if(!n||!host.contains(n))return;
   if(n.dataset.issue){ctx.issue(n.dataset.issue);return}
   const a=n.dataset.pgAction, v=n.dataset.val;
   if(['example','submit'].includes(a))return;
   if(a==='studioSection'||a==='portalSection'){
     ui[a]=v;ctx.render();host.querySelector('.pg-content').scrollTop=0;return;
   }
   if(a==='brief'){ui.layer='brief';ctx.render();void ctx.refresh();return}
   if(a==='connections'){
     ui.capabilities=null;ui.layer='connections';ctx.render();
     try{ui.capabilities=await ctx.connectors()}catch{ui.capabilities={failed:true}}
     if(ui.layer==='connections')ctx.render();return;
   }
   if(a==='runs'){ctx.go('ops',{tab:'sessions'});return}
   if(a==='askReport'){ctx.go('agent',{id:'personal',draft:v});return}
   if(a==='designer'){ui.studioSection='designer';ui.designer={id:v};ctx.go('studio');return}
   if(a==='team'){ui.team={id:v};ctx.go('ops',{tab:'team'});return}
   if(a==='tab'){ui.issueTab=v;ctx.render();const c=host.querySelector('.pg-drawer-scroll');if(c)c.scrollTop=0;return}
   if(a==='cancelPortal'){ui.agent={id:ui.agent.id,draft:''};ctx.render();return}
   if(a==='exitReply'){ui.agent={id:'',draft:''};ctx.go('todos',{tab:'relay'});return}
   if(a==='exitHandoff'){ui.agent={id:ui.agent.id,draft:''}; ctx.render();return}
   if(a==='view'){ui.view=v;ctx.render();return}
   if(a==='clear'){ui.filter={};ctx.render();return}
   if(a==='wide'){ui.wide=!ui.wide;ctx.render();return}
   if(a==='dismiss'){ui.issue=null;ui.layer=null;ctx.render();return}
   if(a==='import'||a==='create'||a==='help'){ui.layer=a;ctx.render();host.querySelector('.pg-modal input')?.focus();return}
   if(a==='new-request'){ctx.go('studio',{id:'PG-251',createRequested:true});return}
   if(a==='todo-tab'){ctx.go('todos',{tab:v});return}
   if(a==='relay'){ctx.go('todos',{tab:'relay'});return}
   if(a==='resolve'){
     const r=ctx.get(v);if(r?.id!=='PG-247'||r.health!=='attention')return;
     r.health='active';r.next='券包折叠方案 · 等待端云排期';addNote(state,r,'选择券包折叠，保留优惠合计。');ctx.save();ctx.render();return;
   }
   if(a==='tree'){ctx.go('cases',{tab:'tree',issueId:v});return}
   if(a==='case-ref'){ctx.go('cases',{tab:'library',id:v});return}
   if(a==='to-studio'){ctx.go('studio',{id:v,tab:'preview'});return}
   if(a==='openDsh'){ctx.openDsh();return}
   if(a==='chat'){await ctx.chat(v);return}
   if(a==='openSession'){ui.layer=null;ui.issue=null;ctx.openDsh(v);return}
   if(a==='selectRun'){
     ui.liveId=v;ui.traceDetail=null;ctx.render();
     try{
       const rows=await ctx.getTrace(v)
       if(ui.liveId===v&&host.isConnected&&host.dataset.pgApp===key){
         ui.traceDetail={id:v,rows:rows.trace};renderRefresh(host,ctx)
       }
     }catch{ctx.toast('详细回执暂不可用，保留已收到的事件')}
     return
   }
   if(a==='refreshRun'){
     try{const rows=await ctx.getTrace(v);ui.traceDetail={id:v,rows:rows.trace};ctx.render()}
     catch{ctx.toast('读取本机轨迹失败，已保留当前记录')}return;
   }
   if(pages[a])ctx.go(a);
 };
 host.onsubmit=e=>{if(!e.target.dataset.pgForm)return;e.preventDefault();submit(e.target,ctx)};
 if(key==='studio'&&ui.studio?.createRequested){delete ui.studio.createRequested;page.querySelector('[data-std="new"]')?.click()}
}
