#!/usr/bin/env node
/** Offline CLI. The application never opens a device or a backend. */
import { open, lstat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createWorkbench, LIMITS } from '../packages/core/index.mjs';
import { sampleText } from '../examples/synthetic.mjs';

async function loadFile(path) {
  if (!/\.(log|txt)$/i.test(path) || !(await lstat(path)).isFile()) throw new Error('仅支持普通 .log 或 .txt 文件');
  const handle = await open(path, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > LIMITS.bytes) throw new Error('仅支持最大 16 MiB 的普通文件');
    const buffer = Buffer.alloc(stat.size+1);
    let p=0;
    while (p < buffer.length) {
      const {bytesRead}=await handle.read(buffer,p,buffer.length-p,p);
      if (!bytesRead) break;
      p+=bytesRead;
    }
    if (p !== stat.size) throw new Error('文件在读取过程中发生变化');
    return new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,p));
  } finally { await handle.close(); }
}

async function run(){
  const strings=['file','text','exclude','pid','tid','start','end','domain','tag','levels','limit'];
  const flags=['help','sample','night','json','case-sensitive','summary'];
  const {values:v}=parseArgs({
    options:Object.fromEntries([...strings.map(k=>[k,{type:'string'}]),...flags.map(k=>[k,{type:'boolean'}])]),
    strict:true,allowPositionals:false
  });
  if(v.help){
    console.log('node scripts/hilog.mjs (--sample | --night | --file PATH) [--text WORD] [--exclude WORD] [--case-sensitive] [--levels D,I,W,E,F,?] [--tag NAME] [--pid N] [--tid N] [--domain ID] [--start HH:mm:ss] [--end HH:mm:ss] [--json [--limit 100]]');
    return;
  }
  if([v.sample,v.night,v.file].filter(Boolean).length!==1) throw new Error('请指定 --sample、--night 或 --file 中的一项');
  const limit=Number(v.limit??100);
  if(!Number.isInteger(limit)||limit<1||limit>5000) throw new RangeError('--limit 范围为 1 到 5000');
  if(v.json && v.summary)throw new Error('请选择 --json 或 --summary');
  const query={caseSensitive:!!v['case-sensitive']};
  for(const k of ['text','exclude','pid','tid','start','end','tag','domain']) if(v[k]) query[k]=v[k];
  if(v.levels)query.levels=v.levels.split(',').map(l=>l.trim());
  const workbench=createWorkbench();
  try {
    const doc=workbench.load(v.file?await loadFile(v.file):sampleText(v.night?'night':'album'));
    const result=doc.filter(query);
    const output={total:result.total,matched:result.matched,unparsedInSource:doc.unparsed,
      counts:Object.fromEntries(['D','I','W','E','F','?'].map(l=>[l,result.records.filter(r=>r.level===l).length]))};
    if(v.json)Object.assign(output,{truncated:result.matched>limit,records:result.records.slice(0,limit)});
    console.log(JSON.stringify(output,null,2));
  }finally{workbench.dispose()}
}
run().catch(e=>{
  const safe=e?.code && /^(?:E|ERR_)/.test(e.code) ? e.code+'。请检查输入与参数，使用 --help 查看用法。' : e.message;
  console.error('Niika · '+safe);
  process.exitCode=2;
});
