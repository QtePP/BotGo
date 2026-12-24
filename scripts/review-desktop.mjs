/** One-shot Windows build + self-test. No package manager, registry writes or remote downloads. */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)))
const nodeDigests = {
  arm64:'d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096',
  x64:'48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e',
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
function check(ok, name) { if (!ok) throw new Error(name) }
function regular(path) {
  const stat = lstatSync(path)
  check(stat.isFile() && !stat.isSymbolicLink() && realpathSync.native(path) === path, 'unexpected file link')
  return path
}
function copy(from,to) {
  mkdirSync(dirname(to), {recursive:true})
  copyFileSync(regular(from),to,constants.COPYFILE_EXCL)
}
function parse(path) { return JSON.parse(readFileSync(regular(path),'utf8').replace(/^\uFEFF/,'')) }

function inputs() {
  const names = parse(join(root,'scripts','review-inputs.json'))
  check(Array.isArray(names) && names.length === 35 && new Set(names).size === names.length, 'review file count')
  const files = names.map(name => {
    check(typeof name === 'string' && /^(?:shell\/[\w.-]+\.(?:cs|js|manifest|ico)|scripts\/BuildDesktop\.cs|runtime\/(?:[\w-]+\/)*[\w.-]+\.(?:m?js|json|yml))$/.test(name), 'review name')
    return [name,sha(readFileSync(regular(join(root,name))))]
  })
  return { names, source:sha(JSON.stringify(files)) }
}

/** Recheck the release workload independently of the shell's status line. */
export function checkReport(report, arch) {
  const first = report.firstCheck, last = report.check
  check(report.ok === true && report.guardRejected && report.guardClean && report.restartPassed && report.newNodePid &&
    report.newBrowserPid && report.loaded && report.inPrivate && report.isolated && report.process === arch &&
    report.nodeArchitecture === arch && report.nodeVersion === '24.24.0', 'runtime or restart')
  for (const stage of [report.firstCleanup, report.cleanup]) check(stage.nodeExited && stage.nodeExitCode === 0 &&
    stage.stopSent && stage.stopObserved && stage.jobEmpty && !stage.forced && stage.browserExited, 'process teardown')
  check(report.cleanup.rootRemoved && first.ok && last.ok && first.runReceiptTag &&
    first.runReceiptTag === last.runReceiptTag, 'reply or cleanup')
  const n = first.native
  check(n.source === 'retained' && /^[a-f0-9]{12}$/.test(n.instanceBefore) &&
    n.instanceBefore === n.instanceAfter && n.instanceRead === n.instanceBefore &&
    n.markerBefore && n.markerAfter === n.markerBefore && n.scrollBefore > 0 && n.scrollBefore === n.scrollAfter &&
    n.navigationBefore === 1 && n.navigationAfter === 1 && n.createdBefore === 2 && n.createdAfter === 2 &&
    n.destroyedBefore === 0 && n.destroyedAfter === 0 && n.closedOnce === 1 && n.created === n.destroyed &&
    n.session === first.other && n.apiRequest !== n.request && n.apiTurn > n.turn &&
    n.noTab === 'fixture-api' && n.run === 'DEMO-25202' && n.status === 'failed' && n.proof === 'EVID-25202',
    'native evidence')
  const a = first.ambiguous
  check(a.distinctSessions === true && a.quotedRuns === 1 && a.closedRuns === 0 && a.unquotedRuns === 0, 'same-text isolation')
  for (const label of ['native portal lifetime','native retained DSH receipt','native close race','native isolation',
    'native no-tab pipeline','pinned draft cannot read replacement','late send preserves portal','late result does not change view','ambiguous reply refused']) {
    check(first.checks.includes(label), 'missing evidence for '+label)
  }
  return { arch, initial:first.checks.length, reopened:last.checks.length, createdDuringSwitch:0,
    destroyedDuringSwitch:0, runsWithoutQuote:a.unquotedRuns, runsWithQuote:a.quotedRuns }
}

function run(args) {
  const {names,source} = inputs()
  if (args.length === 1 && args[0] === '--check-inputs') {
    console.log(JSON.stringify({files:names.length, source}))
    return
  }
  const [arch, deps, digest] = args
  check(args.length === 3 && Object.hasOwn(nodeDigests,arch) && deps && /^[A-Fa-f0-9]{64}$/.test(digest),
    'usage: node scripts/review-desktop.mjs <x64|arm64> <offline-folder> <approved-runtime-sha256>')
  check(process.platform === 'win32', 'requires an approved Windows desktop')
  const windows=process.env.SystemRoot
  const csc=join(windows,'Microsoft.NET','Framework64','v4.0.30319','csc.exe')
  const tar=join(windows,'System32','tar.exe')
  const stage=mkdtempSync(join(realpathSync.native(tmpdir()),'PG-Review-'))
  check(/^[a-zA-Z]:\\/.test(stage) && stage.length<110,'use a short local temporary path')
  const cleanEnv={ SystemRoot:windows, WINDIR:windows, SystemDrive:windows.slice(0,2), ComSpec:join(windows,'System32','cmd.exe'),
    TEMP:stage,TMP:stage,PATH:join(windows,'System32')+';'+windows }
  for(const key of ['USERPROFILE','APPDATA','LOCALAPPDATA']){
    cleanEnv[key]=join(stage,'environment',key)
    mkdirSync(cleanEnv[key],{recursive:true})
  }
  const execute = (file, params, cwd=stage) => {
    const child=spawnSync(file,params,{cwd,env:cleanEnv,windowsHide:true,stdio:'inherit',shell:false})
    check(!child.signal && !child.error && child.status===0,'failed: '+file.split('\\').at(-1))
  }
  console.log('Isolated review folder:',stage)
  for(const name of names)copy(join(root,name),join(stage,'src',name))
  const dir=realpathSync.native(resolve(deps))
  for(const file of ['webview.nupkg','compiler.nupkg','dsh-'+arch+'.zip'])copy(join(dir,file),join(stage,file))
  const archive=join(stage,'dsh-'+arch+'.zip')
  check(lstatSync(archive).size<512*1024*1024 && sha(readFileSync(archive))===digest.toLowerCase(),'unapproved DSH zip')
  execute(csc,['/nologo','/langversion:5','/codepage:65001','/target:exe','/optimize+','/out:BuildDesktop.exe',
    '/reference:System.dll,System.Core.dll,System.IO.Compression.dll,System.Web.Extensions.dll','src\\scripts\\BuildDesktop.cs'])
  execute(join(stage,'BuildDesktop.exe'),['src','webview.nupkg','compiler.nupkg',arch,'app'])
  const app=join(stage,'app'), runtime=join(app,'runtime')
  mkdirSync(runtime)
  execute(tar,['-xf',archive,'-C',runtime])
  const m=parse(join(runtime,'dsh-runtime.json'))
  const locks=parse(join(root,'scripts','locks','index.json'))
  check(m.platform==='win32' && m.cpu===arch && m.dsh===locks.dsh && m.graphSha256===locks.files['source-graph.json'] &&
    m.externalLockSha256===locks.files['external-'+arch+'.json'] &&
    m.fileListSha256===sha(readFileSync(regular(join(runtime,'dsh-files.sha256')))) &&
    sha(readFileSync(regular(join(runtime,'node.exe'))))===nodeDigests[arch], 'unexpected runtime')
  for(const name of names)if(name.startsWith('runtime/'))copy(join(stage,'src',name),join(app,name))
  const qa=join(stage,'qa')
  mkdirSync(qa)
  execute(join(app,'PaymentGo.exe'),['--self-test'],qa)
  const result=checkReport(parse(join(qa,'desktop-report.json')),arch)
  console.log(JSON.stringify({ok:true, source, ...result}))
  console.log('EXE:', join(app,'PaymentGo.exe'))
  console.log('Evidence:',join(qa,'desktop-report.json'))
}

if (process.argv[1] && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))) {
  try { run(process.argv.slice(2)) }
  catch (error) { console.error('Review stopped.',error.code || error.message);process.exitCode=1 }
}
