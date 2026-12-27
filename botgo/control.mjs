import {createServer,createConnection} from 'node:net'
import {mkdirSync,lstatSync,existsSync,realpathSync,readdirSync,readFileSync,writeFileSync,unlinkSync,chmodSync} from 'node:fs'
import {homedir} from 'node:os'
import {isAbsolute,join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'

const win=process.platform==='win32'
export function defaultProfile(){
  const base=win?process.env.LOCALAPPDATA:process.platform==='darwin'?join(homedir(),'Library','Application Support'):process.env.XDG_DATA_HOME||join(homedir(),'.local','share')
  if(!base)throw Error('缺少本机数据目录')
  return join(base,'BotGo','Web-v1')
}
function privateDir(root){
  if(!isAbsolute(root))throw Error('请使用绝对路径')
  const dir=resolve(root)
  mkdirSync(dir,{recursive:true,mode:0o700})
  const st=lstatSync(dir)
  if(!st.isDirectory()||(!win&&(st.uid!==process.getuid()||(st.mode&0o077))))throw Error('需要本人专用的新目录')
  return realpathSync.native(dir)
}
export function profileRoot(path){
  const root=privateDir(path)
  const mark=join(root,'.botgo-profile-v1')
  if(!existsSync(mark)){
    if(readdirSync(root).length)throw Error('目录不是 BotGo 专属工作目录')
    writeFileSync(mark,'BotGo Web v1\n',{flag:'wx',mode:0o600})
  }
  if(!lstatSync(mark).isFile()||readFileSync(mark,'utf8')!=='BotGo Web v1\n')throw Error('工作目录校验失败')
  return root
}
export function exclusive(root){
  const path=join(root,'host-lock.sqlite')
  if(existsSync(path)&&(!lstatSync(path).isFile()||lstatSync(path).nlink!==1))throw Error('工作目录冲突')
  const lock=new DatabaseSync(path)
  try{lock.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE;')}
  catch{lock.close();throw Error('此工作目录已有 BotGo 实例')}
  return ()=>lock.close()
}
function address(root){
  const hash=createHash('sha256').update(win?root.toLowerCase():root).digest('hex').slice(0,32)
  return win?'\\\\.\\pipe\\BotGo-'+hash:join(privateDir('/tmp/botgo-'+process.getuid()),hash+'.sock')
}
export async function control(profile,msg){
  const root=realpathSync.native(profile)
  return new Promise((resolve,reject)=>{
    const conn=createConnection(address(root));let reply=''
    conn.setEncoding('utf8');conn.setTimeout(15000,()=>conn.destroy(Error('主机未响应')))
    conn.once('error',reject)
    conn.once('connect',()=>conn.write(JSON.stringify(msg)+'\n'))
    conn.on('data',d=>{reply+=d;if(reply.length>1024*1024)conn.destroy(Error('响应过长'))})
    conn.on('end',()=>{try{
      const r=JSON.parse(reply)
      if(r.controlError)reject(Error('主机拒绝了操作'))
      else resolve(r)
    }catch{reject(Error('主机未返回结果'))}})
  })
}
export async function openControl(root,handle){
  const target=address(root)
  // Called only after acquiring the profile's exclusive SQLite lock.
  if(!win&&existsSync(target)){
    if(!lstatSync(target).isSocket())throw Error('套接字路径已占用')
    unlinkSync(target)
  }
  const clients=new Set()
  const server=createServer(s=>{
    clients.add(s);s.on('error',()=>{});s.on('close',()=>clients.delete(s))
    s.setTimeout(15000,()=>s.destroy());s.setEncoding('utf8')
    let text='',done=false
    s.on('data',async d=>{
      if(done)return
      text+=d
      if(text.length>6000){s.destroy();return}
      if(!text.includes('\n'))return
      done=true
      try{
        const answer=await handle(JSON.parse(text))
        s.end(JSON.stringify(answer)+'\n')
      }catch{s.end('{"controlError":true}\n')}
    })
  })
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(target,resolve)})
  if(!win)chmodSync(target,0o600)
  return ()=>new Promise(resolve=>{for(const c of clients)c.destroy();server.close(resolve)})
}
