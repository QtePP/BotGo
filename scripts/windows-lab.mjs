/** One-shot file comparison and isolated Node regression for a named desktop job. No network client. */
import {spawnSync} from 'node:child_process'
import {createHash,randomBytes} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,realpathSync,rmSync,lstatSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here=fileURLToPath(import.meta.url)
const root=realpathSync.native(join(dirname(here),'..'))
const sha=value=>createHash('sha256').update(value).digest('hex')
const fields=(dir,words)=>words.split(' ').map(n=>dir+'/'+n)
const replies=[
  ...fields('modules','relay-rules.mjs relay.mjs transfer.mjs'),
  ...fields('runtime/plugins/desk','index.js package.json reply.mjs'),
  ...fields('tests','protocol-vector.test.mjs receipt.test.mjs relay.test.mjs transfer.test.mjs'),
  'runtime/rehearsal/handoff.mjs','ui/data.mjs',
]
const totalsBySuite = { replies:23, offline:75, portal:36 }
const suites={
  replies,
  portal:[
    ...fields('modules','relay-rules.mjs relay.mjs native-portal.mjs cases.mjs experience.mjs'),
    ...fields('runtime/plugins/desk','index.js package.json reply.mjs'),
    'runtime/portal-bridge.mjs', 'ui/icons.mjs', 'ui/data.mjs',
    ...fields('runtime/rehearsal','briefing.mjs engine.mjs handoff.mjs native.mjs pipeline.mjs portal.mjs report.mjs'),
    ...fields('tests','rehearsal.fixture.mjs ambiguity.spec.mjs experience.spec.mjs native-tool.spec.mjs native-trace.spec.mjs pipeline.spec.mjs portal-bridge.spec.mjs')
  ],
  offline:[...replies,
    ...fields('modules','designer.mjs devices.mjs team.mjs'),
    ...fields('runtime/plugins/connectors','index.js package.json'),
    'runtime/portal-bridge.mjs',
    ...fields('runtime/rehearsal','briefing.mjs counter.mjs engine.mjs native.mjs pipeline.mjs portal.mjs report.mjs'),
    ...fields('tests','connectors.test.mjs designer.test.mjs devices.test.mjs rehearsal.briefing.test.mjs rehearsal.fixture.mjs rehearsal.handoff.test.mjs rehearsal.portal.test.mjs rehearsal.report.test.mjs rehearsal.test.mjs team.test.mjs'),
    'ui/icons.mjs'],
  shell:['scripts/BuildDesktop.cs',...fields('shell','PaymentGo.Test.js PaymentGo.cs PaymentGo.ico PaymentGo.manifest WinHostJob.cs WinHostPage.cs WinHostPair.cs WinHostWindow.cs WinPortalOwner.cs WinPortalPane.cs')],
}
function fail(code){throw Object.assign(new Error(code),{labCode:code})}
function read(name){
  const p=join(root,name)
  if(!lstatSync(p).isFile()||realpathSync.native(p)!==p)fail('UNSAFE_INPUT')
  return readFileSync(p)
}
function totals(tap){
  const result={}
  for(const field of ['tests','pass','fail','skipped','cancelled','todo']){
    const rows=tap.split(/\r?\n/).filter(l=>l.startsWith('# '+field+' '))
    if(rows.length!==1||!/^\d+$/.test(rows[0].split(' ')[2]))fail('NO_TEST_TOTALS')
    result[field]=Number(rows[0].split(' ')[2])
  }
  return result
}
function run(snapshot,suite){
  const work=mkdtempSync(join(realpathSync.native(tmpdir()),'pg-cloud-'))
  try{
    for(const [name,bytes] of snapshot){
      const dest=join(work,name)
      mkdirSync(dirname(dest),{recursive:true})
      writeFileSync(dest,bytes,{flag:'wx'})
    }
    const env={HOME:work,USERPROFILE:work,TEMP:work,TMP:work,TMPDIR:work,APPDATA:work,LOCALAPPDATA:work,PATH:dirname(process.execPath)}
    for(const key of ['SystemRoot','windir','SystemDrive','ComSpec'])if(process.env[key])env[key]=process.env[key]
    const tests=[...snapshot.keys()].filter(n=>n.endsWith(suite==='portal'?'.spec.mjs':'.test.mjs'))
    const child=spawnSync(process.execPath,['--test','--test-reporter=tap',...tests],{
      env,cwd:work,encoding:'utf8',timeout:90000,maxBuffer:2**21,windowsHide:true,shell:false,
    })
    if(child.error||child.status===null)fail('TEST_PROCESS_ERROR')
    const counts=totals(child.stdout)
    const expected=totalsBySuite[suite]
    const skip=suite==='offline'&&process.platform==='win32'?1:0
    const actualSkip=child.stdout.split(/\r?\n/).filter(l=>/ # SKIP\b/.test(l))
    const allowed=actualSkip.length===skip&&(!skip||actualSkip[0].includes('a redirected sidecar is rejected before opening the reader'))
    const ok=child.status===0&&allowed&&counts.tests===expected&&counts.pass===expected-skip&&counts.skipped===skip&&
      !counts.fail&&!counts.cancelled&&!counts.todo
    return {ok,exit:child.status,...counts,skipReason:skip&&allowed?'win32-sidecar':null}
  }finally{
    rmSync(work,{recursive:true})
  }
}
function compare(planFile,replyFile){
  const checked=file=>{
    const info=lstatSync(file)
    if(!info.isFile()||info.size>16384)fail('BAD_RECORD')
    return JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  }
  const plan=checked(planFile),reply=checked(replyFile)
  if(!Object.hasOwn(totalsBySuite,plan.suite)||!/^[A-Za-z0-9-]{3,48}$/.test(plan.job||'')||
      !/^[a-f0-9]{24}$/.test(plan.challenge||''))fail('BAD_PLAN')
  const inputs=collect(plan.suite)
  if(inputs.runner!==plan.runner||inputs.source!==plan.source)fail('PLAN_OUTDATED')
  for(const key of ['runner','source','job','suite','challenge'])if(reply[key]!==plan[key])fail('OTHER_JOB_OR_BUILD')
  if(reply.platform!=='win32'||reply.arch!=='x64'||reply.node!=='v24.24.0')fail('UNEXPECTED_TARGET')
  const tests=totalsBySuite[plan.suite],skipped=plan.suite==='offline'?1:0
  const expected={ok:true,exit:0,tests,pass:tests-skipped,skipped,fail:0,cancelled:0,todo:0,skipReason:skipped?'win32-sidecar':null}
  for(const key of Object.keys(expected))if(reply[key]!==expected[key])fail('TEST_TOTALS_MISMATCH')
  console.log(JSON.stringify({ok:true,job:plan.job,suite:plan.suite,pass:reply.pass,skipped:reply.skipped}))
}
function collect(suite){
  const files=[...suites[suite]].sort()
  const snapshot=new Map(files.map(name=>[name,read(name)]))
  const source=sha([...snapshot].map(([name,bytes])=>sha(bytes)+'  '+name+'\n').join(''))
  return {files,snapshot,source,runner:sha(readFileSync(here))}
}
const [mode,suite,job,nonce,digest,extra]=process.argv.slice(2)
try{
  if(mode==='local'&&suite==='portal'&&job===undefined){
    const {snapshot,source}=collect(suite)
    const result=run(snapshot,suite)
    console.log(JSON.stringify({suite,source,platform:process.platform,arch:process.arch,node:process.version,...result}))
    process.exit(result.ok?0:1)
  }
  if(mode==='verify'&&suite&&job&&!nonce){compare(suite,job);process.exit(0)}
  if(!['plan','run'].includes(mode)||!Object.hasOwn(suites,suite)||!/^[A-Za-z0-9-]{3,48}$/.test(job||'')||extra!==undefined)fail('USAGE')
  if(mode==='plan'&&nonce!==undefined)fail('USAGE')
  const {files,snapshot,source,runner}=collect(suite)
  if(mode==='plan'){
    const challenge=randomBytes(12).toString('hex')
    console.log(JSON.stringify({job,suite,challenge,runner,source,files,canRun:suite!=='shell'},null,2))
  }else{
    if(!/^[a-f0-9]{24}$/.test(nonce||'')||!digest)fail('USAGE')
    if(digest!==source)fail('INPUT_MISMATCH')
    if(suite==='shell')fail('USE_APPROVED_WINDOWS_BUILD')
    const result=run(snapshot,suite)
    console.log(JSON.stringify({job,suite,challenge:nonce,runner,source,platform:process.platform,arch:process.arch,node:process.version,...result}))
    if(!result.ok)process.exitCode=1
  }
}catch(e){
  console.error(JSON.stringify({ok:false,error:e.labCode||'FILE_OR_CLEANUP_ERROR'}))
  process.exitCode=2
}
