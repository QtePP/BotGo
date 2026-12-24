import {createRequire} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
const require=createRequire(import.meta.url)
const esbuild=require(process.env.PG_ESBUILD||'esbuild')
const root=fileURLToPath(new URL('..',import.meta.url))
const logs=readFileSync(resolve(root,'plugins/hilog/Niika.html'),'utf8')
if(createHash('sha256').update(logs).digest('hex')!=='d1f610b9b4ba81af737b6cd4529a7f2b4088e339d9c8fb82657493c1d40fe2b8')throw Error('Unexpected HiLog page')
// The opaque-origin log viewer cannot expose its DOM to DSH. A named test frame reports only synthetic counts.
const source=logs.match(/<script>([\s\S]*?)<\/script>/)[1]
const cspHash=s=>createHash('sha256').update(s).digest('base64')
const test=source+`\nif(window.name==='pg-hilog-check' && window.parent!==window){
 const r=window.niikaSelfTest();
 window.parent.postMessage({type:'pg-hilog-check',ok:r.ok===true,count:r.checks?.length||0,records:r.initialRecords||0},'*');
}\n`
if(!logs.includes(cspHash(source)))throw Error('Unexpected script digest')
const embedded=logs.replace(source,()=>test).replace(cspHash(source),cspHash(test))
for(const id of ['desk','hilog']){
 const input=id==='desk'?'client':'hilog-entry'
 const result=esbuild.buildSync({absWorkingDir:root,entryPoints:[resolve(root,'ui',input+'.mjs')],bundle:true,format:'iife',platform:'browser',target:'chrome122',loader:{'.css':'text'},charset:'utf8',write:false,define:{NI_PAGE:JSON.stringify(embedded)}})
 writeFileSync(resolve(root,'runtime/plugins',id,'client.js'),result.outputFiles[0].contents)
 console.log(id,input,result.outputFiles[0].contents.length)
}
