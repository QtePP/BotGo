/** Synchronous checks run only in an explicitly requested, synthetic UI session. */
export function installTests({$,workbench,sampleText,load,sample,filter,getState}){
  window.niikaSelfTest=()=>{
    const checks=[];
    function check(name,value) {
      if(!value)throw new Error('未通过 '+name);
      checks.push(name);
    }
    if($('source-name').textContent!=='相册冷启动.log')return {ok:false,error:'仅支持初始演练视图'};
    try {
      const first=getState();
      check('initial parse',first.source.total===455&&first.source.unparsed===0&&first.matches.length===455);
      if($('inspector').hidden)$('show-detail').click();
      check('selected original line',first.selected?.line===7&&$('detail-body').textContent.includes('IMG_0482'));
      check('visible rows',!!$('rows').querySelector('.log-row.active'));
      check('distribution',$('plot').children.length===60);
      $('levels').querySelector('[data-level="E"]').click();
      check('filter error',getState().matches.length===6&&getState().matches.every(r=>r.level==='E'));
      $('query').value='img_0482';filter();
      check('filter intersection',getState().matches.length===1&&getState().matches[0].line===7);
      $('case').click();check('exact zero',getState().matches.length===0&&!$('no-match').hidden);
      $('reset').click();
      check('reset',$('query').value===''&&getState().matches.length===455);
      $('advanced').click();
      $('conditions').elements.exclude.value=' E ';
      $('conditions').requestSubmit();
      check('literal space',getState().matches.length===449);
      $('reset').click();
      $('rows').querySelector('[data-save="1"]').click();
      $('bookmarks').click();check('bookmark',getState().matches.length===1&&getState().selected.line===1);
      sample('night');
      check('new source',getState().saved.size===0&&getState().matches.length===11);
      $('advanced').click();
      const form=$('conditions');
      form.elements.start.value='23:59:59';form.elements.end.value='00:00:01';
      form.requestSubmit();
      check('midnight',getState().matches.length===4);
      check('preserve duplicate',getState().matches[2].raw===getState().matches[3].raw);
      $('reset').click();$('levels').querySelector('[data-level="?"]').click();
      check('unparsed retained',getState().matches[0]?.raw==='    at syncBatch()');
      const raw='<b data-decoy>plain text</b>';
      load(raw,'text','paste');
      check('literal input',!document.querySelector('[data-decoy]')&&$('rows').textContent.includes(raw));
      const known=workbench.query(sampleText('night'),{levels:['W','E'],tag:'Queue',start:'23:59:59',end:'00:00:01'});
      check('shared interface',known.matched===3);
      check('single-letter tag',workbench.query('11:22:33 10-11 I org.demo E crashed',{levels:['E']}).matched===1);
      return {ok:true,checks,provider:workbench.metadata,initialRecords:first.source.total};
    }catch(e){return {ok:false,error:String(e),checks}}
    finally{sample('album');$('notice').hidden=true}
  };
}
