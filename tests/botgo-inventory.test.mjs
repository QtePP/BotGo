import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  base, clientSlots, checkSlots, checkPayload, declaredRuntime,
  profileContract, flattenEntries, publicProof,
} from '../scripts/botgo-inventory.mjs'

const root=fileURLToPath(new URL('..',import.meta.url))
const get=path=>readFileSync(join(root,path),'utf8')
const catalog=JSON.parse(get('docs/botgo-plugins.json'))

test('review keeps overlay order, private store, approval tools, client slots and opt-outs',()=>{
  const policy=profileContract()
  assert.deepEqual(policy,catalog.policy)
  assert.deepEqual(policy.manifests.map(m=>m.name),['@paymentgo/desk','@paymentgo/connectors','@paymentgo/hilog'])
  const remove=fragment=>p=>get(p).replace(fragment,'')
  for(const s of ['- id: cua-runtime','paymentgo_increment, ','- id: session-persistence-jsonl',
    '@paymentgo/hilog',"'browse.overlay.yml'","'--no-open'","Symbol.for('paymentgo.portal.read')"])
    assert.throws(()=>profileContract(remove(s)),undefined,s)
  assert.deepEqual(declaredRuntime(),catalog.artifacts.runtime.map(f=>f.path))
  assert.equal(declaredRuntime().length,24)
})

test('packaged client code registers every original main and sidebar pair and releases its hooks',()=>{
  const ui=['desk','hilog'].map(name=>clientSlots(get('runtime/plugins/'+name+'/client.js')))
  assert.deepEqual(ui,catalog.hostProbe.ui)
  checkSlots(ui)
  assert.throws(()=>checkSlots(ui.slice(0,1)),/pg-|hilog/)
  assert.throws(()=>checkSlots([...ui,ui[1]]),/duplicate/)
  const missing=structuredClone(ui)
  missing[0].slots=missing[0].slots.filter(s=>s.id!=='pg-agent'||s.slot==='main')
  assert.throws(()=>checkSlots(missing),/agent sidebar/)
})

test('bundles, dependencies and profiles remain separate units of measurement',()=>{
  const {publicSource,entries,counts}=catalog.composition
  assert.equal(catalog.summary.base,base)
  assert.equal(publicSource.length,384)
  assert.equal(new Set(publicSource.map(p=>p.name)).size,384)
  assert.equal(new Set(catalog.externalWindows.map(p=>p.name+'@'+p.version)).size,332)
  for(const [cpu,expected] of [['arm64',327],['x64',328]]) {
    assert.equal(catalog.externalWindows.filter(p=>p.arch.includes(cpu)).length,expected)
  }
  const entry=id=>entries.find(r=>r.id===id)
  assert.equal(entry('paymentgo').entry,'@paymentgo/desk')
  assert.equal(entry('niika-hilog').states.minimalReview,undefined)
  assert.equal(entry('niika-hilog').states.botgoWeb,'on')
  assert.equal(entry('session-persistence-jsonl').states.botgoWeb,'off')
  assert.equal(entry('session-persistence-sqlite').states.botgoWeb,'on')
  assert.equal(entry('cua-runtime/cua-macos').states.review,'off')
  assert.equal(entry('cua-runtime').states.stagedWindows,undefined)
  assert.equal(entry('cua-runtime').states.botgoWeb,undefined)
  assert.equal(entry('botgo-dsh-wire').states.review,undefined)
  assert.equal(entry('botgo-dsh-wire').states.botgoWeb,'on')
  for(const [profile,n] of Object.entries(counts)) {
    assert.equal(n.total,n.on+n.off+n.conditional,profile)
    assert.equal(n.total,entries.filter(row=>Object.hasOwn(row.states,profile)).length,profile)
  }
  assert.equal(counts.botgoWeb.total,counts.stagedWindows.total+1)
  assert.equal(catalog.cordisProbe.unload,'PASS')
  assert.deepEqual(Object.values(catalog.toolRegistration).map(s=>s.tools.length),[2,5,6,7])
})

test('nested group conditions are propagated without running the configured expressions',()=>{
  const row=(id,options={})=>({id,name:'@deepseek-ai/dsh-tools',...options})
  const nested=row('preset',{config:{plugins:[row('enabled'),row('locked',{disabled:true})]}})
  const group=row('parent',{group:true,disabled:{__jsExpr:'mustNotRun()'},config:[nested]})
  assert.deepEqual(flattenEntries([group]).map(e=>[e.id,e.enabled]),[
    ['parent','conditional'],['parent/preset','conditional'],
    ['parent/preset/enabled','conditional'],['parent/preset/locked','off'],
  ])
  group.disabled=true
  assert(flattenEntries([group]).every(e=>e.enabled==='off'))
})

test('live comparison ignores arbitrary metadata and rejects a stale or partial plugin match',()=>{
  const entries=catalog.composition.entries, sentinel='synthetic-untrusted-content'
  const fixture={hostServices:['webServer',sentinel],tools:['paymentgo_report',sentinel],runtimePlugins:[
    {id:'paymentgo',module:'@paymentgo/desk',version:'0.2.1',state:'active',note:sentinel},
    {id:'paymentgo-connectors',module:'unrelated',state:'active'},
    {id:'session-persistence-jsonl',state:'active'},
    {id:'niika-hilog',version:'0.0.0',state:'active'},
    {id:sentinel,state:sentinel},
  ]}
  const proof=publicProof(fixture,entries)
  assert(!JSON.stringify(proof).includes(sentinel))
  assert.deepEqual(proof.hostServices,['webServer'])
  assert.deepEqual(proof.tools,['paymentgo_report'])
  assert(!proof.missing.includes('paymentgo'))
  assert(proof.missing.includes('paymentgo-connectors'))
  assert(proof.unexpected.includes('session-persistence-jsonl'))
  assert(proof.unexpected.includes('niika-hilog'))
  assert(proof.missingTools.includes('botgo_browser_step'))
})

test('missing and modified packaged files are rejected independently from source registration',t=>{
  const dir=mkdtempSync(join(tmpdir(),'botgo-pack-check-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'runtime'))
  writeFileSync(join(dir,'runtime/launch.mjs'),'// mismatched')
  const r=checkPayload(dir,['runtime/launch.mjs','runtime/review.patch.yml'])
  assert.deepEqual(r.runtime.map(f=>f.status),['FAIL','MISSING'])
  assert(r.requiredFailures.includes('runtime/review.patch.yml'))
})

test('CLI mounts original host modules with ephemeral SQLite and without project dependencies',()=>{
  const response=JSON.parse(execFileSync(process.execPath,['scripts/botgo-inventory.mjs'],{cwd:root,encoding:'utf8'}))
  assert.equal(response.connectors,7)
  assert.equal(response.views,8)
  assert.equal(response.routes,6)
  assert.equal(response.officialProfileComposition,'recorded')
  assert.equal(response.packagedRuntimeMatches,null)
  assert.equal(response.liveProblems,null)
})
