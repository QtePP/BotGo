import {esc,icon} from './icons.mjs';
import {getRelaySummary} from '../modules/relay-rules.mjs';

const format=t=>new Date(t).toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
const questionList=['我现在有多少个需求在跑？','哪些任务已经卡了半个小时？','哪些问题需要我确认？','有哪些待处理的审批？'];
const link=(name,what,val,symbol)=>`<button type="button" class="pg-btn quiet" data-pg-action="${name}" data-val="${esc(val||'')}">${symbol?icon(symbol,15):''}${esc(what)}</button>`;

/** Only match approvals by session + approval ID. Replayed user messages are not confirmations. */
export function snapshot(state,live,now=Date.now()){
  const relay=getRelaySummary(state),mine=state.items.filter(t=>t.health==='attention');
  const waiting=state.items.filter(t=>t.health==='waiting');
  const stalled=[],unmeasured=[];
  for(const x of waiting){
    const start=Date.parse(x.waitingSince);
    if(!Number.isFinite(start)||start>now)unmeasured.push(x);
    else if(now-start>=30*60000)stalled.push(x);
  }
  const byId=new Map(live.sessions.map(s=>[s.id,s]));
  const approvals=live.pending.map(p=>({...p,info:byId.get(p.session)}));
  const lastBySession=new Map();
  for(const e of live.trace){
    if(!['turn/end','agent/error','tool/result','turn/start','approval/asked','approval/decided'].includes(e.type)||lastBySession.has(e.session))continue;
    const s=byId.get(e.session);
    if(s)lastBySession.set(e.session,{e,s});
  }
  const running=live.sessions.filter(s=>s.running);
  return {mine,waiting,relay,stalled,unmeasured,running,approvals,recent:[...lastBySession.values()].slice(0,5)};
}
function entry(e){
  if(e.type==='approval/decided')return e.status==='allowed-once'?'已允许一次':e.status==='rejected'?'已拒绝':'审批已关闭';
  if(e.type==='approval/asked')return '收到审批请求';
  if(e.type==='agent/error')return '本轮有异常';
  if(e.type==='tool/result')return e.status==='returned'?'工具有回执':'工具需核对';
  if(e.type==='turn/start')return '本轮开始';
  return e.status==='completed'?'本轮结束':'已停止或中断';
}
export function updateSignal(host,ctx) {
 const live=ctx.live();
 for(const b of host.querySelectorAll('[data-signal]')){
    const n=live.pending.length, running=live.sessions.filter(s=>s.running).length;
    b.textContent=!live.connected?'本机重连中':n?n+' 项审批待核对':running?running+' 个会话运行中':'向我汇报';
    b.parentElement.classList.toggle('pg-flag',!!n);
 }
 const area=host.querySelector('[data-pg-report]');
 if(area&&!area.contains(document.activeElement))area.innerHTML=brief(ctx);
}
function brief(ctx){
 const data=ctx.live(),stat=data.overview,snap=snapshot(ctx.state,data);
 const metrics=[['需求推进中',ctx.state.items.filter(x=>x.health==='active').length],['待我判断',snap.mine.length],['等协作',snap.waiting.length],['会话运行中',snap.running.length]];
 const recent=snap.recent.map(({s,e})=>`<button type="button" class="pg-feed-row" data-pg-action="openSession" data-val="${esc(s.id)}">
    <span class="pg-code">${format(e.at)}</span><b>${esc(s.bound||'独立会话')}${s.receiver?' · 接收方':''}　${esc(s.title)}</b>
    <span>${entry(e)}</span>${icon('right',14)}
 </button>`).join('');
 return `<div class="pg-sub">${data.connected?'本机 DSH · 更新于 '+format(data.at||Date.now()):'连接中断 · 暂时保留上次快照'}　仅向本人展示</div>
  <section class="pg-brief-numbers">${metrics.map(([label,count])=>`<div><b>${count}</b><span>${label}</span></div>`).join('')}</section>
  ${snap.approvals.map(x=>`<div class="pg-signal-box">${icon('alert',15)}<b>${esc(x.info?.bound||'本机会话')}</b><span>${x.info?.running?'等待审批':'审批没有对应回执，需核对'} · ${esc(x.tool)}</span>${x.info?link('openSession','查看原会话',x.session,'right'):''}</div>`).join('')}
  <div class="pg-brief-list"><h3>需要关注</h3>
  ${snap.mine.map(x=>`<button type="button" class="pg-feed-row" data-issue="${esc(x.id)}"><span class="pg-code">${esc(x.id)}</span><b>${esc(x.title)}</b><span>${esc(x.next)}</span>${icon('right',14)}</button>`).join('')||'<p class="pg-sub">没有待决定事项</p>'}
  ${snap.stalled.map(x=>`<button type="button" class="pg-feed-row" data-issue="${esc(x.id)}"><span class="pg-code">${esc(x.id)}</span><b>${esc(x.title)}</b><span>等待已超过半小时</span>${icon('right',14)}</button>`).join('')}
  ${snap.relay.pending?`<div class="pg-row">${link('relay',snap.relay.pending+' 条私聊事项需核对','','chat')}</div>`:''}
  ${snap.unmeasured.length?`<p class="pg-sub">${snap.unmeasured.length} 条等待事项缺少起始时间，无法判断是否超时。</p>`:''}
  </div>
  <div class="pg-brief-list"><div class="pg-row"><h3>本机执行</h3><span class="pg-grow"></span>${link('runs','全部轨迹','','ops')}</div>
  ${recent||'<p class="pg-sub">还没有已记录的对话。从 SuperAgent 发起一次提问即可查看。</p>'}
  ${stat?`<div class="pg-brief-foot">保留记录中有 ${stat.turns} 个结束回合、${stat.calls} 次工具调用。审批已允许 ${stat.allowed} 次、拒绝 ${stat.rejected} 次。回合结束不代表验收通过。</div>`:''}
  </div>
  <div class="pg-brief-list"><h3>问问 SuperAgent</h3><div class="pg-row pg-wrap">${questionList.map(q=>link('askReport',q,q,'agent')).join('')}</div></div>`;
}
function services(ctx){
 const list=ctx.ui.capabilities;
 if(!list)return '<div class="pg-empty">正在读取本机插件</div>';
 if(!list.rows)return `<div class="pg-empty">连接状态暂不可用${link('connections','重试','','refresh')}</div>`;
 const title={local:'本机已接通',rehearsal:'本地演练',unavailable:'未接入'};
 return `<p class="pg-sub">此设备运行本地评审版。连接能力来自当前 DSH 插件，不使用企业身份或个人浏览器资料。</p><div class="pg-service-list">${list.rows.map(it=>`<div class="pg-service" data-service="${esc(it.id)}"><div class="pg-row"><b>${esc(it.label)}</b><span class="pg-pill">${esc(title[it.mode]||'待核对')}</span><span class="pg-grow"></span><small class="pg-code">${esc(it.provider)}</small></div><p>${esc(it.description)}</p></div>`).join('')}</div><div class="pg-row pg-wrap"><span class="pg-sub">能力接口 v${esc(list.version)} · 仅当前工作台</span><div class="pg-grow"></div>${link('connections','刷新状态','','refresh')}</div>`;
}
export function reportDialog(ctx){
 const specs=ctx.ui.layer==='connections';
 return `<div class="pg-shade" data-pg-action="dismiss"></div><section class="pg-modal pg-brief" role="dialog" aria-label="${specs?'插件连接':'专属汇报'}">
   <header class="pg-row">${icon(specs?'shield':'agent',21)}<h2>${specs?'插件连接':'专属汇报'}</h2><span class="pg-grow"></span>
   <button type="button" class="pg-btn quiet pg-ico" data-pg-action="dismiss" aria-label="关闭">${icon('close')}</button></header>
   ${specs?services(ctx):'<div data-pg-report>'+brief(ctx)+'</div>'}
 </section>`
}
