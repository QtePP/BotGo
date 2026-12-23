import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync,spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs';

const root=dirname(fileURLToPath(new URL('../package.json',import.meta.url)));
const cli=join(root,'scripts/component.mjs'), builder=join(root,'scripts/build.mjs');
function run(...args) {
  return execFileSync(process.execPath,args,{encoding:'utf8',cwd:root,stdio:'pipe'});
}
const component=(...args)=>JSON.parse(run(cli,...args));
const read=(...args)=>readFileSync(join(...args),'utf8');

test('a reviewed artifact builds byte-identically after activation and rollback',t=>{
  const scratch=mkdtempSync(join(tmpdir(),'niika-uat-'));
  t.after(()=>rmSync(scratch,{recursive:true,force:true}));
  const pkg=join(scratch,'hilog'),mirror=join(scratch,'reviewed');
  const input=join(root,'plugins/hilog');
  const v1=component('pack',input,pkg);
  const out=name=>join(scratch,name);
  const refuse=(source,version,path)=>{
    const r=spawnSync(process.execPath,[builder,'--mirror',source,'--expect',version,'--out',path],{cwd:root,encoding:'utf8'});
    assert.ok(r.status>0,r.stdout);assert.equal(existsSync(path),false);
  };
  const build=(flag,path,v,name)=>{
    run(builder,flag,path,'--expect',v.digest,'--out',out(name));
    const info=JSON.parse(read(out(name),'build.json'));
    assert.equal(info.componentDigest,v.digest);
    assert.equal(info.components.hilog,v.version);
    assert.ok(read(out(name),'Niika.html').includes('<meta name="hilog-version" content="'+v.version+'">'));
    return info.htmlSha256;
  };
  assert.equal(component('import',pkg,mirror,'--expect',v1.digest).active,null);
  refuse(mirror,v1.digest,out('unapproved'));
  const checked=build('--candidate',pkg,v1,'preview');
  component('activate',mirror,'hilog',v1.version,'--accepted',v1.digest);
  assert.equal(build('--mirror',mirror,v1,'first'),checked);
  refuse(mirror,'b'.repeat(64),out('wrong'));
  const next=out('next-source'),v2path=out('next-package');
  mkdirSync(next);
  for(const name of ['index.mjs','component.json'])writeFileSync(join(next,name),read(input,name).replace('0.1.0','0.1.1'));
  copyFileSync(join(input,'engine.mjs'),join(next,'engine.mjs'));
  const v2=component('pack',next,v2path);
  component('import',v2path,mirror,'--expect',v2.digest);
  assert.equal(build('--mirror',mirror,v1,'still-old'),checked);
  const candidate=build('--candidate',v2path,v2,'preview2');
  assert.notEqual(candidate,checked);
  component('activate',mirror,'hilog',v2.version,'--accepted',v2.digest);
  assert.equal(build('--mirror',mirror,v2,'updated'),candidate);
  refuse(mirror,v1.digest,out('stale'));
  component('rollback',mirror,'hilog');
  assert.equal(build('--mirror',mirror,v1,'recovered'),checked);
  assert.equal(read(out('recovered'),'Niika.html'),read(out('first'),'Niika.html'));
  const lock=read(mirror,'upstream.lock.json');
  writeFileSync(join(mirror,'components','hilog',v1.version,'engine.mjs'),'changed');
  refuse(mirror,v1.digest,out('corrupt'));
  assert.equal(read(mirror,'upstream.lock.json'),lock);
});
