#!/usr/bin/env node
/** Verify one portable folder and optionally its own independent WebView2 test evidence. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync,lstatSync,readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const [input,arch,evidence]=process.argv.slice(2);
const home=fileURLToPath(new URL('../', import.meta.url));
assert.ok(input && ['x64','arm64'].includes(arch),'Expected DIRECTORY x64|arm64 [SELF_TEST_DIRECTORY]');
const dir=resolve(input);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function read(folder,name){
  const target=join(folder,name);
  assert.ok(lstatSync(target).isFile(),name);
  return readFileSync(target);
}
const bytes=name=>read(dir,name);
const expected=['Niika.exe','WebView2Loader.dll','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','LICENSE.txt','NOTICE.txt','metadata.json'];
assert.deepEqual(readdirSync(dir).sort(),[...expected,'SHA256SUMS.txt'].sort());
const sums=bytes('SHA256SUMS.txt').toString('utf8').trim().split(/\r?\n/);
const names=new Set(expected);
for(const line of sums){
  const record=/^([a-f0-9]{64})  (.+)$/.exec(line);
  assert.ok(record && names.delete(record[2]),'Unexpected checksum entry');
  assert.equal(sha(bytes(record[2])),record[1]);
}
assert.equal(names.size,0);
const meta=JSON.parse(bytes('metadata.json'));
assert.equal(meta.arch,arch);
assert.equal(meta.platform,arch);
assert.equal(meta.signed,false);
assert.equal(meta.version,JSON.parse(read(home,'package.json')).version);
assert.equal(meta.webView2PackageSha256,'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b');
assert.equal(meta.compilerPackageSha256,'941a9cf3ea618d88d01a3dd6b1a45a06bcf07716a9f81ce4031caa3edd24a845');
const pinned={
  'Microsoft.Web.WebView2.Core.dll':'e0d7ce1a7cd11f5ba3ca15986eef8fee405b40b72aa69d0fa98030baa910b9e7',
  'Microsoft.Web.WebView2.WinForms.dll':'8427511721a4cb7ada8d0e4466a46ef34106a20f9dfdf51f3ff0b12d969ec494',
  'LICENSE.txt':'0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55',
  'NOTICE.txt':'106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90',
  'WebView2Loader.dll':arch==='x64'?'aab9cedc175f7c4173a864e4d8b5708ccde7a2bd5fd07ea7365e85944e6aaff3':'d5f5467191f52532241655de80558723eb6301c4bc6277cb3b4c5589eda9e8f6'
};
for(const [name,hash] of Object.entries(pinned))assert.equal(sha(bytes(name)),hash,name);
for(const name of ['Niika.exe','WebView2Loader.dll']){
  const pe=bytes(name),i=pe.readUInt32LE(60);
  assert.equal(pe.readUInt32LE(i),0x4550);
  assert.equal(pe.readUInt16LE(i+4),arch==='x64'?0x8664:0xaa64,name);
}
const page=read(home,'dist/Niika.html');
assert.equal(meta.htmlSha256,sha(page));
const exe=bytes('Niika.exe');
assert.ok(exe.includes(page),'Embedded page differs from the offline build');
const output={arch,exeSha256:sha(exe),pageSHA256:sha(page),nativeCheck:false};
if(evidence){
  const report=JSON.parse(read(evidence,'niika-check.json'));
  assert.equal(report.ok,true);
  assert.equal(report.process,arch);
  assert.equal(report.htmlSha256,meta.htmlSha256);
  assert.equal(report.inPrivate,true);
  assert.match(report.runtime,/^\d+\./);
  const required=[...read(home,'apps/workbench/self-check.mjs').toString('utf8').matchAll(/\bcheck\('([^']+)',/g)].map(m=>m[1]);
  assert.ok(required.length>=15);assert.deepEqual(report.checks,required);
  const screen=read(evidence,'niika-screen.png');
  assert.equal(screen.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.ok(screen.length>1000 && screen.readUInt32BE(16)>200 && screen.readUInt32BE(20)>200);
  assert.equal(report.exeSha256,output.exeSha256,'Evidence from a different executable');
  assert.equal(report.screenshotSha256,sha(screen),'Screenshot changed');
  Object.assign(output,{nativeCheck:true,checks:required.length,runtime:report.runtime});
}
console.log(JSON.stringify(output));
