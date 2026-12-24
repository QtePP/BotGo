/** Test process only. No enterprise credentials, desktop runtime dependency or identity selection API. */
import { randomBytes } from 'node:crypto';
import { mkdirSync, lstatSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDesktopAuth, sendDesktopResponse } from '../../server/desktop/auth.mjs';

const path = '/paymentgo/auth/';
const subjects = [
  { id: 'fixture-a', displayName: 'Fixture Alpha' },
  { id: 'fixture-b', displayName: 'Fixture Beta' }
];
const random = () => randomBytes(32).toString('base64url');
const counts = { starts: 0, approved: 0, exchanged: 0, me: 0, loggedOut: 0, oldToken401: 0, distinctUsers: 0, denied: 0 };
const seen = new Set(), pending = new Map();
const probe = random();
let port;
const host = '127.0.0.1';

const gateway = {
  begin({ clientId, state, browserKey, expiresAt }) {
    for (const [key, row] of pending) if (row.expiresAt <= Date.now()) pending.delete(key);
    const proof = random(), subject = subjects[counts.approved % subjects.length];
    pending.set(proof, { clientId, state, expiresAt, subject });
    return {
      status: 200, type: 'text/html',
      cookie: `pg_lab_${proof}=${browserKey}; HttpOnly; SameSite=Strict; Path=${path}desktop/confirm; Max-Age=300`,
      body: `<!doctype html><html lang="zh"><meta charset="utf-8"><title>PaymentGo 测试授权</title>
        <h1>授权本机 PaymentGo</h1><p>仅限隔离测试，合成账号 ${subject.displayName}。</p>
        <form action="${path}desktop/confirm" method="post">
          <input type="hidden" name="proof" value="${proof}">
          <button id="approve" type="submit">确认授权</button>
        </form></html>`
    };
  },
  async verifyApproval(req) {
    const origin = req.headers.origin, site = req.headers['sec-fetch-site'];
    if ((site && site !== 'same-origin') || (origin && origin !== `http://${host}:${port}`
        && !(origin === 'null' && site === 'same-origin'))) return;
    if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return;
    let body = '';
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      body += chunk.toString('utf8');
      if (body.length > 128) { req.resume(); return; }
    }
    const proof = /^proof=([A-Za-z0-9_-]{43})$/.exec(body)?.[1];
    const row = pending.get(proof);
    if (!row || row.expiresAt <= Date.now()) return;
    const name = `pg_lab_${proof}=`;
    const cookies = (req.headers.cookie ?? '').split(/;\s*/).filter(c => c.startsWith(name));
    if (cookies.length !== 1) return;
    pending.delete(proof);
    return {
      clientId: row.clientId, state: row.state, browserKey: cookies[0].slice(name.length),
      authenticated: true, approved: true, accountId: row.subject.id
    };
  },
  lookup(id) {
    const subject = subjects.find(s => s.id === id);
    return subject && { ...subject, enabled: true, authorized: true };
  }
};

function recheck(authorization) {
  return new Promise(resolve => {
    const req = request({
      host, port, path: path + 'me', agent: false, timeout: 3000,
      headers: { authorization, 'x-fixture-probe': probe }
    }, res => {
      res.resume();
      resolve(res.statusCode === 401);
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
    req.end();
  });
}

function run(dir) {
  if (!dir || process.argv.length !== 3) throw new Error('scratch_directory_required');
  try { mkdirSync(dir, { mode: 0o700 }); } catch (error) {
    if (error.code !== 'EEXIST' || !lstatSync(dir).isDirectory() || readdirSync(dir).length !== 0) throw error;
  }
  function save() {
    const tmp = join(dir, '.counts.tmp');
    writeFileSync(tmp, JSON.stringify(counts) + '\n', { flag: 'wx', mode: 0o600 });
    renameSync(tmp, join(dir, 'counts.json'));
  }
  save();
  const db = new DatabaseSync(':memory:');
  const dispatch = createDesktopAuth({ db, gateway });
  const server = createServer(async (req, res) => {
    try {
      const response = req.headers.host === `${host}:${port}` ? await dispatch(req) : { status: 400 };
      if (req.url.startsWith(path) && req.headers['x-fixture-probe'] !== probe) {
        if (response.status >= 400) counts.denied++;
        else if (req.url.startsWith(path + 'desktop/start?')) counts.starts++;
        else if (req.url === path + 'desktop/confirm') counts.approved++;
        else if (req.url === path + 'desktop/exchange') counts.exchanged++;
        else if (req.url === path + 'me') {
          counts.me++;
          seen.add(JSON.parse(response.body).id);
          counts.distinctUsers = seen.size;
        } else if (req.url === path + 'logout') {
          counts.loggedOut++;
          if (await recheck(req.headers.authorization)) counts.oldToken401++;
        }
        save();
      }
      sendDesktopResponse(res, response);
    } catch {
      res.destroy();
      stop(1);
    }
  });
  let stopping = false;
  function stop(code = 0) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    process.stdin.destroy();
    server.close(() => db.close());
    server.closeAllConnections();
  }
  server.on('error', () => stop(1));
  server.listen(0, host, () => {
    port = server.address().port;
    process.stdout.write(JSON.stringify({ type: 'ready', port }) + '\n');
    let line = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => {
      line += chunk;
      if (line.trim() === 'stop') stop();
      else if (line.length > 32) stop(1);
    });
    process.stdin.on('end', () => stop());
  });
}

try { run(process.argv[2]); } catch {
  process.stderr.write('Fixture setup failed. Supply a new empty directory.\n');
  process.exitCode = 1;
}
