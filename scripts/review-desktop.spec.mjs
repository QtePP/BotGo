import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { checkReport } from './review-desktop.mjs'

const entry=fileURLToPath(new URL('./review-desktop.mjs',import.meta.url))
test('the direct build lists only reviewed inputs, refuses unsupported platforms and needs an independent digest',()=>{
  const run=(...args)=>spawnSync(process.execPath,[entry,...args],{encoding:'utf8',windowsHide:true})
  const checked=run('--check-inputs')
  assert.equal(checked.status,0)
  assert.equal(JSON.parse(checked.stdout).files,35)
  assert.match(JSON.parse(checked.stdout).source,/^[a-f0-9]{64}$/)
  assert.equal(run('x64','folder').status,1)
  assert.equal(run('x86','folder','1'.repeat(64)).status,1)
  if(process.platform!=='win32') assert.match(run('x64','folder','1'.repeat(64)).stderr,/requires an approved Windows desktop/)
})

function control(){
  const cleanup={nodeExited:true,nodeExitCode:0,stopSent:true,stopObserved:true,jobEmpty:true,forced:false,browserExited:true}
  const a={distinctSessions:true,quotedRuns:1,unquotedRuns:0,closedRuns:0}
  const n={source:'retained',instanceBefore:'0123456789ab',instanceAfter:'0123456789ab',instanceRead:'0123456789ab',
    markerBefore:'12345678abcd',markerAfter:'12345678abcd',scrollBefore:320,scrollAfter:320,navigationBefore:1,navigationAfter:1,
    createdBefore:2,createdAfter:2,destroyedBefore:0,destroyedAfter:0,closedOnce:1,created:4,destroyed:4,
    session:'abcdef012345',apiRequest:'bbbbbbbbbbbb',request:'aaaaaaaaaaaa',apiTurn:7,turn:3,
    noTab:'fixture-api',run:'DEMO-25202',status:'failed',proof:'EVID-25202'}
  return {process:'x64',nodeArchitecture:'x64',nodeVersion:'24.24.0',ok:true,guardRejected:true,guardClean:true,
    restartPassed:true,newNodePid:true,newBrowserPid:true,loaded:true,inPrivate:true,isolated:true,
    firstCleanup:cleanup,cleanup:{...cleanup,rootRemoved:true},firstCheck:{ok:true,other:n.session,
    runReceiptTag:'synthetic-only',ambiguous:a,native:n,checks:['native portal lifetime','native retained DSH receipt',
      'native close race','native isolation','native no-tab pipeline','pinned draft cannot read replacement','late send preserves portal','late result does not change view','ambiguous reply refused']},
    check:{ok:true,runReceiptTag:'synthetic-only',checks:['synthetic test']}}
}

test('a portal checklist cannot override a missing shutdown acknowledgement or a mixed receipt',()=>{
  assert.equal(checkReport(control(),'x64').runsWithQuote,1)
  for(const edit of [
    r=>{r.firstCleanup.stopObserved=false},r=>{r.cleanup.forced=true},r=>{r.cleanup.browserExited=false},
    r=>{r.cleanup.rootRemoved=false},r=>{r.check.runReceiptTag='other'},r=>{r.firstCheck.native.instanceRead='abc'},
    r=>{r.firstCheck.native.navigationAfter=2},r=>{r.firstCheck.native.session='other'},r=>{r.firstCheck.native.status='success'},
    r=>{r.firstCheck.native.createdAfter=3},r=>{r.firstCheck.native.closedOnce=2},r=>{r.firstCheck.checks.pop()},
    r=>{r.firstCheck.ambiguous.unquotedRuns=1},r=>{delete r.firstCheck.ambiguous.closedRuns},
  ]) {
    const report=control()
    edit(report)
    assert.throws(()=>checkReport(report,'x64'))
  }
})
