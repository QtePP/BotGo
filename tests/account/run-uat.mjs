/** Opt-in Windows-only acceptance. The server and its test identities never ship with the desktop. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdirSync, readFileSync, realpathSync, lstatSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

const env = process.env
const [flowPath, root, expectedDigest] = process.argv.slice(2)
const report = { ok:false, stage:'inputs', synthetic:true }
const sha=buffer=>createHash('sha256').update(buffer).digest('hex')
const fixture = fileURLToPath(new URL('server-fixture.mjs', import.meta.url))

async function verify() {
  assert.equal(process.platform, 'win32')
  assert.match(expectedDigest, /^[0-9a-fA-F]{64}$/)
  const desktop=join(env.LOCALAPPDATA, 'PaymentGo-UAT','PaymentGo.exe')
  const flow=realpathSync.native(resolve(flowPath))
  assert.equal(realpathSync.native(desktop),desktop)
  assert.equal(sha(readFileSync(desktop)),expectedDigest.toLowerCase())
  assert.equal(lstatSync(flow).isFile(),true)
  assert.equal(dirname(flow)===dirname(desktop),false)
  mkdirSync(root)
  const out=join(root,'qa')
  const db=join(root,'authority')
  mkdirSync(out)
  const clean = {HOME:root,USERPROFILE:root,TEMP:root,TMP:root,DSH_TELEMETRY_DISABLED:'1'}
  for(const key of ['SystemRoot','windir','SystemDrive','ComSpec']) if(env[key]) clean[key]=env[key]
  report.stage='fixture files'
  for(const name of ['auth.mjs','sqlite.sql','uat-reference.sql','consume.sql']){
    assert.ok(lstatSync(join(dirname(fixture),'..','..','server','desktop',name)).isFile())
  }
  report.stage='fixture'
  const server=spawn(process.execPath,[fixture,db],{cwd:root,env:clean,stdio:['pipe','pipe','pipe'],windowsHide:true})
  const stopped=once(server,'exit')
  server.stderr.resume()
  try{
    const line=await Promise.race([once(server.stdout,'data').then(x=>x[0]),
      stopped.then(()=>{throw Error('server exit')}),
      delay(16000,null,{ref:false}).then(()=>{throw Error('startup deadline')})])
    const {type,port}=JSON.parse(line.toString('utf8'))
    assert.equal(type,'ready')
    assert.ok(Number.isInteger(port)&&port>1024&&port<65536)
    report.stage='host'
    const processUnderTest=spawn(flow,[String(port),out,desktop],{
      cwd:out,windowsHide:false,stdio:['pipe','pipe','pipe'],
    })
    // Start the installed processes from outside the pipe owner. Never retransmit a launch.
    const lines = createInterface({input:processUnderTest.stdout})
    let activation, requests=0
    const startOne=async()=>{
      try {
        const child=spawn(desktop,[],{cwd:out,stdio:'ignore',windowsHide:false,timeout:16000})
        const [code,signal]=await once(child,'exit')
        return signal||code===null ? -1 : code
      } catch { return -2 }
    }
    processUnderTest.stdin.on('error',()=>{ /* A driver exit is checked below. */ })
    lines.on('line',line=>{
      if(line!=='PG_TEST_LAUNCH_TEN'||++requests!==1) return
      activation=Promise.all(Array.from({length:10},()=>startOne())).then(codes=>{
        if(processUnderTest.stdin.writable)processUnderTest.stdin.end(JSON.stringify(codes)+'\n')
        return codes
      })
    })
    let diagnostic=''
    processUnderTest.stderr.on('data',b=>{diagnostic=(diagnostic+b).slice(-500)})
    const [code,signal]=await once(processUnderTest,'exit')
    if(code!==0){
      // Only diagnostic phase labels are retained. Do not print URLs, request arguments or responses.
      for(const entry of diagnostic.split(/\r?\n/)){
        if(/^(?:Flow stopped at|Stopped at) [A-Za-z0-9 _()\-]{1,120}$/.test(entry))console.error(entry)
      }
    }
    const exitCodes=await activation
    if(exitCodes?.some(code=>code!==0))console.error('Activation codes',JSON.stringify(exitCodes))
    assert.equal(signal,null)
    assert.equal(code,0)
    report.stage='events'
    const result=JSON.parse(readFileSync(join(out,'flow.json'),'utf8'))
    assert.equal(result.ok,true)
    assert.equal(requests,1)
    assert.deepEqual(exitCodes,Array(10).fill(0))
    assert.deepEqual(result.activationExitCodes,exitCodes)
    assert.ok(result.originalWindow&&result.originalBackend)
    assert.deepEqual(result.pages,['overview','agent','todos','portals','studio','cases','ops'])
    for(const label of ['no backend before identity','seven panels share the same account',
      'same window after system protocol 1','same window after system protocol 2',
      'refresh revalidated same subject','ten concurrent starts kept one window and backend',
      'tray hide kept account and backend','tray activation preserved the draft and session',
      'no inherited draft in other profile','no second exchange on replay','both logouts reached the service','window closed',
      'original account recovered exactly one session','exit revoked the final session']){
      assert.ok(result.checks.includes(label))
    }
    const counts=JSON.parse(readFileSync(join(db,'counts.json'),'utf8'))
    assert.deepEqual(counts,{starts:3,approved:3,exchanged:3,me:4,loggedOut:3,oldToken401:3,distinctUsers:2,denied:0})
    Object.assign(report,{stage:'stop',accounts:counts.distinctUsers,pages:result.pages.length,counts,checks:result.checks.length,
      shellSha256:expectedDigest.toLowerCase(),testAssemblySha256:sha(readFileSync(flow))})
  } finally {
    if(server.stdin.writable)server.stdin.end('stop\n')
    const safeExit=setTimeout(()=>server.kill(),12000)
    try{assert.deepEqual(await stopped,[0,null])}finally{clearTimeout(safeExit)}
  }
  report.stage='done'
  report.ok=true
  writeFileSync(join(root,'account-report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log(JSON.stringify(report))
}
verify().catch(error=>{
  console.error('Integration stopped at',report.stage,error.code||error.name)
  process.exitCode=1
})
