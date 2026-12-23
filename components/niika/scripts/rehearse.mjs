#!/usr/bin/env node
/**
 * Demonstrate an offline handoff on a fresh synthetic mirror.
 * All input is produced from the checked-out sources. No external package is loaded.
 */
import { mkdtempSync,readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync } from 'node:fs';
import { execFileSync,spawnSync } from 'node:child_process';
import { resolve,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

if(process.argv.length!==3) throw Error('Usage: node scripts/rehearse.mjs <existing scratch parent>');
const base=fileURLToPath(new URL('../',import.meta.url));
const dir=mkdtempSync(join(resolve(process.argv[2]),'niika-demo-'));
const path=f=>join(dir,f);
const cli=join(base,'scripts/component.mjs');
const build=join(base,'scripts/build.mjs');
const run=(...args)=>execFileSync(process.execPath,args,{cwd:base,stdio:'pipe',encoding:'utf8'});
const component=(...args)=>JSON.parse(run(cli,...args));
const read=f=>readFileSync(f,'utf8');
const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
const mirror=path('mirror'), pack=path('incoming'),lock=join(mirror,'upstream.lock.json');
const v=JSON.parse(read(join(base,'dist/build.json')));
const evidence={kind:'synthetic-mirror-rehearsal',platform:process.platform,arch:process.arch,node:process.versions.node,steps:[]};
function record(name){
  const {active,previous}=component('audit',mirror).components.hilog;
  evidence.steps.push({name,active,previous,lockSha256:digest(lock)});
}
function compile(source,where,hash,folder){
  const out=path(folder);
  run(build,source,where,'--expect',hash,'--out',out);
  const info=JSON.parse(read(join(out,'build.json')));
  assert.equal(info.componentDigest,hash);
  assert.equal(info.htmlSha256,digest(join(out,'Niika.html')));
  return info.htmlSha256;
}

// Simulate a previously accepted build. This synthetic revision is never a release.
const input=join(base,'plugins/hilog'),prior=path('test-source'),old=path('baseline-test');
mkdirSync(prior);
for(const f of ['index.mjs','component.json'])writeFileSync(join(prior,f),read(join(input,f)).replace(v.components.hilog,'0.0.0'));
copyFileSync(join(input,'engine.mjs'),join(prior,'engine.mjs'));
const ref=component('pack',prior,old);
const accepted=compile('--candidate',old,ref.digest,'old-preview');
component('import',old,mirror,'--expect',ref.digest);
component('activate',mirror,ref.id,ref.version,'--accepted',ref.digest);
record('artificial baseline active');
const next=component('pack',input,pack);
assert.equal(next.digest,v.componentDigest);
component('verify',pack,'--expect',next.digest);
const got=component('import',pack,mirror,'--expect',next.digest);
assert.equal(got.active,ref.version);
record('received and inactive');
const saved=digest(lock);
const rejected=spawnSync(process.execPath,[cli,'activate',mirror,next.id,next.version,'--accepted','0'.repeat(64)],{encoding:'utf8'});
assert.notEqual(rejected.status,0);
assert.match(rejected.stderr,/Acceptance digest mismatch/);
assert.equal(digest(lock),saved);
record('incorrect acceptance blocked');
const preview=compile('--candidate',pack,next.digest,'preview');
assert.equal(preview,v.htmlSha256);
record('page matches reviewed bytes');
component('activate',mirror,next.id,next.version,'--accepted',next.digest);
const current=compile('--mirror',mirror,next.digest,'reviewed');
assert.equal(current,preview);
record('activated and rebuilt');
component('rollback',mirror,'hilog');
assert.equal(compile('--mirror',mirror,ref.digest,'previous'),accepted);
assert.ok(existsSync(join(mirror,'components','hilog',next.version)));
record('rollback restored baseline');
component('activate',mirror,next.id,next.version,'--accepted',next.digest);
assert.equal(compile('--mirror',mirror,next.digest,'final'),v.htmlSha256);
record('accepted version restored');
Object.assign(evidence,{component:next,pageSHA256:current,pass:true});
writeFileSync(path('rehearsal.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({folder:dir,component:next,pageSHA256:current,steps:evidence.steps.length}));
