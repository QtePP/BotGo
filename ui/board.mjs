import {icon,esc} from './icons.mjs';
import {names,owners,stages,stageKeys,heading,filtered,labels,inbound,newId,addNote,item} from './data.mjs';
import {renderWorkspace} from '../modules/workspace.mjs';
import {recommend} from '../modules/cases.mjs';

const count=n=>'<span class="pg-count">'+n+'</span>';
export const action=(id,label,symbol='',cls='',data='')=>`<button type="button" class="pg-btn ${cls}" data-pg-action="${id}" ${data}>${symbol?icon(symbol,15):''}${esc(label)}</button>`;
export const tool=(id,label,symbol,data='')=>`<button type="button" class="pg-btn quiet pg-ico" data-pg-action="${id}" title="${esc(label)}" aria-label="${esc(label)}" ${data}>${icon(symbol,17)}</button>`;
export const seg=(rows,on,key)=>`<div class="pg-seg">${rows.map(([k,text,ic])=>`<button type="button" data-pg-action="${key}" data-val="${esc(k)}" aria-pressed="${on===k}">${ic?icon(ic,14):''}${esc(text)}</button>`).join('')}</div>`;
export const opts=(list,value)=>list.map(x=>`<option value="${esc(x)}" ${value===x?'selected':''}>${esc(x)}</option>`).join('');
export const avatar=who=>`<span class="pg-av c${Math.max(0,owners.indexOf(who))}">${esc(who?.slice(0,1)||'我')}</span>`;
const age=r=>{const ms=Date.parse(r.modified); if(!Number.isFinite(ms))return r.source==='DevOps 样例'?'DevOps':r.source||'演练'; const min=Math.max(0,Math.floor((Date.now()-ms)/60000));return min<1?'刚刚':min<60?min+' 分钟前':new Date(ms).toLocaleDateString('zh-CN')};
function card(r){
  const step=stageKeys.indexOf(r.stage);
  return `<button class="pg-ticket pg-${r.health}" type="button" data-issue="${esc(r.id)}">
    <div class="pg-line"><b>${esc(r.id)}</b><span>${esc(age(r))}</span>${r.sessionId?icon('chat',14):''}</div>
    <div class="pg-ticket-title">${esc(r.title)}</div>
    <div class="pg-line pg-mini"><span>${esc(r.version)}</span><em>${esc(r.business)}</em>${avatar(r.owner)}<small>${esc(r.owner)}</small></div>
    <div class="pg-bottom"><span>${esc(r.next)}</span><span aria-label="${stages[r.stage]}" class="pg-bars">${stageKeys.map((s,i)=>`<i class="${i<=step?'lit':''}"></i>`).join('')}</span></div>
  </button>`
}
export function line(r){
  return `<button class="pg-record pg-${r.health}" type="button" data-issue="${esc(r.id)}">
   <span class="pg-code">${esc(r.id)}</span><span class="pg-rec-title">${esc(r.title)}</span>
   <span>${esc(stages[r.stage])}</span><span class="pg-row">${avatar(r.owner)}${esc(r.owner)}</span>
   <span class="pg-state">${esc(r.next)}</span>${icon('right',14)}
  </button>`;
}
function band(list){
 const mine=list.filter(x=>x.health==='attention'),wait=list.filter(x=>x.health==='waiting').length;
 const active=list.filter(x=>x.health==='active').length;
 return `<div class="pg-band">
  <div class="pg-counter"><div><strong>${mine.length}</strong>件需要你决定</div>
   <span>${wait} 项等协作 · ${active} 项执行中</span>
  </div>${mine.length?mine.slice(0,3).map(r=>`<button class="pg-decision" data-issue="${esc(r.id)}">
   <div class="pg-row"><small>${esc(r.id)}</small><span>${esc(heading(r))} ${icon('arrow',13)}</span></div>
   <b>${esc(r.title)}</b><p>${esc(r.next)}</p></button>`).join(''):'<div class="pg-clear-state">'+icon('check',19)+' 当前范围没有待决定事项</div>'}
 </div>`;
}
function cards(rows,ui){
 const list=filtered({items:rows},ui.filter);
 if(!list.length)return `<div class="pg-empty">${icon('search',25)}<strong>没有匹配的需求</strong>${action('clear','清空筛选','reset')}</div>`;
 if(ui.view==='list')return `<div class="pg-card pg-records">${list.map(line).join('')}</div>`;
 if(ui.view==='focus'){
   const todo=list.filter(r=>r.health==='attention');
   const open=list.filter(r=>r.health==='waiting');
   return `<div class="pg-group"><h3>待我处理 ${count(todo.length)}</h3>${todo.length?todo.map(line).join(''):'<p class="pg-sub">当前无待处理事项</p>'}</div>
   <div class="pg-group"><h3>等待协作 ${count(open.length)}</h3>${open.length?open.map(line).join(''):'<p class="pg-sub">当前无协作阻塞</p>'}</div>`;
 }
 const groups=ui.view==='version'?[...new Set(list.map(r=>r.version))].sort((a,b)=>b.localeCompare(a,undefined,{numeric:true})).map(x=>[x,x]):Object.entries(stages);
 return `<div class="pg-columns" style="--columns:${groups.length}">${groups.map(([key,title],i)=>{
   const items=list.filter(r=>r[ui.view==='version'?'version':'stage']===key).sort((a,b)=>Number(b.health==='attention')-Number(a.health==='attention'));
   return `<section class="pg-col pg-step${i%5}"><div class="pg-col-head"><i></i>${esc(title)}${count(items.length)}</div>
      ${items.map(card).join('')||'<div class="pg-placeholder">暂无需求</div>'}</section>`;
 }).join('')}</div>`;
}
export function board(host,ctx){
 const {state,ui}=ctx,f=ui.filter;
 host.innerHTML=`<div data-focus-band></div><div class="pg-controls">
  <label class="pg-search">${icon('search',16)}<input id="pg-q" value="${esc(f.search||'')}" placeholder="搜索编号、需求或负责人" autocomplete="off" aria-label="搜索需求"><kbd>/</kbd></label>
  ${seg([['stage','按阶段','grid'],['version','按版本','layers'],['focus','专注','focus'],['list','列表','list']],ui.view,'view')}
  <select class="pg-input" id="pg-business" aria-label="筛选业务"><option value="">全部业务</option>${opts(names,f.business)}</select>
  <select class="pg-input" id="pg-version" aria-label="筛选版本"><option value="">全部版本</option>${opts([...new Set(state.items.map(r=>r.version))],f.version)}</select>
  <label class="pg-check"><input type="checkbox" id="pg-focus" ${f.focus?'checked':''}>只看需我处理</label>
  <span class="pg-total"></span></div><div data-pg-board></div>`;
 function update(){
  const rows=filtered(state,{...f,focus:false});
  host.querySelector('[data-focus-band]').innerHTML=band(rows);
  host.querySelector('.pg-total').textContent=filtered(state,f).length+' / '+state.items.length;
  host.querySelector('[data-pg-board]').innerHTML=cards(state.items,ui);
 }
 host.querySelector('#pg-q').oninput=e=>{f.search=e.target.value;update()};
 host.querySelector('#pg-business').onchange=e=>{f.business=e.target.value;update()};
 host.querySelector('#pg-version').onchange=e=>{f.version=e.target.value;update()};
 host.querySelector('#pg-focus').onchange=e=>{f.focus=e.target.checked;update()};
 update();
}
const attr=id=>'data-val="'+esc(id)+'"';
const metric=r=>r.id==='PG-251'?['3 种状态','首发卡片']:r.id==='PG-253'?['2 个卡位','按展示核验']:r.id==='PG-247'?['−¥20','展示样例']:['v'+(r.version?.replace(/^v/,'')||'1.0'),'当前版本'];
const purpose={discover:['产品 · 澄清与原型','对照页面状态和需求口径，先稳定本版交互。'],design:['SE · 测试方案','拆分验收口径、风险、端云变更与测试范围。'],build:['开发 · 端云联调','分开跟踪端侧与云侧，合并后再核对运行版本。'],verify:['测试 · 证据复核','分别核对预期序列与实际回执，缺少证据时不签收。'],release:['交付 · 版本回看','复核归档结果、例外与可复用的检查步骤。']};
export function surface(r,state){
 const weight=r.stage==='verify'?['tool','hero','criteria','team']:['hero','tool','criteria','team'];
 const reasons=recommend(r.title+' '+r.summary,state);
 return {
  surfaceId:'pg-'+r.id+'-overview',version:1,order:weight,
  data:{title:r.title,summary:r.summary,stage:r.stage,criteria:r.criteria??[],tag:r.business,metric:metric(r),signal:r.next,
   stories:r.stories?.length??0,session:r.sessionId||null,case:reasons[0]?.id||null},
  components:{hero:{kind:'Summary'},tool:{kind:'StageTool',title:purpose[r.stage]?.[0]||'交付物',description:purpose[r.stage]?.[1]||''},criteria:{kind:'Acceptance'},team:{kind:'Activities'}}
 };
}
function surfaceUI(r,ctx){
 const model=surface(r,ctx.state), d=model.data;
 const at=r.stage==='discover'&&r.id==='PG-251';
 const out={
  Summary:()=>`<section class="pg-feature"><div><div class="pg-small-label">${esc(d.tag)}　·　${esc(stages[r.stage])}</div><h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p></div>
   <div class="pg-metric"><b>${esc(d.metric[0])}</b><small>${esc(d.metric[1])}</small></div></section>`,
  StageTool:c=>`<section class="pg-tool-card"><div class="pg-row">${icon('layers')}<b>${esc(c.title)}</b><span class="pg-pill">本地演练</span></div><p>${esc(c.description)}</p>
   <div class="pg-tool-row"><b>当前动作</b><span>${esc(d.signal)}</span></div>
   <div class="pg-tool-row"><b>验收口径</b><span>${d.criteria.length} 条　·　${d.stories} 个已拆分 Story</span></div>
   <div class="pg-tool-row"><b>专家经验</b><span>${d.case?'已匹配 '+esc(d.case)+'，需重新核验':'尚未命中，可从当前任务建立候选'}</span></div>
   <div class="pg-row pg-wrap">${at?action('to-studio','打开原型工坊','studio','primary',attr(r.id)):action('tab',r.stage==='verify'?'核验端云证据':'打开需求交付物','layers','primary',attr(r.stage==='verify'?'evidence':'work'))}
    ${action('tree','查看专家树','branch','',attr(r.id))}${action('team','编队分工','user','',attr(r.id))}${action('chat','和助手对话','chat','quiet',attr(r.id))}
   </div></section>`,
  Acceptance:()=>`<section class="pg-section"><h3>验收口径 · ${d.criteria.length} 条</h3>${d.criteria.map(c=>`<div class="pg-criterion">${icon('circle',13)}<span>${esc(c)}</span></div>`).join('')}<p class="pg-sub">口径仅供核对，不代表当前版本已通过。</p></section>`,
  Activities:()=>`<section class="pg-section"><h3>需求记录</h3>
    ${(r.notes||[]).slice(0,3).map(n=>`<div class="pg-criterion">${icon('clock',14)}${esc(n.note)}</div>`).join('')||'<p class="pg-sub">还没有本地更新</p>'}
    <div class="pg-row">${action('tab','添加记录','plus','quiet',attr('notes'))}${r.sessionId?action('chat','回到原会话','chat','quiet',attr(r.id)):''}</div>
  </section>`,
 };
 return model.order.map(k=>{const c=model.components[k];return out[c.kind](c)}).join('');
}

export function drawer(ctx){
 const r=ctx.get(ctx.ui.issue);
 if(!r)return '';
 const tab=ctx.ui.issueTab;
 const full=!!ctx.ui.wide;
 return `<div class="pg-shade" data-pg-action="dismiss"></div>
 <section class="pg-drawer ${full?'pg-wide':''}" role="dialog" aria-label="需求 ${esc(r.id)}">
  <header class="pg-drawer-head"><div class="pg-row"><b class="pg-code">${esc(r.id)}</b><span class="pg-pill">${esc(r.business)}</span><small>${esc(r.source)}</small><span class="pg-grow"></span>
    ${action('chat',r.sessionId?'原会话':'对话','chat','',attr(r.id))}${tool('wide',full?'恢复宽度':'展开详情','expand')}${tool('dismiss','关闭需求详情','close')}</div>
   <h2>${esc(r.title)}</h2>
   <div class="pg-row pg-sub">${avatar(r.owner)}${esc(r.owner)}<span>·</span>${esc(r.version)}<span class="pg-grow"></span><span>${esc(heading(r))}</span></div>
   <div class="pg-steps">${stageKeys.map((k,i)=>`<div class="${k===r.stage?'current':i<stageKeys.indexOf(r.stage)?'passed':''}"><i></i>${esc(stages[k])}</div>`).join('')}</div>
  </header>
  <div class="pg-drawer-scroll">
   ${r.health==='attention'||r.health==='waiting'?`<div class="pg-intervene"><div class="pg-row">${icon(r.health==='attention'?'alert':'clock',17)}<b>${esc(r.next)}</b></div>
    <div class="pg-row pg-wrap">${r.id==='PG-251'?action('to-studio','对照原型','studio','primary',attr(r.id)):r.id==='PG-247'?action('resolve','采用券包折叠','check','primary',attr(r.id)):action('tab','查看本轮证据','checklist','',attr('evidence'))}
    ${action('tab','记录处理意见','file','quiet',attr('notes'))}${['PG-251','PG-253'].includes(r.id)?action('relay','私聊协作','chat','quiet'):''}</div></div>`:''}
   <nav class="pg-tabs">${[['summary','概览'],['work','工作区'],['evidence','验收证据'],['trace','对话轨迹'],['notes','记录'],['dsl','布局 DSL']].map(([k,label])=>`<button type="button" aria-pressed="${k===tab}" data-pg-action="tab" data-val="${k}">${label}</button>`).join('')}</nav>
   <div class="pg-draw-content">${tab==='summary'?surfaceUI(r,ctx):tab==='dsl'?'<p class="pg-sub">此页展示实际驱动概览的本地声明式布局。仅用于演练，未对接远程 A2UI 服务。</p><pre class="pg-json">'+esc(JSON.stringify(surface(r,ctx.state),null,2))+'</pre>':
    tab==='notes'?`<form data-pg-form="note" class="pg-form"><label>本次处理意见<textarea class="pg-input" name="text" required maxlength="700" placeholder="记录影响范围、下一步或仍需补齐的证明"></textarea></label>
    <label>任务状态<select name="status" class="pg-input">${['attention','active','waiting'].map(k=>`<option value="${k}" ${r.health===k?'selected':''}>${esc(labels[k])}</option>`).join('')}</select></label>
    <div class="pg-row">${action('dismiss','取消')}<button class="pg-btn primary" type="submit">保存记录</button></div></form>
    ${(r.notes||[]).map(n=>`<div class="pg-criterion">${esc(n.note)}</div>`).join('')}`:''}
   </div></div>
 </section>`;
}
export function fillDrawer(host,ctx){
 const r=ctx.get(ctx.ui.issue),tab=ctx.ui.issueTab;
 if(!r)return;
 const sub=host.querySelector('.pg-draw-content');
 if(tab==='work'||tab==='evidence')renderWorkspace(sub,ctx,r,tab);
 if(tab==='trace')ctx.renderLive(sub,r);
}
export function modal(ctx){
 const mode=ctx.ui.layer;if(!mode)return '';
 const id=newId(ctx.state);
 let m='',title='';
 if(mode==='import'){
   title='从 DevOps 导入';
   m=`<p class="pg-sub">本轮仅使用离线候选，不会访问真实平台。</p><form class="pg-form" data-pg-form="import">
   ${inbound().map(x=>{const done=!!ctx.get(x.id);return `<label class="pg-import"><input type="checkbox" name="ids" value="${x.id}" ${done?'disabled':''}><div><b>${esc(x.title)}</b><div class="pg-sub">${x.id}　${x.business} · ${x.version}</div></div>${done?'<small>已导入</small>':''}</label>`}).join('')}
   <div class="pg-foot">${action('dismiss','取消')}<button type="submit" class="pg-btn primary">导入选中需求</button></div></form>`;
 }else if(mode==='create'){
   title='创建 Issue';m=`<form class="pg-form" data-pg-form="create"><label>标题<input name="title" class="pg-input" placeholder="需要解决什么问题？" maxlength="100" required></label>
    <div class="pg-cols2"><label>业务<select name="biz" class="pg-input">${opts(names,ctx.ui.filter.business)}</select></label><label>负责人<select name="owner" class="pg-input">${opts(owners,'宋宁')}</select></label></div>
    <label>问题描述<textarea name="desc" class="pg-input" maxlength="1000" placeholder="补充背景、预期与可复核的现象"></textarea></label>
    <div class="pg-foot"><span class="pg-sub">${id} · 本机保存</span><span class="pg-grow"></span>${action('dismiss','取消')}<button type="submit" class="pg-btn primary">创建 Issue</button></div></form>`;
 }else if(mode==='help'){
  title='本机工作台';m=`<div class="pg-info">
    <p><b>专属汇报</b>　在每个业务页右上角查看本机进度和需你核对的审批。点击绿色连接状态可检查插件。</p>
    <p><b>本机 DSH</b>　使用官方 0.4.0-alpha.1 预览版源码构建，独立 SQLite 会话和工作区，默认由本地规则生成回复。${ctx.account?'当前工作区按已核验的账号隔离。退出登录将关闭这个工作区的本地服务。':'没有使用你的正式账号与会话。'}</p>
    <p><b>实际执行</b>　在对话中输入「读取演练」「写入演练」「上一条是什么」或「长回复」。写入仅限本次进程的内存计数，需要在官方会话批准。</p>
    <p><b>合成业务</b>　需求、私聊、远端 Bot、测试回执和门户均为本机演练，不对外发送、不进行交易，不代表企业验收。</p>
    <p><b>只读插件</b>　侧栏的 HiLog 工作台可打开已获准的本地日志。切换离开该插件后不保留文件内容。</p>
    <p class="pg-sub">${ctx.account?'PaymentGo UAT 0.3.0':'PaymentGo 0.2.1 · 评审版'}　·　上游 e018ed8b</p>${action('connections','查看插件连接','shield')+action('brief','向我汇报','agent','quiet')}</div>`;
 }
 return `<div class="pg-shade" data-pg-action="dismiss"></div><section role="dialog" aria-label="${title}" class="pg-modal"><div class="pg-row"><h2>${title}</h2><span class="pg-grow"></span>${tool('dismiss','关闭','close')}</div>${m}</section>`;
}
export function submit(form,ctx){
 const {ui,state}=ctx,f=new FormData(form);
 if(form.dataset.pgForm==='create'){
  const title=f.get('title').trim();if(!title)return ctx.toast('请输入标题');
  const r=item(Number(newId(state).slice(3)),names.indexOf(f.get('biz')),title,0,owners.indexOf(f.get('owner')),'attention','补充验收口径',f.get('desc').trim());
  r.source='本地 Issue';state.items.unshift(r);addNote(state,r,'创建本地 Issue');ctx.save();ui.filter={};ctx.issue(r.id);return;
 }
 if(form.dataset.pgForm==='import'){
  const ids=f.getAll('ids'),rows=inbound().filter(r=>ids.includes(r.id)&&!ctx.get(r.id));if(!rows.length)return ctx.toast('请选择未导入的需求');
  for(const r of rows)addNote(state,r,'从本地候选导入');
  state.items.unshift(...rows);ui.filter={};ui.layer=null;ui.view='stage';ctx.save();ctx.render();ctx.toast('已导入 '+rows.length+' 条离线需求');return;
 }
 if(form.dataset.pgForm==='note'){
  const r=ctx.get(ui.issue),note=f.get('text').trim();if(!note)return ctx.toast('请先填写意见');
  const next=f.get('status');
  if(next==='waiting'&&r.health!=='waiting')r.waitingSince=new Date().toISOString();
  if(next!=='waiting')delete r.waitingSince;
  r.next=note.slice(0,70);r.health=next;addNote(state,r,note);ctx.save();ctx.issue(r.id);ctx.toast('已记录本次处理意见');
 }
}
