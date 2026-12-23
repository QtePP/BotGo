import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleText } from '../examples/synthetic.mjs';
import { createWorkbench, LIMITS, checkQuery, checkInput } from '../packages/core/index.mjs';
import { SDK_VERSION } from '../packages/plugin-sdk/index.mjs';
import { makeScale, countBins, clock, DAY } from '../packages/ui/time-bins.mjs';
import { hilog } from '../plugins/hilog/index.mjs';

const work=createWorkbench();
const parseRows=text=>work.load(text).records;
const run=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/hilog.mjs',import.meta.url)),...args],{encoding:'utf8'});

test('profile selects one reviewed provider and releases it once',()=>{
  let closed=0;
  const mock={...hilog,id:'fixture',open(){
    return { ...hilog.open(), dispose(){closed++} };
  }};
  const w=createWorkbench({provider:'fixture',providers:[mock,hilog]});
  const doc=w.load(sampleText());
  assert.equal(doc.total,455);
  assert.equal(w.metadata.id,'fixture');
  assert.throws(()=>{doc.records[0].line=400});
  assert.equal(doc.filter({text:'img_0482',levels:['E']}).matched,1);
  w.dispose();w.dispose();assert.equal(closed,1);
  assert.throws(()=>doc.filter(),/已关闭/);
  assert.throws(()=>w.query(''),/已关闭/);
});

test('ambiguous, missing, wrong SDK and broken providers fail closed',()=>{
  assert.throws(()=>createWorkbench({provider:'missing'}));
  assert.throws(()=>createWorkbench({providers:[hilog,hilog]}));
  assert.throws(()=>createWorkbench({providers:[{...hilog,sdk:'9.0.0'}]}));
  assert.throws(()=>createWorkbench({providers:[{...hilog,service:'write'}]}));
  let disposed=0;
  assert.throws(()=>createWorkbench({providers:[{...hilog,open:()=>({dispose:()=>disposed++})}]}));
  assert.equal(disposed,1);
  const meta=JSON.parse(readFileSync(new URL('../plugins/hilog/component.json',import.meta.url)));
  assert.equal(meta.sdk,SDK_VERSION);assert.equal(meta.version,hilog.version);
});
test('provider identity and version share the offline package constraints',()=>{
  for (const id of ['con','nul','lpt1','x'.repeat(49)]) {
    assert.throws(()=>createWorkbench({provider:id,providers:[{...hilog,id}]}));
  }
  for(const version of ['01.2.3','1.00.0','1323456789.0.0'])assert.throws(()=>createWorkbench({providers:[{...hilog,version}]}));
});

test('queries reject typos, dangerous broadening and unsupported types',()=>{
  for(const item of [null,['E'],new Date(),{levls:['D']},{levels:['A']},{pid:42},{caseSensitive:'yes'},{text:null}]) assert.throws(()=>checkQuery(item));
  assert.equal(work.load('孤立行').filter({levels:['?']}).matched,1);
});
test('boundaries are explicit; no partial load',()=>{
  assert.doesNotThrow(()=>checkInput('a'.repeat(LIMITS.lineLength)));
  assert.throws(()=>checkInput('文'.repeat(LIMITS.lineLength+1)),/单行/);
  assert.throws(()=>checkInput('a\u0000x'),/二进制/);
  assert.doesNotThrow(()=>checkInput('x\r\n'.repeat(LIMITS.lines)));
  assert.throws(()=>checkInput('x\n'.repeat(LIMITS.lines+1)),/120,000/);
  assert.throws(()=>checkInput('界'.repeat(6000000)),/16 MiB/);
});
test('clock bins correspond to the actual query, including midnight and sparse data',()=>{
  const sample=work.load(sampleText('night')), scale=makeScale(sample.records);
  assert.ok(scale.bins.length<=72);
  assert.ok(scale.bins.at(-1).from>=DAY);
  assert.equal(scale.byLine.has(8),false);
  assert.equal(makeScale(parseRows('not parsed')),null);
  assert.equal(clock(DAY+1),'00:00:00.001');
  assert.equal(clock(-1),'23:59:59.999');
  assert.equal(clock(1,false),'00:00:00');
  for(const b of countBins(scale,sample.records)){
    const subset=sample.filter({start:clock(b.from),end:clock(b.to)});
    assert.equal(subset.matched,b.size);
    assert.equal(b.normal+b.warn+b.error,b.size);
  }
});
test('distribution never invents or drops a record with a clock time',()=>{
  let seed=23;
  const rnd=()=>{seed=(seed*48271)%2147483647;return seed;};
  for(let j=0;j<100;j++){
    const origin=rnd()%DAY;
    const dt=[1,7,123,10163,780200,DAY][rnd()%6];
    const data=Array.from({length:42},()=>clock(origin+rnd()%dt)+' 11 12 D A1ABC/T: hello');
    const doc=work.load(data.join('\n'));
    const scale=makeScale(doc.records);
    assert.ok(scale.bins.length<=72);
    assert.equal(scale.byLine.size,42);
    assert.equal(scale.bins.reduce((s,b)=>s+b.size,0),42);
    for(const b of scale.bins){
      assert.equal(doc.filter({start:clock(b.from),end:clock(b.to)}).matched,b.size);
    }
  }
});
test('command reports aggregate counts by default, handles UTF-8 paths, never edits input',t=>{
  const dir=mkdtempSync(join(tmpdir(),'niika-cli-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const f=join(dir,'样例 one.log');
  const source=sampleText('night');
  writeFileSync(f,source);
  const res=run('--file',f,'--tag','Queue','--levels','E');
  assert.equal(res.status,0,res.stderr);assert.equal(JSON.parse(res.stdout).matched,2);
  assert.ok(!res.stdout.includes('批次失败'));
  const q=run('--file',f,'--json','--limit','1');
  assert.equal(JSON.parse(q.stdout).records.length,1);assert.equal(JSON.parse(q.stdout).truncated,true);
  assert.equal(readFileSync(f,'utf8'),source);
  writeFileSync(f,Buffer.from([255,255]));
  assert.equal(run('--file',f).status,2);
  assert.equal(run('--sample','--start','25:42:25').status,2);
  assert.equal(run('--sample','--levels','E','--bad').status,2);
  assert.equal(run('--sample','--text','absent-marker').status,0);
});
