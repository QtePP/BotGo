import { pages,seed,addNote } from './data.mjs';
import { replyDraft,matchesReply } from '../runtime/plugins/desk/reply.mjs';
import { icon,esc,drawPath } from './icons.mjs';
import { showPage, showRun, renderRefresh } from './views.mjs';
import { createWindowDesk } from './account/desk.mjs';
import accountStyle from './account/account.css';
import style from './base.css';
import { createNativePortals } from '../modules/native-portal.mjs';
import nativeStyle from '../modules/native-portal.css';
import portals from '../modules/portals.css';
import cases from '../modules/cases.css';
import ops from '../modules/ops.css';
import studio from '../modules/studio.css';
import relay from '../modules/relay.css';
import workspace from '../modules/workspace.css';
import monitor from './monitor.css';
import devices from '../modules/devices.css';
import team from '../modules/team.css';
import designer from '../modules/designer.css';
import transfer from '../modules/transfer.css';

const css=style+'\n'+[portals,nativeStyle,cases,ops,studio,relay,workspace,monitor,devices,team,designer,transfer,accountStyle].join('\n');
const request=async(path,body,signal)=>{
  signal.throwIfAborted();
  const response=await fetch('/api/paymentgo/'+path,{signal,credentials:'same-origin',cache:'no-store',
    method:body?'POST':'GET',headers:{'X-Pg-Local':'1',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(!response.ok&&path==='reserve-reply')throw Error('回复已提交、绑定已变更或状态未知，请核对原会话，不要重发');
  if(!response.ok)throw Error(response.status===409?'另一个窗口已更新数据，请刷新后重试':'本机服务暂不可用，请保留当前窗口');
  const result=await response.json();
  signal.throwIfAborted();
  return result;
};

function makeDesk(ctx,account){
  const lifetime=new AbortController();
  const local=(path,body,signal=lifetime.signal)=>request(path,body,signal);
  const run=account?.run??(async(load,commit)=>{
    const data=await load({signal:lifetime.signal});
    if(!disposed)commit(data);
  });
  let botgoOrigin=null;
  let mounted=null,panelVersion=0,active='',ready=false,loadErr='',rev=0,saveError='',queue=Promise.resolve(true),liveOk=false;
  let trace=[],replyRuns=[],overview=null,approvals=[],updatedAt=0,lastHit=0,toastTimer,disposed=false,pending=0,opening=false,inFlight=false;
  const nativePortals=createNativePortals(window.chrome?.webview);
  const state=seed(),ui={filter:{},view:'stage',issue:null,layer:null};
  const get=(id)=>state.items.find(r=>r.id===id);
  const query=(sel)=>mounted?.querySelector(sel);
  function live(){
    const catalog=ctx.sessions.list.getSnapshot();
    const all=catalog.ids.map(id=>catalog.byId[id]).filter(Boolean);
    const sessions=all.map(s=>({id:s.id,title:s.displayTitle||s.title||'会话',running:s.running,blank:s.blank,updatedAt:s.updatedAt,
      bound:state.items.find(r=>r.sessionId===s.id)?.id||state.studio?.cards?.find(c=>c.receiverSessionId===s.id)?.issueId,
      receiver:!!state.studio?.cards?.some(c=>c.receiverSessionId===s.id),selected:!!s.retainedBy?.mainView}));
    return {connected:liveOk,sessions,trace,replyRuns,overview,pending:approvals,at:updatedAt,model:'BotGo 本地演练'};
  }
  function updateBusy(){
    if(disposed)return;
    const activity=live().sessions;
    window.__pgBusy=!!(opening||pending||saveError||activity.some(s=>s.running));
  }
  function save(){
    if(!ready||disposed)return Promise.resolve(false);
    const value=JSON.parse(JSON.stringify(state));pending++;updateBusy();
    const write=async()=>{
      try{
        const patch=await local('save',{value,rev});
        if(disposed)return false;
        rev=patch.rev;saveError='';return true;
      }catch(e){
        if(disposed)return false;
        saveError='未保存 · '+e.message;
        toast(saveError);
        return false;
      }finally{pending--;updateBusy();syncStatus()}
    };
    queue=queue.then(write,write);return queue;
  }
  function syncStatus(){
    const n=query('[data-pg-save]');
    if(n){n.textContent=saveError|| (pending?'正在保存':'本机保存');n.classList.toggle('pg-bad',!!saveError)}
    const mark=query('[data-pg-live]');
    if(mark){mark.textContent=liveOk?'本机已连接':'正在连接';mark.classList.toggle('pg-off',!liveOk)}
  }
  async function refresh(){
    if(disposed||inFlight)return;
    inFlight=true;
    try{
      await run(({signal})=>local('trace',null,signal),data=>{
        liveOk=true;trace=data.trace;overview=data.overview;approvals=data.pending||[];updatedAt=Date.now();
        if(data.diagnostic)toast(data.diagnostic);
        const nextRuns=data.replyRuns||[];
        const runsChanged=replyRuns.length!==nextRuns.length||nextRuns.some((r,i)=>r.requestId!==replyRuns[i]?.requestId||r.status!==replyRuns[i]?.status);
        replyRuns=nextRuns;
        const hit=trace[0]?.id||0;
        if(hit!==lastHit||runsChanged||ui.layer==='brief'){lastHit=hit;if(mounted&&ready)renderRefresh(mounted,api)}
      });
    }catch{liveOk=false}
    finally{inFlight=false}
    syncStatus();updateBusy();
  }
  function toast(m){
    if(disposed)return;
    clearTimeout(toastTimer);
    const n=query('[data-pg-toast]');
    if(!n)return;
    n.textContent=m;n.hidden=false;
    toastTimer=setTimeout(()=>{n.hidden=true},3600)
  }
  function render(){
    if(!mounted||disposed)return;
    panelVersion++;
    nativePortals.unmount();
    if(!ready){
      mounted.innerHTML=loadErr?'<div class="pg-empty"><strong>'+esc(loadErr)+'</strong><button class="pg-btn" data-again>重新加载</button></div>':'<div class="pg-loading" aria-label="读取本机工作台"></div>';
      const again=query('[data-again]');if(again)again.onclick=()=>load();
      return;
    }
    const pos=query('.pg-content')?.scrollTop||0;
    const left=query('.pg-columns')?.scrollLeft||0;
    const cardTop=query('.pg-drawer-scroll')?.scrollTop||0;
    try{
      showPage(mounted,api,active);
      if(botgoOrigin){
        const label=query('.pg-top > b');
        if(label){
          const home=document.createElement('a');
          home.textContent='BotGo';home.title='返回 BotGo 任务台';home.href=botgoOrigin+'/';
          home.rel='noreferrer';home.style.cssText='text-decoration:none;color:inherit';
          label.replaceChildren(home);
        }
      }
      if(query('.pg-content'))query('.pg-content').scrollTop=pos;
      if(query('.pg-columns'))query('.pg-columns').scrollLeft=left;
      if(query('.pg-drawer-scroll'))query('.pg-drawer-scroll').scrollTop=cardTop;
      syncStatus();
    }catch(e){
      console.error('BotGo panel',active,e.name,e.message.slice(0,110));
      mounted.innerHTML='<div class="pg-empty">页面暂时不可用，已保留工作区。<button class="pg-btn">返回交付概览</button></div>';
      query('button').onclick=()=>go('overview');
    }
  }
  function go(page,params){
    if(disposed)return;
    if(!pages[page]&&page!=='hilog')return;
    if(page==='hilog'&&!ctx.slots.entriesOfSlot('sidebar.panellist').some(s=>s.options.id==='pg-hilog'))return toast('此工作台未装配 HiLog 插件');
    ui.issue=null;ui.layer=null;
    if(page==='studio'&&params)ui.studioSection='prototype';
    if(params)ui[page]={...params};
    if(page===active){render();return}
    ctx.layout.selectPanel('pg-'+page);
  }
  function issue(id,tab='summary',mode){
    if(disposed)return;
    if(!get(id))return;
    if(mode&&tab==='evidence'){
      const next=ui.workspace??={};
      next[id]={expanded:{},...next[id],mode};
    }
    ui.layer=null;ui.issue=id;ui.issueTab=tab;render();
    const d=query('.pg-drawer-scroll');if(d)d.scrollTop=0;
    query('.pg-drawer [data-pg-action="dismiss"]')?.focus({preventScroll:true});
  }
  async function load(){
    try{
      const data=await local('state');
      if(disposed)return;
      if(data.value){
        if(data.value.schema!==1||!Array.isArray(data.value.items))throw Error('不支持的本机数据版本');
        Object.assign(state,data.value);
      }
      rev=data.rev;ready=true;liveOk=true;render();
      if(!data.value)await save();
      await refresh();
    }catch(e){if(!disposed){loadErr=e.message;render()}}
  }
  async function ensure(id,assignment,original,signal){
    signal.throwIfAborted();
    const req=id?get(id):null;
    if(id&&!req)throw Error('找不到目标需求');
    const card=assignment?state.studio?.cards?.find(c=>c.id===assignment&&c.issueId===id&&c.kind==='delegate'&&c.status==='accepted'):null;
    if(assignment&&!card)throw Error('此项委托尚未接收或已失效');
    if(!await queue||saveError)throw Error('本地更改尚未保存，请刷新后核对');
    signal.throwIfAborted();
    let sid=card?card.receiverSessionId:req?req.sessionId:state.personal;
    if(original&&sid!==original)throw Error('原会话已变更，本次私聊续接已停止');
    const scope=await local('scope',{id:id||'personal',assignment},signal);
    signal.throwIfAborted();
    if(sid){
      const found=ctx.sessions.list.getSnapshot().byId[sid];
      if(!found)throw Error('当前会话不在目录中，请检查归档状态');
      if(found.cwd&&found.cwd!==scope.path)throw Error('绑定会话的工作区已变更，请核对');
      return sid;
    }
    const ws=await ctx.workspaces.create({path:scope.path});
    signal.throwIfAborted();
    sid=await ctx.uiWorkspace.connectWorkspace(ws.workspaceId);
    signal.throwIfAborted();
    if(!sid)throw Error('无法创建本次会话');
    if(card){
      if(sid===req.sessionId)throw Error('接收方工作区冲突，已停止');
      card.receiverSessionId=sid;
      addNote(state,req,'已为接收方绑定独立演练会话');
    } else if(req){req.sessionId=sid;addNote(state,req,'已绑定独立的本机会话')}
    else state.personal=sid;
    if(!await save())throw Error('绑定未保存，请检查本机状态');
    return sid;
  }
  async function start(id,text,assignment,resume,pin){
    if(opening||disposed||!ready)return;
    const origin=mounted,version=panelVersion,editor=ui.agent;
    const submittedChoice=editor?.id,submittedText=editor?.draft;
    const current=()=>!disposed&&origin===mounted&&origin?.isConnected&&version===panelVersion;
    opening=true;updateBusy();const main=query('[data-pg-action="submit"]');if(main)main.disabled=true;
    async function submit({signal}){
      const confirmTarget=()=>{
        if(!resume)return;
        const draft=replyDraft(state,id);
        if(disposed||assignment||!draft||!matchesReply(draft.resume,resume)||draft.text!==text||
            resume!==ui.agent?.resume||replyRuns.some(row=>matchesReply(resume,row))){
          throw Error('请核对原会话、消息引用与续接状态，当前草稿已停止');
        }
      };
      confirmTarget();
      const validPin=async()=>!resume&&!assignment&&text==='读取原生门户 '+id&&await nativePortals.matches(pin,id)&&
        pin===ui.agent?.pin&&!disposed&&id===ui.agent?.id;
      const expired='原标签已关闭或页面已变更。请取消此草稿，在目标页重新发起核对。';
      if(pin&&!await validPin())throw Error(expired);
      const sid=await ensure(id,assignment,resume?.sessionId,signal);
      signal.throwIfAborted();
      if(text){
        const outcome=await ctx.sessions.using(sid,{source:'paymentgo',facets:{conversation:true}},async ref=>{
          const b=await ref.ready;
          signal.throwIfAborted();
          let requestId;
          if(pin){
            if(!await validPin()||get(id)?.sessionId!==sid)return {expired:true};
            requestId='pgview-'+pin.instanceId+'-'+crypto.randomUUID().replaceAll('-','').slice(0,16);
          }
          if(resume){
            confirmTarget();
            if(sid!==resume.sessionId||ctx.sessions.list.getSnapshot().byId[sid]?.running!==false)throw Error('原会话不空闲，请稍后核对');
            const reservation=await local('reserve-reply',{...resume,text},signal);
            requestId=reservation.requestId;
            if(typeof requestId!=='string'||!requestId)throw Error('未确认续接编号，已停止发送');
          }
          signal.throwIfAborted();
          return await b.session.prompt([{type:'text',text}],'queue',undefined,requestId);
        });
        if(outcome?.expired)throw Error(expired);
        if(!outcome?.ok||outcome?.value?.accepted!==true)throw Error('发送状态未确认，请到原会话核对，勿重复发送');
      }
      return sid;
    }
    function opened(sid){
      if(text){
        // A reply may arrive after a new draft or another main panel has taken focus.
        if(editor!==ui.agent||editor?.id!==submittedChoice||editor?.draft!==submittedText)return;
        ui.agent={id:'',draft:''};
        if(!current()&&active==='agent'&&!ui.issue&&!ui.layer)render();
      }
      if(!current())return;
      ui.issue=null;ui.layer=null;
      ctx.uiWorkspace.openSession(sid);
    }
    try{
      const status=await run(submit,opened);
      if(status==='ignored'&&!disposed)toast('账号状态已更新，请先核对原会话，勿重复发送');
    }catch(e){
      if(disposed)return;
      toast(/[\u4e00-\u9fff]/.test(e.message)?e.message:'无法打开工作区，请检查本机 DSH 连接');
      console.warn('PGTEST session open',e.name,String(e.message).slice(0,105))
    }finally{opening=false;updateBusy();if(main)main.disabled=false;void refresh()}
  }
  function chat(id,prompt='',resume,pin){
    if(prompt){go('agent',{id:id||'',draft:prompt,resume,pin});return}
    return start(id||'','');
  }
  function openDsh(sid){
    if(disposed)return;
    if(sid&&ctx.sessions.list.getSnapshot().byId[sid]){ctx.uiWorkspace.openSession(sid);return}
    if(sid){toast('原会话已不可用');return}
    ctx.layout.selectPanel(null);
  }
  const api={state,ui,account,nativePortals,save,render,go,issue,chat,openDsh,toast,get,live,icon,esc,start,refresh,connectors:()=>local('connectors'),
    renderLive:(target,item)=>showRun(target,api,item), getTrace:id=>local('trace?session='+encodeURIComponent(id))};
  // The URL may choose only an existing panel. The trusted host supplies the return origin.
  if(/^#botgo\/(agent|overview|todos|portals|studio|cases|ops|hilog|sessions)$/.test(window.location?.hash||'')){
    fetch('/api/botgo/host',{headers:{'X-Pg-Local':'1'},cache:'no-store',signal:lifetime.signal})
      .then(res=>res.ok?res.json():null).then(data=>{
        const origin=data?.workbenchOrigin;
        if(!disposed&&/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(origin)&&Number(new URL(origin).port)>=1024){
          botgoOrigin=origin;
          if(mounted&&ready)render();
        }
      }).catch(()=>{});
  }
  const mount=(el,key)=>{
    nativePortals.unmount();
    mounted=el;active=key;ui.issue=null;ui.layer=null;
    el.dataset.pgApp=key;document.title=pages[key]+' · BotGo';
    render();void refresh();
    const onKey=e=>{
      if(document.querySelector('[aria-modal="true"]')||e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return;
      if(e.key==='Escape'&&(ui.issue||ui.layer)){
        e.preventDefault();e.stopPropagation();
        const id=ui.issue;ui.issue=null;ui.layer=null;render();
        if(id)query('.pg-ticket[data-issue="'+id+'"]')?.focus({preventScroll:true});
      }
      if(e.key==='/'&&!ui.issue&&!ui.layer&&active==='overview'&&!e.target.closest?.('input,select,textarea,[contenteditable=true]')){
        e.preventDefault();query('#pg-q')?.focus();
      }
    };
    document.addEventListener('keydown',onKey,false);
    return ()=>{document.removeEventListener('keydown',onKey);if(mounted===el){nativePortals.unmount();mounted=null;active='';clearTimeout(toastTimer)}};
  };
  const unsub=ctx.sessions.list.subscribe(()=>{updateBusy();if(mounted&&ready)renderRefresh(mounted,api)});
  const poll=setInterval(()=>{if(mounted&&!document.hidden)void refresh()},2900);
  void load();
  return {mount,stop(){disposed=true;mounted=null;lifetime.abort();nativePortals.stop();unsub();clearInterval(poll);clearTimeout(toastTimer);delete window.__pgBusy}};
}

window.__ModuleLoader__.load({
  id:'@paymentgo/desk',
  factory(require){
    const React=require('react'),h=React.createElement;
    return {inject:['slots','layout','sessions','workspaces','uiWorkspace'],apply(ctx){
      document.documentElement.dataset.pgdesk='mounted';
      const styles=document.createElement('style');styles.textContent=css;
      document.head.append(styles);
      const desk=createWindowDesk(window,account=>makeDesk(ctx,account));
      ctx.effect(()=>()=>{desk.stop();styles.remove();delete document.documentElement.dataset.pgdesk});
      let order=-90;
      for(const [key,label] of Object.entries(pages)){
        const id='pg-'+key;
        function Page(){
          const ref=React.useRef(null);
          React.useLayoutEffect(()=>desk.mount(ref.current,key),[]);
          return h('div',{ref,className:'pg-scope',lang:'zh-CN'});
        }
        function Icon({size,active}){
          return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:active?2:1.75,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:drawPath(key)}));
        }
        ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:id},Page));
        ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id,label,order:order++},Icon));
      }
      const selectLinkedPanel=()=>{
        const panel=/^#botgo\/(agent|overview|todos|portals|studio|cases|ops|hilog|sessions)$/.exec(window.location?.hash||'')?.[1];
        if(!panel)return false;
        if(panel==='sessions')ctx.layout.selectPanel(null);
        else if(ctx.slots.entriesOfSlot('sidebar.panellist').some(r=>r.options.id==='pg-'+panel))ctx.layout.selectPanel('pg-'+panel);
        return true;
      };
      window.addEventListener?.('hashchange',selectLinkedPanel);
      ctx.effect(()=>()=>window.removeEventListener?.('hashchange',selectLinkedPanel));
      let touched=false;
      const intent=()=>{touched=true};
      const ready=setTimeout(()=>{
        if(!touched&&!selectLinkedPanel()&&ctx.slots.entriesOfSlot('sidebar.panellist').some(r=>r.options.id==='pg-overview'))ctx.layout.selectPanel('pg-overview');
        document.removeEventListener('pointerdown',intent,true);
      },260);
      document.addEventListener('pointerdown',intent,true);
      ctx.effect(()=>()=>{clearTimeout(ready);document.removeEventListener('pointerdown',intent,true)});
    }};
  }
});
