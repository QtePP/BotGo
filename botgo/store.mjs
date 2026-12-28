/** BotGo is the only writer of the task ledger. DSH owns its separate session store. */
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { lstatSync,existsSync } from 'node:fs'

export const finished = status => ['completed','failed','cancelled','interrupted'].includes(status)
export function problem(message, status = 409) {
  return Object.assign(new Error(message), {status, safe: true})
}
export function checkId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(value)) throw problem('无效的关联编号',400)
  return value
}
export const kinds = Object.freeze({browser:'浏览器交接',report:'汇报进度',inspect:'读取演练'})
export const correlation = ({taskId,runId,sessionId,nodeId})=>({taskId,runId,sessionId,nodeId})
const definitions = `
CREATE TABLE IF NOT EXISTS botgo_tasks(
  id TEXT PRIMARY KEY, run TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS botgo_events(
  id TEXT NOT NULL REFERENCES botgo_tasks(id), seq INTEGER NOT NULL, payload TEXT NOT NULL,
  PRIMARY KEY(id,seq)
) STRICT;
CREATE TABLE IF NOT EXISTS botgo_sessions(
  id TEXT PRIMARY KEY, node TEXT NOT NULL, source TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS botgo_team_tasks(
  id TEXT PRIMARY KEY, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS botgo_mailbox(
  id TEXT PRIMARY KEY, delivery_key TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS botgo_stream_events(
  seq INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, ref TEXT NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS bot_nodes(
  id TEXT PRIMARY KEY, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS bot_node_sessions(
  session_id TEXT PRIMARY KEY, bot_id TEXT NOT NULL, node_id TEXT NOT NULL, source TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS bot_memories(
  id TEXT PRIMARY KEY, bot_id TEXT NOT NULL, domain TEXT NOT NULL, authorized INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS peer_edges(
  from_bot TEXT NOT NULL, to_bot TEXT NOT NULL, domain TEXT NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL,
  PRIMARY KEY(from_bot, to_bot, domain)
) STRICT;
CREATE TABLE IF NOT EXISTS routing_logs(
  seq INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, domain TEXT NOT NULL, body TEXT NOT NULL
) STRICT;
`
export class Ledger {
  constructor(root) {
    const file=join(root,'botgo.sqlite')
    for(const ext of ['','-wal','-shm','-journal']){
      if(!existsSync(file+ext))continue
      const st=lstatSync(file+ext)
      if(!st.isFile()||st.nlink!==1)throw problem('不安全的工作目录')
    }
    this.db=new DatabaseSync(file,{allowExtension:false})
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=2000;')
    const version=this.db.prepare('PRAGMA user_version').get().user_version
    if(version!==0&&version!==1){this.db.close();throw problem('任务数据需要更新版本') }
    this.db.exec(definitions+'PRAGMA user_version=1;')
    this.watchers=new Set()
    this.streamWatchers=new Set()
    // Never replay an uncertain submit, including after a power loss.
    for(const row of this.db.prepare('SELECT body FROM botgo_tasks').all()){
      const t=JSON.parse(row.body)
      if(!finished(t.status))this.closeRun(t,'interrupted','主机已重启，原运行停止，未自动重试')
    }
    for(const row of this.db.prepare('SELECT body FROM botgo_team_tasks').all()){
      const t=JSON.parse(row.body)
      if(t.status==='running'){
        const now=Date.now()
        const next={...t,status:'interrupted',version:(t.version||1)+1,error:'主机已重启，原团队任务已停止，未自动重试',updatedAt:now,finishedAt:now}
        this.db.prepare('UPDATE botgo_team_tasks SET updated=?, body=? WHERE id=?').run(now,JSON.stringify(next),t.taskId)
      }
    }
  }
  get(id){
    const row=this.db.prepare('SELECT body FROM botgo_tasks WHERE id=?').get(checkId(id))
    return row?JSON.parse(row.body):null
  }
  list(){
    return this.db.prepare('SELECT body FROM botgo_tasks ORDER BY created DESC,rowid DESC').all().map(r=>JSON.parse(r.body))
  }
  events(id,after=0){
    if(!Number.isSafeInteger(after)||after<0)throw problem('无效的事件游标',400)
    return this.db.prepare('SELECT payload FROM botgo_events WHERE id=? AND seq>? ORDER BY seq LIMIT 250')
      .all(checkId(id),after).map(r=>JSON.parse(r.payload))
  }
  subscribe(fn){this.watchers.add(fn);return ()=>this.watchers.delete(fn)}
  subscribeStream(fn){this.streamWatchers.add(fn);return ()=>this.streamWatchers.delete(fn)}
  streamEvents(after=0,limit=250){
    if(!Number.isSafeInteger(after)||after<0)throw problem('无效的事件游标',400)
    const cap=Number.isSafeInteger(limit)&&limit>0?Math.min(limit,500):250
    return this.db.prepare('SELECT seq,scope,ref,type,payload FROM botgo_stream_events WHERE seq>? ORDER BY seq LIMIT ?')
      .all(after,cap).map(r=>({seq:r.seq,scope:r.scope,ref:r.ref,type:r.type,payload:JSON.parse(r.payload)}))
  }
  recordStreamEvent(scope,ref,type,payload){
    const info=this.db.prepare('INSERT INTO botgo_stream_events(scope,ref,type,payload) VALUES(?,?,?,?)')
      .run(String(scope),String(ref),String(type),JSON.stringify(payload))
    const entry={seq:Number(info.lastInsertRowid),scope:String(scope),ref:String(ref),type:String(type),payload}
    for(const fn of this.streamWatchers){try{fn(entry)}catch{}}
    return entry
  }
  create(input){
    const {taskId,runId,sessionId,nodeId,source,kind}=input
    for(const id of [taskId,runId,sessionId,nodeId])checkId(id)
    if(typeof kind!=='string'||!Object.hasOwn(kinds,kind)||!['web','peernode'].includes(source))throw problem('任务类型不受支持',400)
    const task=this.get(taskId)
    if(task){
      if(!['source','nodeId','sessionId','kind','runId'].every(k=>task[k]===input[k]))throw problem('任务编号已关联其他请求')
      return {duplicate:true,task}
    }
    if(this.db.prepare('SELECT 1 FROM botgo_tasks WHERE run=?').get(runId))throw problem('运行编号已经使用')
    const linked=this.db.prepare('SELECT * FROM botgo_sessions WHERE id=?').get(sessionId)
    if(linked&&(linked.node!==nodeId||linked.source!==source))throw problem('会话归属不符',403)
    if(this.db.prepare('SELECT count(*) n FROM botgo_tasks').get().n>=10000)throw problem('当前测试目录已达容量上限',429)
    const item={taskId,runId,sessionId,nodeId,source,kind,title:kinds[kind],status:'queued',seq:0,version:1,
      createdAt:Date.now(),receipt:null,result:null,acknowledged:false,pageId:null,controller:'none'}
    return {duplicate:false,task:this.write(item,'queued','已接收任务')}
  }
  write(t,type,detail,change={}){
    const next={...t,...change,seq:t.seq+1,updatedAt:Date.now()}
    const ev={...correlation(t),type,seq:next.seq,at:next.updatedAt,status:next.status,detail}
    this.db.exec('BEGIN IMMEDIATE')
    try{
      const now=this.get(t.taskId)
      if((now?.seq??0)!==t.seq||now&&now.runId!==t.runId||now&&finished(now.status)&&type!=='acknowledged')
        throw problem('已丢弃过期事件')
      if(!now){
        this.db.prepare('INSERT OR IGNORE INTO botgo_sessions(id,node,source) VALUES(?,?,?)').run(t.sessionId,t.nodeId,t.source)
        this.db.prepare('INSERT INTO botgo_tasks(id,run,created,body) VALUES(?,?,?,?)').run(t.taskId,t.runId,t.createdAt,JSON.stringify(next))
      }else this.db.prepare('UPDATE botgo_tasks SET body=? WHERE id=?').run(JSON.stringify(next),t.taskId)
      this.db.prepare('INSERT INTO botgo_events(id,seq,payload) VALUES(?,?,?)').run(t.taskId,next.seq,JSON.stringify(ev))
      const streamInfo=this.db.prepare('INSERT INTO botgo_stream_events(scope,ref,type,payload) VALUES(?,?,?,?)').run('task',t.taskId,type,JSON.stringify(ev))
      this.db.exec('COMMIT')
      const streamEntry={seq:Number(streamInfo.lastInsertRowid),scope:'task',ref:t.taskId,type,payload:ev}
      for(const fn of this.watchers){try{fn(next,ev)}catch{}}
      for(const fn of this.streamWatchers){try{fn(streamEntry)}catch{}}
      return next
    }catch(e){this.db.exec('ROLLBACK');throw e}
  }
  closeRun(t,status,detail,result=null){
    if(!finished(status)||finished(t.status))throw problem('该运行已结束')
    const receipt={...correlation(t),receiptId:randomUUID(),status,seq:t.seq+1,at:Date.now(),kind:t.kind}
    return this.write(t,status,detail,{status,result,receipt,controller:'none'})
  }
  ack(id,runId,receiptId){
    const t=this.get(id)
    if(!t||!t.receipt||t.runId!==runId||t.receipt.receiptId!==receiptId)throw problem('回执不匹配')
    return t.acknowledged?t:this.write(t,'acknowledged','节点已确认回执',{acknowledged:true})
  }
  close(){this.watchers.clear();this.streamWatchers.clear();this.db.close()}
}
