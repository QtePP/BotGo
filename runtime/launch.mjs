/** Start the pinned public DSH web profile in this isolated review runtime only. */
import { portalBridge } from './portal-bridge.mjs';
import { dirname,join,resolve,isAbsolute } from 'node:path';
import { mkdirSync,existsSync,lstatSync,realpathSync,readFileSync,copyFileSync } from 'node:fs';
import { fileURLToPath,pathToFileURL } from 'node:url';

const app=dirname(fileURLToPath(import.meta.url));
const root=process.env.PG_REVIEW_ROOT;
const stdout=process.stdout.write.bind(process.stdout);
const diag=process.stderr.write.bind(process.stderr);
let ready=false;
const redact=s=>String(s).replace(/(?:https?:\/\/|wss?:\/\/)\S+/g,'<address>').replace(/(token|access_token|secret|cookie|authorization|password|api[_-]?key)\s*[:=]\s*\S+/ig,'$1=[redacted]').replace(/[A-Za-z0-9_-]{42,}/g,'[long-id]');
function report(what){
  if(process.env.PG_REVIEW_DIAGNOSTIC==='1')diag(redact(what).slice(0,1900)+'\n');
}
function receive(text){
  const line=String(text);
  const m=/dsh web:\s*(http:\/\/127\.0\.0\.1:\d{4,5}\/\?token=[a-zA-Z0-9_-]+)/.exec(line);
  if(m&&!ready) {
    const url=new URL(m[1]);
    if(Number(url.port)<1024||url.searchParams.get('token')?.length<30)return;
    ready=true;
    stdout(JSON.stringify({type:'ready',url:url.href})+'\n');
    return;
  }
  if(!ready)report(line);
}
process.stdout.write=(buf,enc,cb)=>{receive(buf);if(typeof enc==='function')enc();else cb?.();return true};
process.stderr.write=(buf,enc,cb)=>{report(buf);if(typeof enc==='function')enc();else cb?.();return true};
function fail(code){
 if(!ready)stdout(JSON.stringify({type:'error',code})+'\n');
 process.exitCode=1;
}
function protect(path){
  if(existsSync(path)&&lstatSync(path).isSymbolicLink())throw Error('External folder denied');
  mkdirSync(path,{recursive:true});
  if(realpathSync.native(path)!==resolve(path) && (process.platform!=='win32'||realpathSync.native(path).toLowerCase()!==resolve(path).toLowerCase()))throw Error('Unexpected directory alias');
  return path;
}
async function boot(){
  if(!root||!isAbsolute(root)||!['home','dsh'].every((s,i)=>process.env[['HOME','DSH_HOME'][i]]===join(root,s))) throw Error('No isolated root');
  protect(root);
  const work=protect(join(root,'workspace'));
  process.chdir(work);
  const dsh=protect(join(root,'dsh')),home=protect(join(root,'home'));
  for(const k of Object.keys(process.env)){
    if(/^(?:DEEPSEEK_|OPENAI_|ANTHROPIC_|COHERE_|DSH_|MCP_|GITHUB_|GH_|AWS_|AZURE_|GOOGLE_|NODE_OPTIONS|NODE_PATH|HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|npm_)/i.test(k))delete process.env[k];
  }
  Object.assign(process.env,{HOME:home,USERPROFILE:home,DSH_HOME:dsh,DSH_AGENTS_HOME:protect(join(root,'agents')),
    DSH_TELEMETRY_DISABLED:'1',DSH_PERMISSION_MODE:'read-only',NO_PROXY:'127.0.0.1,localhost',LANG:'zh_CN.UTF-8'});
  const { DatabaseSync }=await import('node:sqlite');
  const lockFile=join(root,'instance.sqlite');
  if(existsSync(lockFile)&&(lstatSync(lockFile).isSymbolicLink()||lstatSync(lockFile).nlink!==1))throw Error('External guard alias');
  const guard=new DatabaseSync(lockFile);
  try{guard.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE;')}
  catch(e){guard.close();fail('ALREADY_RUNNING');return}
  process.on('exit',()=>{guard.close()});
  const cli=join(app,'node_modules','@deepseek-ai','dsh','lib','bin.js');
  const packageInfo=JSON.parse(readFileSync(join(dirname(cli),'../package.json'),'utf8'));
  if(packageInfo.version!=='0.4.0-alpha.1')throw Error('DSH build mismatch');
  const modules=protect(join(dsh,'profiles','web','node_modules','@paymentgo'));
  const hilog=join(app,'plugins','hilog');
  const installed=existsSync(hilog);
  if(installed&&lstatSync(hilog).isSymbolicLink())throw Error('Unexpected plugin alias');
  const bundled=installed?['desk','hilog','connectors']:['desk','connectors'];
  for(const name of bundled){
    const dest=protect(join(modules,name));
    const files=name==='connectors'?['index.js','package.json']:['index.js','package.json','client.js'];
    if(name==='desk')files.push('reply.mjs');
    for(const file of files){
      const target=join(dest,file);
      if(existsSync(target)&&(lstatSync(target).isSymbolicLink()||lstatSync(target).nlink!==1))throw Error('External plugin alias');
      copyFileSync(join(app,'plugins',name,file),target);
    }
  }
  const optional=installed?['--patch',join(hilog,'overlay.yml')]:[];
  process.argv=[process.execPath,cli,'web','--patch',join(app,'browse.overlay.yml'),'--patch',join(app,'review.patch.yml'),...optional,'--patch',join(app,'rehearsal','cordis.patch.yml'),'--host','127.0.0.1','--port','0','--no-open'];
  let stopping=false;
  function stop(){
    if(stopping)return;stopping=true;
    // Receipt of the parent's stop command is distinct from the process exit code.
    if(ready&&process.stdout.writable)stdout('{"type":"stopping"}\n');
    if(process.listenerCount('SIGTERM'))process.emit('SIGTERM');
    else process.exit(0);
  }
  const bridge=portalBridge({write:stdout,stop});
  Object.defineProperty(globalThis,Symbol.for('paymentgo.portal.read'),{value:bridge.read});
  process.stdin.setEncoding('utf8').on('data',bridge.receive);
  process.stdin.on('end',bridge.shutdown).on('error',bridge.shutdown);
  process.stdout.on('error',bridge.shutdown);
  const {runCli}=await import(pathToFileURL(cli).href);
  await runCli();
}
boot().catch(error=>{report(error.stack);fail('BOOT_FAILED');process.exit(1)});
