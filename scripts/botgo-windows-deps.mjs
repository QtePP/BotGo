/** Rebuild the x64 UAT dependency archive from a clean public DSH build.
 * The original PaymentGo ZIP stays pinned. No app, installer or VM starts here.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const locks = join(root, 'scripts', 'locks')
const pins = {
  index: '353ce05131e72f21abc4f3aae9dbbb9d80e2f03bc2876390d066fb851f2f368c',
  node: '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc',
  archive: 'a899c83fbb514898fbeb8ea4014514b16baf0fc4c90386e94577e80ca46a6718',
  'dsh-files.sha256': 'd37d2d8b6d6d0b29085615a88276949a88de0bdf2cf1528b45a8299aea72b1b9',
  'dsh-runtime.json': '17c39f1c101b164b499c52b73676d33737f04e222589181abe3832fce2fd294e',
}
const json = file => JSON.parse(readFileSync(file, 'utf8'))
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex')
const need = (value, reason) => { if (!value) throw Error(reason) }
const execute = (bin,args,env,read=false) => {
  const child = spawnSync(bin, args, {cwd:root,env,encoding:'utf8',stdio:['ignore',read?'pipe':'inherit','inherit']})
  if (child.error) throw child.error
  need(child.status === 0, bin + ' failed')
  return child.stdout?.trim()
}

// Use the product's own ZIP/PE validators before, during and after repacking.
// ZIP_STORED with fixed DOS timestamps avoids compression-version and time drift.
const canonical = String.raw`
from collections import Counter
from pathlib import Path
import hashlib, json, os, sys, zipfile
sys.path.insert(0, str(Path.cwd() / 'scripts'))
import verify
from verify import require

pins = json.loads(sys.argv[1])
src = Path(sys.argv[2])
out = Path(sys.argv[3]) if len(sys.argv) == 4 else None

def open_index(z):
    items = verify.entries(z)
    require(len(items) == len(z.infolist()) == 20957 and not z.comment, 'ZIP shape mismatch')
    index = verify.runtime_index(z, items, 'x64')
    require(set(index) == set(items), 'Unexpected runtime files')
    for n in ('dsh-files.sha256','dsh-runtime.json'):
        require(index[n] == pins[n], 'Runtime inventory changed: ' + n)
    return index

def checked(z, name, expected):
    data = z.read(name)
    verify.runtime_file(name, data[:65536], 'x64')
    require(hashlib.sha256(data).hexdigest() == expected, 'Changed file: ' + name)
    return data

if out:
    require(not out.exists(), 'Fresh archive path required')
    part = out.with_suffix('.partial')
    with zipfile.ZipFile(src) as z, zipfile.ZipFile(part,'x') as dst:
        index = open_index(z)
        for n in sorted(index):
            entry = zipfile.ZipInfo(n, (2000, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            dst.writestr(entry, checked(z, n, index[n]))
    src = part

require(verify.file_digest(src) == pins['archive'], 'Unexpected complete BotGo archive')
with zipfile.ZipFile(src) as z:
    index = open_index(z)
    for n, sha in index.items():
        checked(z, n, sha)
    report = json.loads(z.read('dsh-runtime.json'))
    graph = json.loads(Path('scripts/locks/source-graph.json').read_bytes())['sources']
    external = json.loads(Path('scripts/locks/external-x64.json').read_bytes())['packages']
    rows = []
    for loc in sorted(['node_modules/' + k for k in graph] + list(external)):
        manifest = json.loads(z.read(loc + '/package.json'))
        group = external.get(loc)
        expected = group or graph[loc.split('/',1)[1]]
        require(manifest['version'] == expected['version'] and
                manifest['name'] == (group['name'] if group else loc.split('/',1)[1]),
                'Unexpected package identity: ' + loc)
        require(isinstance(manifest.get('license'),str) and manifest['license'], 'Missing license: '+loc)
        rows.append(dict(location=loc, name=manifest['name'], version=manifest['version'],
                         license=manifest['license'], source=group['resolved'] if group else graph[manifest['name']]['path']))
    result = dict(runtime=report, checksums=pins, nodeExe=index['node.exe'], nodeLicense=index['NODE-LICENSE.txt'],
                  entries=len(index), archiveBytes=src.stat().st_size,
                  licenses=dict(Counter(row['license'] for row in rows)))
if out:
    os.rename(src, out)
    with out.with_name('windows-deps.json').open('x',encoding='utf-8') as f:
        json.dump(dict(result,packages=rows),f,indent=2,sort_keys=True)
        f.write(chr(10))
print(json.dumps(result, sort_keys=True))
`

function main() {
  const { values: v } = parseArgs({options:{
    upstream:{type:'string'}, 'node-dir':{type:'string'}, 'npm-cache':{type:'string'},
    out:{type:'string'}, online:{type:'boolean'}, verify:{type:'string'}, python:{type:'string'},
  }})
  const indexPath = join(locks, 'index.json')
  need(hash(indexPath) === pins.index, 'Unexpected source lock index')
  const lock = json(indexPath)
  for (const [file,sha] of Object.entries(lock.files)) need(hash(join(locks,file))===sha,'Wrong lock: '+file)
  const python = v.python || (process.platform === 'win32'?'python':'python3')
  const baseEnv = {PATH:process.env.PATH,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{})}
  const audit = (...paths) => execute(python,['-I','-B','-c',canonical,JSON.stringify(pins),...paths],baseEnv)
  if (v.verify) {
    need(!v.out && !v.online && !v.upstream && !v['node-dir'] && !v['npm-cache'],'Use --verify alone')
    return audit(realpathSync(v.verify))
  }
  need(v.upstream && v['node-dir'] && v['npm-cache'] && v.out,
    'Provide --upstream <built public checkout> --node-dir <Node ZIP folder> --npm-cache <cache> --out <new folder> [--online]')
  const upstream = realpathSync(v.upstream)
  const nodeDir = realpathSync(v['node-dir'])
  const out = resolve(v.out)
  need(!existsSync(out),'Output already exists')
  need(hash(join(nodeDir, 'node-v24.24.0-win-x64.zip')) === pins.node,'Wrong Windows Node ZIP')
  need(hash(join(upstream,'pnpm-lock.yaml')) === json(join(locks,'external-x64.json')).sha256.pnpmLock,'Wrong DSH lock')
  const git = (...args) => execute('git',['-C',upstream,...args],baseEnv,true)
  need(git('rev-parse','HEAD') === lock.sourceCommit && !git('status','--porcelain','--untracked-files=no'),'Use a clean, exact DSH source commit')
  mkdirSync(out,{mode:0o700})
  const work = join(out,'work')
  const home = join(out,'home')
  const stage = join(work,'stage-x64')
  const packed = join(work,'upstream-x64.zip')
  mkdirSync(home,{mode:0o700})
  const env = {...baseEnv,HOME:home,USERPROFILE:home,TMPDIR:home,TEMP:home,TMP:home}
  execute(process.execPath,['scripts/win-deps.mjs',upstream,work,'x64','--locks',locks,
    '--npm-cache',resolve(v['npm-cache']),...(v.online?['--online']:[])],env)
  execute(process.execPath,['scripts/stage-dsh.mjs',upstream,work,'x64',stage],env)
  execute(python,['-I','-B','scripts/runtime-pack.py',stage,nodeDir,'x64',packed],env)
  audit(packed,join(out,'dsh-x64.zip'))
}
try { main() } catch (err) {
  console.error('BotGo Windows dependencies:',err.message)
  process.exitCode = 1
}
