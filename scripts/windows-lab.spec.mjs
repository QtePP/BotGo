import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'

const runner=fileURLToPath(new URL('./windows-lab.mjs',import.meta.url))
function request(status,...args){
  const proc=spawnSync(process.execPath,[runner,...args],{encoding:'utf8',windowsHide:true,timeout:125000})
  assert.equal(proc.status,status)
  return JSON.parse(status===0?proc.stdout:proc.stderr)
}

test('the handoff plan lists exactly the supported inputs and gives each run a new challenge',()=>{
  const a=request(0,'plan','offline','PG-CHECK')
  const b=request(0,'plan','offline','PG-CHECK')
  assert.equal(a.files.length,36)
  for(const name of ['runtime/portal-bridge.mjs','runtime/rehearsal/native.mjs','runtime/rehearsal/pipeline.mjs']) {
    assert.ok(a.files.includes(name),name)
  }
  assert.deepEqual(a.files,Array.from(new Set(a.files)).sort())
  assert.equal(a.source,b.source)
  assert.notEqual(a.challenge,b.challenge)
  const shell=request(0,'plan','shell','PG-CHECK')
  assert.equal(shell.files.length,11)
  assert.ok(shell.files.includes('shell/WinPortalPane.cs'))
  assert.ok(shell.files.includes('shell/WinPortalOwner.cs'))
  assert.equal(shell.canRun,false)
  assert.equal(request(2,'run','shell','PG-CHECK',shell.challenge,shell.source).error,'USE_APPROVED_WINDOWS_BUILD')
  assert.equal(request(2,'plan','offline','../tmp').error,'USAGE')
})

test('input mismatch prevents launch and a new isolated snapshot runs the four reply tests',()=>{
  const p=request(0,'plan','replies','PG-CHECK')
  assert.equal(p.files.length,12)
  assert.equal(request(2,'run',p.suite,p.job,p.challenge,'0'.repeat(64)).error,'INPUT_MISMATCH')
  const r=request(0,'run',p.suite,p.job,p.challenge,p.source)
  assert.equal(r.challenge,p.challenge)
  assert.equal(r.runner,p.runner)
  assert.equal(r.pass,23)
  assert.equal(r.fail,0)
  assert.equal(r.skipped,0)
})

test('the offline snapshot resolves all imports without adding separate spec files to its totals',()=>{
  const p=request(0,'plan','offline','PG-OFFLINE')
  assert.equal(p.files.filter(n=>n.endsWith('.test.mjs')).length,13)
  assert.ok(!p.files.some(n=>n.endsWith('.spec.mjs')))
  const r=request(0,'run',p.suite,p.job,p.challenge,p.source)
  const skipped=process.platform==='win32'?1:0
  assert.equal(r.tests,75)
  assert.equal(r.pass,75-skipped)
  assert.equal(r.skipped,skipped)
  assert.equal(r.ok,true)
})

test('the reply validator rejects an earlier job, source drift and wrong Windows test totals',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pg-verify-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const plan=request(0,'plan','offline','PG-TEST')
  const {job,suite,source,runner,challenge}=plan
  const valid={job,suite,source,runner,challenge,platform:'win32',arch:'x64',node:'v24.24.0',
    ok:true,tests:75,pass:74,fail:0,cancelled:0,todo:0,skipped:1,skipReason:'win32-sidecar',exit:0}
  const inFile=join(dir,'plan.json'),outFile=join(dir,'reply.json')
  writeFileSync(inFile,JSON.stringify(plan))
  function check(record,status){
    writeFileSync(outFile,JSON.stringify(record))
    return request(status,'verify',inFile,outFile)
  }
  assert.equal(check(valid,0).ok,true)
  for(const patch of [{challenge:'wrong'},{source:'wrong'},{runner:'wrong'},{suite:'replies'},{job:'other'},{node:'v22.24.0'},
    {arch:'arm64'},{platform:'darwin'},{pass:75,skipped:0},{skipped:2},{exit:1},{cancelled:1},{skipReason:'other'},{fail:1}]){
    assert.equal(check({...valid,...patch},2).ok,false)
  }
})

test('the portal check runs with just the clone and Node, with no uncounted skips',()=>{
  const result=request(0,'local','portal')
  const plan=request(0,'plan','portal','PG-CLONE')
  assert.equal(result.source,plan.source)
  assert.equal(result.node,process.version)
  assert.equal(result.tests,36)
  assert.equal(result.pass,36)
  assert.equal(result.skipped,0)
  assert.equal(result.fail,0)
  assert.equal(request(2,'local','portal','extra').error,'USAGE')
})
