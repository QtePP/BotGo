import {spawn,execFile} from 'node:child_process'
import {parseArgs,promisify} from 'node:util'
import {isAbsolute} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {control,defaultProfile,profileRoot} from './control.mjs'
const {values:options}=parseArgs({options:{profile:{type:'string'},'no-open':{type:'boolean'},stop:{type:'boolean'},host:{type:'boolean'},status:{type:'boolean'}}})
const path=options.profile??defaultProfile()
const exec=promisify(execFile)
async function start(){
  if(!isAbsolute(path))throw Error('路径必须为绝对路径')
  process.umask(0o077)
  if(options.host){
    const {serve}=await import('./server.mjs')
    const app=await serve({profile:path})
    for(const s of ['SIGTERM','SIGINT'])process.once(s,()=>void app.close())
    return
  }
  const request=op=>control(path,{op}).catch(()=>null)
  if(options.stop||options.status){
    const reply=await request(options.stop?'stop':'status')
    if(!reply){console.log('BotGo 未启动');return}
    if(!reply.ok)throw Error('有任务尚未结束，已保留正在运行的主机')
    console.log(options.stop?'已请求停止本工作目录的 BotGo':JSON.stringify(reply))
    return
  }
  const root=profileRoot(path)
  let state=await request('status')
  if(!state){
    const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--host','--profile',root],
      {detached:true,stdio:'ignore',windowsHide:true,cwd:root,env:Object.fromEntries(
        ['PATH','HOME','USERPROFILE','LOCALAPPDATA','SystemRoot','TEMP','TMP','TMPDIR','LANG','WINDIR','PLAYWRIGHT_BROWSERS_PATH']
          .filter(key=>process.env[key]).map(key=>[key,process.env[key]]))})
    child.unref()
    for(let i=0;i<160&&!state;i++){await wait(100);state=await request('status')}
  }
  if(!state?.ok||state.service!=='botgo'||!/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(state.origin))throw Error('主机启动失败，请核对工作目录、依赖和 Node 版本')
  console.log('BotGo '+state.origin+'/')
  if(!options['no-open']){
    const [bin,args]=process.platform==='darwin'?['/usr/bin/open',[state.origin]]:
      process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',state.origin]]:['xdg-open',[state.origin]]
    await exec(bin,args,{windowsHide:true,timeout:7000}).catch(()=>console.log('请在浏览器打开上面的本机地址。'))
  }
}
start().catch(e=>{console.error('BotGo · '+(e.code?'本机启动或停止失败，请检查依赖和工作目录':e.message));process.exitCode=1})
