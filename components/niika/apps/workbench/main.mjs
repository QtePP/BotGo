import { createWorkbench, LIMITS } from '../../packages/core/index.mjs';
import { sampleText } from '../../examples/synthetic.mjs';
import { makeScale, countBins, clock } from '../../packages/ui/time-bins.mjs';
import { drawIcon } from '../../packages/ui/icons.mjs';
import { setupPlot } from './plot.mjs';
import { installTests } from './self-check.mjs';

const $=id=>document.getElementById(id);
const elem=(tag,cls='',value='')=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  node.textContent=value;
  return node;
};
function button(label,cls,graphic){
  const n=elem('button',cls); n.type='button';
  n.title=label; n.setAttribute('aria-label',label);
  if(graphic)n.append(drawIcon(graphic));
  return n;
}
const levels={D:'调试',I:'信息',W:'警告',E:'错误',F:'致命','?':'未识别'};
const fields={tag:'标签',pid:'PID',tid:'TID',domain:'域',exclude:'排除',start:'起始',end:'结束'};
const classFor=level=>'lev-'+(level==='?'?'U':level);
const flag=value=>elem('span','flag '+classFor(value),value);
const padCount=n=>n.toLocaleString('zh-CN');
const workbench=createWorkbench();
const mobile=window.matchMedia('(max-width:990px)');
const body=$('table-body'), rows=$('rows'),form=$('conditions');
const levelIds=['all',...Object.keys(levels)];
const srcNames={album:'相册冷启动.log',night:'跨日同步.log',paste:'粘贴文本',empty:'选择日志'};
const pressed=(node,value)=>node.setAttribute('aria-pressed',String(value));
let toastTimer,searchTimer,seq=0,selected=null,h=38;
let source,scale,indexOfLine,matches=[],saved=new Set(),condition={},filterLevels=[],onlySaved=false,exact=false;
let visibleDetail=!mobile.matches;

document.querySelectorAll('[data-icon]').forEach(n=>n.append(drawIcon(n.dataset.icon)));
const appVersion=document.querySelector('meta[name="niika-version"]').content;
const providerVersion=document.querySelector('meta[name="hilog-version"]').content;
if(workbench.metadata.version!==providerVersion){
  $('notice').textContent='组件版本与构建记录不一致，请恢复上一构建。';
  $('notice').classList.add('bad');$('notice').hidden=false;
  throw new Error('版本不一致');
}
$('ver').textContent='v'+appVersion;
$('info-version').textContent='Niika '+appVersion+'　HiLog '+providerVersion+'　SDK '+workbench.metadata.sdk;

function announce(text,bad=false){
  clearTimeout(toastTimer);
  $('notice').textContent=text; $('notice').classList.toggle('bad',bad);
  $('notice').hidden=false;
  toastTimer=setTimeout(()=>{$('notice').hidden=true},bad?6500:2500);
}
function setAdvanced(show){
  form.hidden=!show;
  $('advanced').setAttribute('aria-expanded',String(show));
  $('field-error').hidden=true;
  if(show)for(const field in fields) form.elements[field].value=condition[field]||'';
}
function setMenu(show){
  $('sources').hidden=!show;
  $('source').setAttribute('aria-expanded',String(show));
}
function changeDetails(show){
  visibleDetail=show;
  $('inspector').hidden=!show;
  $('show-detail').hidden=show;
  if(show)renderDetail();else $('detail-body').replaceChildren();
}
function highlight(node,text){
  // Never parse user input as HTML. Only the visible prefix is highlighted.
  const preview=text.length>720 ? text.slice(0,720)+'…' : text;
  const term=$('query').value;
  if(!term){node.textContent=preview; return}
  const at=exact?preview.indexOf(term):preview.toLowerCase().indexOf(term.toLowerCase());
  if(at===-1){node.textContent=preview;return}
  node.append(preview.slice(0,at),elem('mark','',preview.slice(at,at+term.length)),preview.slice(at+term.length));
}

function markButton(row){
  const active=saved.has(row.line);
  const btn=button((active?'取消标记':'标记')+'第 '+row.line+' 行','star'+(active?' on':''),'bookmark');
  btn.dataset.save=String(row.line);
  pressed(btn,active);return btn;
}
function toggleMark(line){
  if(saved.has(line)) saved.delete(line); else saved.add(line);
  if(onlySaved){filter();return}
  $('bookmark-count').textContent=String(saved.size);
  renderRows();renderDetail();
}
function renderRows(){
  const top=Math.max(0,Math.floor(body.scrollTop/h)-5);
  const end=Math.min(matches.length,top+Math.ceil(body.clientHeight/h)+12);
  const list=document.createDocumentFragment();
  for(let i=top;i<end;i++){
    const r=matches[i],n=elem('div','cols log-row '+classFor(r.level)+(r===selected?' active':''));
    n.dataset.index=String(i);
    n.setAttribute('role','row');
    n.setAttribute('aria-selected',String(r===selected));
    n.setAttribute('aria-rowindex',String(i+1));
    const tag=elem('span','tag'),message=elem('span','message');
    highlight(tag,r.tag||'—');highlight(message,r.message);
    const star=markButton(r);star.tabIndex=-1;
    n.append(star,elem('time','',r.time.slice(0,12)||'—'),flag(r.level),elem('span','cell pid-col',r.pid||'—'),tag,message);
    for (const cell of [...n.children].slice(1))cell.setAttribute('role','gridcell');
    list.append(n);
  }
  rows.style.transform='translateY('+top*h+'px)';
  rows.setAttribute('aria-rowcount',String(matches.length));
  rows.replaceChildren(list);
}
function scrollToSelection(){
  const i=matches.indexOf(selected);
  if(i<0)return;
  const top=i*h;
  if(top<body.scrollTop)body.scrollTop=top;
  else if(top+h>body.scrollTop+body.clientHeight)body.scrollTop=Math.max(0,top+h-body.clientHeight);
}
function select(i,open=true){
  if(i<0||i>=matches.length)return;
  selected=matches[i];
  if(open&&!visibleDetail)changeDetails(true);
  scrollToSelection();renderRows();renderDetail();chart.point(selected);
}
function move(delta){
  const i=matches.indexOf(selected);
  if(i>=0)select(i+delta,false);
}
function quickFilter(key,value){
  condition={...condition,[key]:value};
  setAdvanced(false);
  if(mobile.matches)changeDetails(false);
  filter();
}
function renderDetail(){
  const d=$('detail-body');
  const r=selected,i=matches.indexOf(r);
  $('back').disabled=i<=0;$('next').disabled=i<0||i+1>=matches.length;
  if(!visibleDetail)return;
  d.replaceChildren();d.scrollTop=0;
  if(!r){d.append(elem('div','empty','暂无选中行'));return}
  const hero=elem('div','hero');
  const chip=flag(r.level);chip.textContent=r.level+' · '+levels[r.level];
  hero.append(chip,elem('span','snip',r.time||'无时间戳'),elem('span','', '第 '+r.line+' 行'),elem('span','stretch'),markButton(r));
  const quick=elem('div','quick');
  for(const k of ['tag','pid','tid','domain']){
    if(!r[k])continue;
    const b=button('仅看'+fields[k]+' '+r[k],'');
    b.append(fields[k],elem('b','',r[k]));
    b.onclick=()=>quickFilter(k,r[k]);
    quick.append(b);
  }
  const headline=elem('h3','detail-title',r.tag||'未识别的日志行');
  const message=elem('div','detail-message',r.message||'（空消息）');
  const cap=elem('div','caption','原始日志');
  const copy=button('复制当前行原文','tiny','copy');
  const raw=elem('pre','raw',r.raw);
  copy.onclick=async()=>{
    try { await navigator.clipboard.writeText(r.raw);announce('已复制这条日志的原文'); }
    catch(error) {
      if(selected!==r)return;
      const range=document.createRange();range.selectNodeContents(raw);
      const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
      announce('已选中原文，请按 Ctrl+C 复制');
    }
  };
  cap.append(copy);
  const neighbors=elem('div','context-rows');
  const pos=indexOfLine.get(r.line);
  for(const x of source.records.slice(Math.max(0,pos-2),pos+3)){
    const item=elem('div','context-row'+(r===x?' active':''));
    const text=elem('span','smsg',x.message.slice(0,512));text.title=x.raw.slice(0,1000);
    item.append(elem('span','snip',x.line),flag(x.level),text);neighbors.append(item);
  }
  const ct=elem('div','context-title','相邻日志');ct.append(elem('span','','原文件顺序'));
  d.append(hero,headline,message,quick,cap,raw,ct,neighbors);
}
const chart=setupPlot({$,elem,button,clock,countBins,onRange:(start,end)=>{
  condition={...condition,start,end};setAdvanced(false);filter();
}});

function renderLevels(){
  const stats=new Map();
  for(const r of source.records)stats.set(r.level,(stats.get(r.level)||0)+1);
  const group=$('levels');group.replaceChildren();
  for(const l of levelIds){
    if(l==='?'&&!stats.get('?'))continue;
    const all=l==='all',label=all?'全部':levels[l],total=all?source.total:stats.get(l)||0;
    const b=button(label+' · '+total+' 条'+(all?'':'，可多选'),all?'':classFor(l));
    b.dataset.level=l;
    if(!all)b.append(elem('span','swatch'),elem('b','',l));
    b.append(elem('span','leveltext',label),elem('small','',padCount(total)));
    group.append(b);
  }
}
function updateChips(){
  $('levels').querySelectorAll('button').forEach(b=>{
    pressed(b,filterLevels.length?filterLevels.includes(b.dataset.level):b.dataset.level==='all');
  });
  pressed($('case'),exact);
  pressed($('bookmarks'),onlySaved);
  $('bookmark-count').textContent=String(saved.size);
  const count=Object.keys(condition).length;
  const f=$('filters');f.replaceChildren();
  for(const [k,value] of Object.entries(condition)){
    const x=button('移除'+fields[k]+'筛选','');
    x.append(elem('span','',fields[k]+' '+value),drawIcon('close'));
    x.onclick=()=>{delete condition[k];setAdvanced(false);filter()};
    f.append(x);
  }
  f.hidden=count===0;
  $('filter-count').hidden=!count;$('filter-count').textContent=count;
  $('clear-query').hidden=!$('query').value;
  $('reset').disabled=!count&&!onlySaved&&!filterLevels.length&&!exact&&!$('query').value;
}
function filter(scroll=true){
  clearTimeout(searchTimer);
  let list=source.filter({...condition,levels:filterLevels,text:$('query').value,caseSensitive:exact}).records;
  if(onlySaved)list=list.filter(r=>saved.has(r.line));
  matches=list;
  if(!matches.includes(selected))selected=matches[0]||null;
  updateChips();
  if(scroll)body.scrollTop=0;
  if(scroll&&matches.indexOf(selected)>Math.max(1,Math.floor(body.clientHeight/h)-1))selected=matches[0];
  $('matches').textContent=padCount(matches.length)+' / '+padCount(source.total)+' 条';
  $('spacer').style.height=h*matches.length+'px';
  $('no-match').hidden=matches.length>0;
  $('empty-title').textContent=!source.total?'还没有日志':onlySaved&&!saved.size?'还没有标记。点击行首的书签或按 B。':'没有符合条件的日志';
  $('recover').textContent=source.total?'重置筛选':'打开日志';
  renderRows();renderDetail();chart.render(scale,matches,selected);
}
function reset(){
  condition={};filterLevels=[];exact=false;onlySaved=false;$('query').value='';
  form.reset();
  setAdvanced(false);filter();
}

function load(text,name,kind,initial){
  const doc=workbench.load(text);
  if(kind!=='empty'&&!doc.total)throw new Error('没有可显示的日志，请检查文件内容');
  const newScale=makeScale(doc.records);
  source=doc;scale=newScale;saved=new Set();
  $('detail-body').replaceChildren();
  $('notice').hidden=true;
  indexOfLine=new Map(doc.records.map((r,j)=>[r.line,j]));
  selected=doc.records.find(r=>r.line===initial)||doc.records[0]||null;
  visibleDetail=!mobile.matches;$('inspector').hidden=!visibleDetail;$('show-detail').hidden=visibleDetail;
  $('source-name').textContent=name;$('source').title=name+' · 切换数据源';
  $('source-badge').textContent=kind==='file'?'本地':kind==='paste'?'剪贴文本':'样例';
  $('source-badge').hidden=kind==='empty';
  $('source-status').textContent=source.total?'共 '+padCount(doc.total)+' 行　已解析 '+padCount(doc.total-doc.unparsed)+' 行':'未打开日志';
  $('unparsed').hidden=!doc.unparsed;$('unparsed').textContent='未识别 '+padCount(doc.unparsed)+' 行';
  for(const [k,ident] of [['tag','known-tags'],['pid','known-pids'],['tid','known-tids'],['domain','known-domains']]){
    const options=new Set();
    for(const r of doc.records){if(r[k]&&r[k].length<=96)options.add(r[k]); if(options.size>=400)break}
    $(ident).replaceChildren(...[...options].sort().map(v=>{const o=elem('option');o.value=v;return o}));
  }
  setMenu(false);renderLevels();reset();
  if(initial&&doc.records.some(r=>r.line===initial))select(doc.records.findIndex(r=>r.line===initial),false);
  if(doc.total&&doc.total===doc.unparsed)announce('未识别 HiLog 字段，已保留全部原文，可按文本查找。');
}
function sample(name){seq++;load(sampleText(name),srcNames[name],name,name==='album'?7:6)}
function clearData(){seq++;load('',srcNames.empty,'empty')}
async function openInput(file){
  if(!file)return;
  const ticket=++seq;
  try{
    if(!/\.(txt|log)$/i.test(file.name))throw new Error('请选择 .txt 或 .log 纯文本');
    if(file.size>LIMITS.bytes)throw new Error('文件超过 16 MiB，请先拆分再打开');
    const data=await file.arrayBuffer();
    if(ticket!==seq)return;
    let input;
    try { input=new TextDecoder('utf-8',{fatal:true}).decode(data); }
    catch (error) { throw new Error('无法读取 UTF-8 文本，请先转换文件编码'); }
    load(input,file.name,'file');
  }catch(error){if(ticket===seq)announce(error.message||'无法打开文件，原视图已保留',true)}
}
function toggleMenu(){setMenu($('sources').hidden)}
$('source').onclick=toggleMenu;
$('sources').querySelectorAll('[data-sample]').forEach(b=>b.onclick=()=>sample(b.dataset.sample));
$('empty-file').onclick=clearData;
document.addEventListener('click',e=>{
  if(!e.target.closest('.source-wrap'))setMenu(false);
  if(visibleDetail&&mobile.matches&&!e.target.closest('#inspector,#show-detail,.log-row,dialog')&&e.target.isConnected)changeDetails(false);
});
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';openInput(f)};
$('paste').onclick=()=>{$('paste-error').hidden=true;$('paste-dialog').showModal();$('pasted').focus()};
$('paste-dialog').onclose=()=>{$('pasted').value=''};
$('load-paste').onclick=()=>{
  try{seq++;load($('pasted').value,srcNames.paste,'paste');$('paste-dialog').close()}
  catch(e){$('paste-error').hidden=false;$('paste-error').textContent=e.message}
};
$('about').onclick=$('help').onclick=()=>$('help-dialog').showModal();
document.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('query').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>filter(),source.total>15000?160:55)};
$('case').onclick=()=>{exact=!exact;filter()};
$('clear-query').onclick=()=>{$('query').value='';filter();$('query').focus()};
$('bookmarks').onclick=()=>{onlySaved=!onlySaved;filter()};
$('advanced').onclick=()=>setAdvanced(form.hidden);
$('reset').onclick=reset;
$('recover').onclick=()=>source.total?reset():$('file').click();
form.onsubmit=e=>{
  e.preventDefault();
  const next={};
  for(const k in fields){
    const value=form.elements[k].value;
    const term=(k==='exclude'||k==='tag')?value:value.trim();
    if(term)next[k]=term;
  }
  try{source.filter(next)}
  catch(error){$('field-error').textContent=error.message;$('field-error').hidden=false;return}
  condition=next;setAdvanced(false);filter();
};
$('clear-fields').onclick=()=>{condition={};setAdvanced(false);filter()};
$('levels').onclick=e=>{
  const l=e.target.closest('[data-level]')?.dataset.level;
  if(!l)return;
  if(l==='all')filterLevels=[];
  else if(filterLevels.includes(l))filterLevels=filterLevels.filter(x=>x!==l);
  else filterLevels.push(l);
  if(['D','I','W','E','F'].every(x=>filterLevels.includes(x)))filterLevels=[];
  filter();
};
$('back').onclick=()=>move(-1);$('next').onclick=()=>move(1);
$('close-detail').onclick=()=>{changeDetails(false);body.focus()};
$('show-detail').onclick=()=>changeDetails(true);
for(const host of [rows,$('detail-body')]){
  host.onclick=e=>{
    const star=e.target.closest('[data-save]');
    if(star){toggleMark(+star.dataset.save);return}
    const row=e.target.closest('.log-row');
    if(row){body.focus({preventScroll:true});select(+row.dataset.index)}
  };
}
rows.setAttribute('role','grid');
rows.setAttribute('aria-label','原始日志匹配结果');
body.addEventListener('scroll',renderRows,{passive:true});
mobile.addEventListener('change',()=>changeDetails(!mobile.matches));
function resize(){
  h=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--row'))||38;
  $('spacer').style.height=h*matches.length+'px';
  renderRows();
  chart.resize();
}
new ResizeObserver(resize).observe(body);
document.addEventListener('keydown',e=>{
  if(e.isComposing||document.querySelector('dialog[open]'))return;
  if((e.ctrlKey||e.metaKey)&&['o','f'].includes(e.key.toLowerCase())){
    e.preventDefault();
    if(e.key.toLowerCase()==='f'){$('query').focus();$('query').select()}else $('file').click();
    return;
  }
  if(e.key==='Escape'){
    if(!$('sources').hidden)setMenu(false);
    else if(!form.hidden)setAdvanced(false);
    else if(visibleDetail)changeDetails(false);
    return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,textarea,#plot'))return;
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(e.key==='ArrowUp'?-1:1)}
  if(e.key.toLowerCase()==='b'&&selected){e.preventDefault();toggleMark(selected.line)}
});
resize();sample('album');
installTests({ $, workbench, sampleText, load, sample, filter, getState:()=>({source,matches,selected,scale,saved}) });
