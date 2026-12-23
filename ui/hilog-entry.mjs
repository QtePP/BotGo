/** Independently registered, sandboxed, read-only Niika page. */
window.__ModuleLoader__.load({
  id:'@paymentgo/hilog',
  factory(require){
    const React=require('react'),h=React.createElement;
    function Icon({size,active}){
      return h('svg',{width:size,height:size,viewBox:'0 0 24 24',stroke:'currentColor',fill:'none',strokeWidth:active?2.3:1.75,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
        h('path',{d:'M3 5h18v15H3z M7 10l3 2-3 2 M13 15h4'}));
    }
    function Logs(){
      return h('div',{'data-pg-hilog':'',style:{width:'100%',height:'100%',display:'flex',flexDirection:'column',minWidth:0,minHeight:0}},
        h('iframe',{name:window.__pgHiLogTest===true?'pg-hilog-check':'pg-hilog',title:'Niika 只读 HiLog 工作台',sandbox:'allow-scripts allow-modals allow-forms',referrerPolicy:'no-referrer',srcDoc:NI_PAGE,style:{display:'block',width:'100%',border:0,minHeight:0,flex:1}}));
    }
    return {inject:['slots'],apply(ctx){
      ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:'pg-hilog'},Logs));
      ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({name:'sidebar.panellist',id:'pg-hilog',order:-11,label:'HiLog 工作台'},Icon));
    }};
  }
});
