"""Assemble a clean-room Windows distribution using pinned public components."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys, json, hashlib, struct, argparse, re
from collections import Counter

HERE=Path(__file__).resolve().parents[1]
SHA={
 'arm64':('e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f','d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096'),
 'x64':('97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc','48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e')
}
def sha(data):return hashlib.sha256(data).hexdigest()
def expect(flag,why):
 if not flag:raise ValueError(why)
def source_files():
 for f in sorted((HERE/'runtime').rglob('*')):
  r=f.relative_to(HERE)
  if 'node_modules' in r.parts or not f.is_file():continue
  expect(not f.is_symlink() and f.suffix in ['.js','.mjs','.json','.yml','.css'],r)
  yield f
def overlay(z, prefix=''):
 for f in source_files():z.write(f,prefix+f.relative_to(HERE).as_posix())
def base(stage,source,arch,out):
 node='node-v24.24.0-win-'+arch
 archive=source/(node+'.zip')
 expect(sha(archive.read_bytes())==SHA[arch][0],'node archive')
 manifest=json.loads((stage/'dsh-runtime.json').read_text())
 expect(manifest['cpu']==arch and manifest['dsh']=='0.4.0-alpha.1','wrong stage')
 index={}
 for l in (stage/'dsh-files.sha256').read_text().splitlines():
  h,n=l.split(None,1);index[n]=h
 paths=set()
 with ZipFile(out,'x',ZIP_DEFLATED,compresslevel=4) as z,ZipFile(archive) as src:
  for f in sorted(stage.rglob('*')):
   if f.is_dir():continue
   n=f.relative_to(stage).as_posix()
   expect(f.is_file() and not f.is_symlink(),n)
   buf=f.read_bytes()
   if n in index:expect(index.pop(n)==sha(buf),'bad checksum: '+n)
   elif n not in ('dsh-runtime.json','dsh-files.sha256','LICENSE','THIRD_PARTY_NOTICES.md'):raise ValueError(n)
   expect(n.lower() not in paths,n)
   paths.add(n.lower())
   z.writestr(n,buf)
  expect(not index,'unexpected entries')
  for name,target in [('node.exe','node.exe'),('LICENSE','NODE-LICENSE.txt')]:
   data=src.read(node+'/'+name)
   if name=='node.exe':expect(sha(data)==SHA[arch][1],'node binary')
   z.writestr(target,data)
 print(arch,len(paths),out.stat().st_size,sha(out.read_bytes()),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('stage',type=Path)
 p.add_argument('node',type=Path)
 p.add_argument('arch',choices=['arm64','x64'])
 p.add_argument('output',type=Path)
 a=p.parse_args()
 base(a.stage,a.node,a.arch,a.output)
