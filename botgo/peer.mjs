/** BotGo's stdio entry for a locally provisioned PeerNode command.
 * No shell expansion, address supplied by the caller, or implicit node selection. */
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { isAbsolute } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { checkId, correlation, finished } from './store.mjs'
import { failure, peerName, peerProtocol } from './peer-contract.mjs'

export { createPeerAdapter } from './peer-contract.mjs'

const maxBytes = 4096
const decoder = new TextDecoder('utf-8',{fatal:true})
const plain = new Map([['汇报进度','report'],['读取演练','inspect']])

function options(argv, defaultProfile) {
  const flags = new Map()
  for (let i=0;i<argv.length;i+=2) {
    const [flag,value]=argv.slice(i,i+2)
    if (!['--profile','--node','--delivery'].includes(flag) || flags.has(flag) || !value)
      throw Error('Invalid flags')
    flags.set(flag,value)
  }
  const nodeId=peerName(flags.get('--node'))
  const profile=flags.get('--profile') ?? defaultProfile()
  if (!isAbsolute(profile)) throw Error('Absolute profile required')
  const delivery=flags.has('--delivery') ? checkId(flags.get('--delivery')) : null
  return {nodeId,profile,delivery}
}

// Resynchronise at the next newline without keeping an unbounded partial frame.
export async function* frames(input) {
  const buffer=Buffer.alloc(maxBytes)
  let overflow=false, n=0
  const frame=()=>{
    if (overflow) return null
    try {return decoder.decode(buffer.subarray(0,n)).trim()} catch {return null}
  }
  for await (const bytes of input) {
    const chunk=Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
    let start=0
    while(start<chunk.length) {
      const newline=chunk.indexOf(10,start)
      const stop=newline<0 ? chunk.length : newline
      if (stop-start>maxBytes-n) overflow=true
      if (!overflow) n+=chunk.copy(buffer,n,start,stop)
      if (newline<0) break
      yield frame()
      n=0
      overflow=false
      start=newline+1
    }
  }
  if (overflow || n) yield frame()
}

async function relay(line, cfg, control, timeoutMs) {
  if (line===null) return failure('INVALID_FRAME')
  const kind=plain.get(line)
  let message
  if (kind) {
    // Fixed delivery IDs also work across one-shot process restarts.
    const id=cfg.delivery ?? randomUUID()
    message={op:'submit',kind,nodeId:cfg.nodeId,taskId:id,runId:id,sessionId:id}
  } else {
    if (cfg.delivery) return failure('TEXT_ONLY')
    try {message=JSON.parse(line)} catch {return failure('INVALID_MESSAGE')}
  }
  const request=msg=>control(cfg.profile,{op:'peer',nodeId:cfg.nodeId,message:msg})
  try {
    const started=Date.now()
    let data=await request(message)
    if (kind) {
      const query={op:'status',...correlation(message)}
      while (data?.ok && data.task && !finished(data.task.status)) {
        if (Date.now()-started>=timeoutMs) return {...data,pending:true}
        await delay(250)
        data=await request(query)
      }
    }
    return data?.protocol===peerProtocol ? data : failure('HOST_PROTOCOL')
  } catch { return failure('HOST_UNAVAILABLE') }
}

export async function runPeer({argv,input,output,control,defaultProfile,timeoutMs=30000}) {
  const write=async response=>{
    if (!output.write(JSON.stringify(response)+'\n')) await once(output,'drain')
  }
  let cfg
  try {cfg=options(argv,defaultProfile)} catch {
    await write(failure('INVALID_OPTIONS'))
    return 2
  }
  let status=0
  for await (const frame of frames(input)) {
    const reply=await relay(frame,cfg,control,timeoutMs)
    if (!reply.ok) status=2
    await write(reply)
  }
  return status
}

if (import.meta.main) {
  process.stdout.on('error',()=>process.exit(1))
  try {
    const {control,defaultProfile}=await import('./control.mjs')
    process.exitCode=await runPeer({
      argv:process.argv.slice(2),input:process.stdin,output:process.stdout,control,defaultProfile,
    })
  } catch {
    process.stderr.write('BotGo peer bridge unavailable.\n')
    process.exitCode=1
  }
}
