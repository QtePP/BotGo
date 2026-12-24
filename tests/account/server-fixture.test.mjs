import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('server-fixture.mjs', import.meta.url));
const random = () => randomBytes(32).toString('base64url');
const root = '/paymentgo/auth/';

test('isolated browser form, two synthetic accounts, bearer revocation and counts-only evidence', { timeout: 20000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-fixture-'));
  const child = spawn(process.execPath, [fixture, dir], { stdio: 'pipe' });
  const done = once(child, 'close');
  const lines = createInterface({ input: child.stdout });
  const output = [];
  lines.on('line', line => output.push(line));
  t.after(async () => {
    if (child.exitCode === null) child.kill();
    await done;
    rmSync(dir, { recursive: true, force: true });
  });
  const first = await Promise.race([once(lines, 'line'), done]);
  assert.equal(typeof first[0], 'string', 'the fixture must be able to listen on IPv4 loopback');
  const { port } = JSON.parse(first[0]);
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
  function call(method, path, headers = {}, body = '') {
    return new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, method, path, headers, agent: false }, res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.end(body);
    });
  }

  assert.equal((await call('GET', '/favicon.ico')).status, 404);
  const instanceId = random();
  let denied = 0, firstToken;
  for (const [id, displayName] of [['fixture-a', 'Fixture Alpha'], ['fixture-b', 'Fixture Beta']]) {
    const code_verifier = random(), state = random();
    const code_challenge = createHash('sha256').update(code_verifier).digest('base64url');
    const shared = { client_id: 'paymentgo-uat', instanceId, state };
    const start = root + 'desktop/start?' + new URLSearchParams({ ...shared, code_challenge_method: 'S256', code_challenge });
    const page = await call('GET', start);
    assert.equal(page.status, 200);
    assert.ok(page.body.includes(displayName) && page.body.includes('id="approve"'));
    assert.equal(page.headers['cache-control'], 'no-store');
    assert.equal(page.headers['referrer-policy'], 'no-referrer');
    assert.ok(page.headers['content-security-policy'].includes("frame-ancestors 'none'"));
    const cookie = page.headers['set-cookie'][0].split(';')[0];
    const action = /<form action="([^"]+)" method="post">/.exec(page.body)?.[1];
    const proof = /name="proof" value="([A-Za-z0-9_-]{43})"/.exec(page.body)?.[1];
    assert.equal(action, root + 'desktop/confirm');
    assert.ok(proof);
    const form = { 'content-type': 'application/x-www-form-urlencoded', origin: 'null', 'sec-fetch-site': 'same-origin' };
    for (const [headers, suffix] of [[form, ''], [{ ...form, cookie, origin: 'https://wrong.invalid' }, ''],
      [{ ...form, cookie }, '&id=other']]) {
      assert.equal((await call('POST', action, headers, 'proof=' + proof + suffix)).status, 400);
      denied++;
    }
    const complete = await call('POST', action, { ...form, cookie }, 'proof=' + proof);
    assert.equal(complete.status, 200);
    assert.equal(complete.headers['cache-control'], 'no-store');
    assert.equal(complete.headers['referrer-policy'], 'no-referrer');
    const href = /<a id="complete" href="([^"]+)"/.exec(complete.body)?.[1]?.replaceAll('&amp;', '&');
    const pair = /^paymentgo-uat:\/auth\/callback\?state=([A-Za-z0-9_-]{43})&nonce=([A-Za-z0-9_-]{43})$/.exec(href);
    assert.ok(pair && pair[1] === state);
    const response = await call('POST', root + 'desktop/exchange', { 'content-type': 'application/json; charset=utf-8' },
      JSON.stringify({ ...shared, nonce: pair[2], code_verifier }));
    assert.equal(response.status, 200);
    const { accessToken, expiresIn } = JSON.parse(response.body);
    assert.ok(accessToken.length === 43 && expiresIn > 0);
    assert.equal(response.headers['cache-control'], 'no-store');
    const auth = { authorization: 'Bearer ' + accessToken };
    const me = await call('GET', root + 'me', auth);
    assert.equal(me.status, 200);
    assert.deepEqual(JSON.parse(me.body), { id, displayName });
    if (firstToken) {
      const stale = await call('GET', root + 'me', { authorization: 'Bearer ' + firstToken });
      assert.equal(stale.status, 401);
      assert.equal(stale.headers['cache-control'], 'no-store');
      denied++;
    } else firstToken = accessToken;
    assert.equal((await call('POST', root + 'logout', auth)).status, 204);
  }
  child.stdin.write('stop');
  assert.deepEqual(await done, [0, null]);
  assert.deepEqual(output, [JSON.stringify({ type: 'ready', port })]);
  assert.deepEqual(readdirSync(dir), ['counts.json']);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'counts.json'), 'utf8')), {
    starts: 2, approved: 2, exchanged: 2, me: 2, loggedOut: 2, oldToken401: 2, distinctUsers: 2, denied
  });
});
