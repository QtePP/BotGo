/** Deterministic build for the reviewed, local module graph. No package downloads. */
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve,relative,sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { parseArgs } from 'node:util';
import { buildSource } from './component.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const { values:options }=parseArgs({options:{
  candidate:{type:'string'},mirror:{type:'string'},expect:{type:'string'},out:{type:'string'}
}});
const pkg=buildSource(options, resolve(root,'plugins/hilog'));
if(pkg.id!=='hilog'||pkg.record.entry!=='index.mjs')throw Error('Expected hilog with index.mjs entry');
const read=path=>{
  const bytes=path.startsWith('plugins/hilog/')?pkg.data.get(path.slice('plugins/hilog/'.length)):readFileSync(resolve(root,path));
  if(!bytes)throw Error('Missing declared module: '+path);
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes).replaceAll('\r\n','\n');
};
const names=new Map(),chunks=[];
const sum=(s,fmt='hex')=>createHash('sha256').update(s).digest(fmt);
const meta=JSON.parse(read('package.json'));
const component=JSON.parse(read('plugins/hilog/component.json'));
// Only the built-in provider is evaluated at build time. Preview bundles are for reviewed code only.
if(!options.candidate&&!options.mirror){
  const { createWorkbench }=await import('../packages/core/index.mjs');
  const provider=createWorkbench();
  for(const key of ['sdk','version','id']){
    if(component[key]!==provider.metadata[key]) throw Error('Component metadata differs from the provider: '+key);
  }
  provider.dispose();
}

// The project intentionally uses static relative named imports and named declarations only.
function inline(path) {
  if(names.has(path))return names.get(path);
  if(!/^(apps\/workbench|plugins\/hilog|packages\/(ui|core|plugin-sdk)|examples)\/[\w-]+\.mjs$/.test(path))throw Error('Unexpected source: '+path);
  const id='m'+names.size;
  names.set(path,id);
  const symbols=[];
  const body=read(path)
    .replace(/^import \{ ([\w, ]+) \} from '([\w./-]+)';$/gm,(_line,items,file)=>{
      const dep=relative(root,resolve(root,dirname(path),file)).split(sep).join('/');
      return 'const {'+items+'} = '+inline(dep)+';';
    })
    .replace(/^export (function|const) (\w+)/gm,(_line,type,key)=>{
      symbols.push(key);
      return type+' '+key;
    });
  if(/^(import|export)\s/m.test(body))throw Error('Unsupported module syntax: '+path);
  chunks.push('const '+id+'=(()=>{\n'+body+'\nreturn {'+symbols.join(',')+'};\n})();');
  return id;
}
inline('apps/workbench/main.mjs');
const js="(()=>{\n'use strict';\n"+chunks.join('\n')+'\n})();';
new Script(js);
const styles=read('apps/workbench/style.css');
if(/<\/script/i.test(js)||/<\/style/i.test(styles))throw Error('Unsafe inline boundary');
const html=read('apps/workbench/index.html').replace('@@MAIN@@',()=>js)
 .replace('@@SRI@@',sum(js,'base64')).replace('@@STYLE@@',()=>styles)
 .replace('@@VERSION@@',meta.version).replace('@@PLUGIN@@',component.version);
const info={version:meta.version,htmlSha256:sum(html),componentDigest:pkg.digest,components:{[component.id]:component.version},sdk:component.sdk,
 modules:Object.fromEntries([...names.keys()].sort().map(path=>[path,sum(read(path))]))};
const dir=options.out?resolve(options.out):resolve(root,'dist');
mkdirSync(dir,{recursive:!options.out});
writeFileSync(resolve(dir,'Niika.html'),html);
writeFileSync(resolve(dir,'build.json'),JSON.stringify(info,null,2)+'\n');
console.log('Niika',info.version,'·',Buffer.byteLength(html),'bytes ·',info.htmlSha256);
