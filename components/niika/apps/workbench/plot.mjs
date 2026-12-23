/** The graph uses source time for buckets, but never reorders records in the table. */
export function setupPlot({ $,elem,button,clock,countBins,onRange }){
  const plot=$('plot'),axis=$('axis'),tip=$('plot-tip');
  let bins=[],scale=null,drag=null,expanded=true;
  function resize(){
    axis.replaceChildren();
    if(!scale||!expanded)return;
    const labels=Math.min(bins.length,Math.max(2,Math.floor(plot.clientWidth/(scale.step<1000?126:112))));
    for(let i=0;i<labels;i++){
      const j=labels<2?0:Math.round(i*(bins.length-1)/(labels-1));
      axis.append(elem('span','',clock(bins[j].from,scale.step<1000)));
    }
  }
  function point(row){
    plot.querySelector('.hot')?.classList.remove('hot');
    if(row&&scale)plot.children[scale.byLine.get(row.line)]?.classList.add('hot');
  }
  function range(a,b){
    const lo=Math.min(a,b), hi=Math.max(a,b);
    if(bins[lo]&&bins[hi])onRange(clock(bins[lo].from),clock(bins[hi].to));
  }
  function hint(i){
    const b=bins[i];if(!b)return;
    tip.hidden=false;
    tip.textContent=clock(b.from,scale.step<1000)+'　'+(b.normal+b.warn+b.error)+' / '+b.size+' 条　警告 '+b.warn+'　错误或致命 '+b.error;
    const p=plot.children[i];
    tip.style.left=Math.min(Math.max(0,plot.clientWidth-tip.offsetWidth),
      Math.max(0,p.offsetLeft+p.offsetWidth/2-tip.offsetWidth/2))+'px';
  }
  function render(input,rows,selected){
    scale=input;drag=null;tip.hidden=true;plot.replaceChildren();axis.replaceChildren();
    $('timechart').hidden=!expanded||!scale;
    $('time-empty').hidden=!expanded||!!scale;
    $('resolution').textContent=scale
      ? (scale.step>=1000?scale.step/1000+' 秒':scale.step+' 毫秒')+' / 格 · 点击或拖选时段'
      : '';
    if(!scale)return;
    bins=countBins(scale,rows);
    for(const [i,b] of bins.entries()){
      const n=b.normal+b.warn+b.error;
      const a=button(clock(b.from,true)+' 至 '+clock(b.to,true)+'，'+n+' 条匹配，共 '+b.size+' 条','');
      a.removeAttribute('title');a.tabIndex=i? -1:0;a.dataset.idx=i;
      const total=elem('span','total'),filled=elem('span','fill');
      total.style.height=b.size/scale.peak*100+'%';filled.style.height=n/scale.peak*100+'%';
      for(const k of ['normal','warn','error']){
        const segment=elem('i',k==='normal'?'normal':k==='warn'?'warning':'problem');
        segment.style.height=(n?b[k]/n*100:0)+'%';
        filled.append(segment);
      }
      a.append(total,filled);
      a.onfocus=()=>hint(i);a.onblur=()=>tip.hidden=true;
      a.onclick=e=>{if(!e.detail)range(i,i)};
      plot.append(a);
    }
    resize();point(selected);
  }
  const pos=e=>Math.max(0,Math.min(bins.length-1,Math.floor((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*bins.length)));
  function motion(e){
    const i=pos(e);hint(i);
    if(drag===null)return;
    Array.from(plot.children).forEach((n,j)=>n.classList.toggle('in-range',j>=Math.min(drag,i)&&j<=Math.max(drag,i)));
  }
  plot.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    drag=pos(e);plot.setPointerCapture(e.pointerId);motion(e);
  };
  plot.onpointermove=motion;
  plot.onpointerup=e=>{
    if(!e.isPrimary||drag===null)return;
    const origin=drag;drag=null;tip.hidden=true;
    if(plot.hasPointerCapture(e.pointerId))plot.releasePointerCapture(e.pointerId);
    range(origin,pos(e));
  };
  plot.onpointercancel=()=>{
    drag=null;tip.hidden=true;Array.from(plot.children).forEach(n=>n.classList.remove('in-range'));
  };
  plot.onpointerleave=()=>{if(drag===null)tip.hidden=true};
  plot.onkeydown=e=>{
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();
      const item=plot.children[Number(e.target.dataset.idx)+(e.key==='ArrowRight'?1:-1)];
      if(item){e.target.tabIndex=-1;item.tabIndex=0;item.focus()}
    }
  };
  $('collapse').onclick=()=>{
    expanded=!expanded;
    $('collapse').setAttribute('aria-expanded',String(expanded));
    $('collapse').title=expanded?'收起分布图':'展开分布图';
    $('collapse').setAttribute('aria-label',$('collapse').title);
    $('collapse').style.transform=expanded?'':'rotate(180deg)';
    $('timechart').hidden=!expanded||!scale;
    $('time-empty').hidden=!expanded||!!scale;
    resize();
  };
  return {render,resize,point};
}
