#!/usr/bin/env node
/** Offline gate shared by local development, incoming review and the manual CI job. */
import assert from 'node:assert/strict';
import { readFileSync as read, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root=fileURLToPath(new URL('..',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=f=>read(join(root,f));
function run(...args) {
  const result=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'});
  if(result.error)throw result.error;
  assert.equal(result.status,0,'Check failed: '+args.join(' '));
}
const tests=readdirSync(join(root,'tests')).filter(f=>f.endsWith('.test.mjs')).sort();
assert.ok(tests.length>=5);
run('--test',...tests.map(f=>'tests/'+f));
const oldIcon=bytes('apps/desktop/Niika.ico');
run('scripts/icon.mjs');
assert.deepEqual(oldIcon,bytes('apps/desktop/Niika.ico'),'Icon source out of date');
run('scripts/build.mjs');
const {version,htmlSha256}=JSON.parse(bytes('dist/build.json'));
const html=bytes('dist/Niika.html').toString('utf8');
assert.equal(htmlSha256,sha(html));
assert.equal(version,JSON.parse(bytes('package.json')).version);
assert.match(html,/connect-src 'none'/);
assert.doesNotMatch(html,/<(?:script|link|iframe|img|form)\b[^>]*?(?:src|href|action)\s*=/i);
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length,1);
const inlineHash=createHash('sha256').update(scripts[0][1]).digest('base64');
assert.ok(html.includes("script-src 'sha256-"+inlineHash+"'"));
assert.doesNotMatch(html,/@@[A-Z]+@@/);
const manifest=bytes('dist/build.json');
run('scripts/build.mjs');
assert.deepEqual(manifest,bytes('dist/build.json'),'Build metadata changed on repeat');
assert.equal(htmlSha256,sha(bytes('dist/Niika.html')));
console.log('PASS · offline input, CSP and deterministic output',process.platform,process.arch,process.versions.node);
