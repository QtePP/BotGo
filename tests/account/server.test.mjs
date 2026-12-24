import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createDesktopAuth } from '../../server/desktop/auth.mjs';

const random = () => randomBytes(32).toString('base64url');
const hash = (v, format = 'hex') => createHash('sha256').update(v, 'ascii').digest(format);
const client_id = 'paymentgo-uat', origin = 1_900_000_000_000;

function message(method, action, { headers = {}, text = '' } = {}) {
  const req = Readable.from([Buffer.from(text)]);
  req.method = method;
  req.url = '/paymentgo/auth/' + action;
  req.headers = headers;
  req.headersDistinct = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, [v]]));
  return req;
}

function attempt(instanceId = random()) {
  const code_verifier = random(), state = random();
  const params = { client_id, instanceId, state, code_challenge_method: 'S256', code_challenge: hash(code_verifier, 'base64url') };
  return { params, code_verifier };
}

function harness(t, path = ':memory:') {
  const db = new DatabaseSync(path);
  t?.after(() => db.close());
  const h = { db, time: origin, enabled: true, authorized: true };
  const gateway = {
    begin(binding) { h.binding = binding; return { status: 200 }; },
    verifyApproval() { return h.approval; },
    lookup(id) {
      if (h.lookup) return h.lookup(id);
      return { id, displayName: 'Synthetic ' + id, enabled: h.enabled, authorized: h.authorized, private: 'omit' };
    }
  };
  const dispatch = createDesktopAuth({ db, gateway, now: () => h.time });
  h.start = (a, suffix = '') => dispatch(message('GET', 'desktop/start?' + new URLSearchParams(a.params) + suffix));
  h.confirm = (claim = {}) => {
    h.approval = { ...h.binding, authenticated: true, approved: true, accountId: 'a', ...claim };
    return dispatch(message('POST', 'desktop/confirm'));
  };
  h.issue = async (accountId = 'a', instanceId = random()) => {
    const a = attempt(instanceId);
    assert.equal((await h.start(a)).status, 200);
    return ticket(a, await h.confirm({ accountId }));
  };
  h.exchange = (data, text = JSON.stringify(data), type = 'application/json') =>
    dispatch(message('POST', 'desktop/exchange', { headers: { 'content-type': type }, text }));
  h.me = (token, extra) => dispatch(message('GET', 'me', { headers: { authorization: 'Bearer ' + token, ...extra } }));
  h.logout = token => dispatch(message('POST', 'logout', { headers: { authorization: 'Bearer ' + token } }));
  h.signIn = async (id, instanceId) => {
    const response = await h.exchange(await h.issue(id, instanceId));
    assert.equal(response.status, 200);
    return JSON.parse(response.body);
  };
  h.countSessions = () => db.prepare('SELECT count(*) AS n FROM uat_desktop_session').get().n;
  h.consumed = () => db.prepare('SELECT count(*) AS n FROM uat_desktop_grant WHERE consumed_at IS NOT NULL').get().n;
  return h;
}

function ticket(a, response) {
  assert.equal(response.status, 200);
  const { state, instanceId } = a.params;
  const match = /href="paymentgo-uat:\/auth\/callback\?state=([\w-]{43})&amp;nonce=([\w-]{43})"/.exec(response.body);
  assert.ok(match && match[1] === state);
  return { client_id, state, instanceId, nonce: match[2], code_verifier: a.code_verifier };
}

if (!isMainThread) {
  const { path, payload, gate } = workerData;
  const h = harness(null, path);
  try {
    parentPort.postMessage('ready');
    if (Atomics.wait(gate, 0, 0, 15000) === 'timed-out') throw new Error('worker barrier timeout');
    parentPort.postMessage((await h.exchange(payload)).status);
  } finally {
    h.db.close();
  }
} else {
  test('gateway is mandatory and the client cannot select an account, callback or weaker challenge', async t => {
    const h = harness(t);
    assert.throws(() => createDesktopAuth({ db: h.db }), /trusted_gateway_required/);
    const a = attempt();
    for (const change of [{ client_id: 'unknown' }, { accountId: 'a' }, { returnUrl: '/' },
      { code_challenge_method: 'plain' }, { code_challenge: 'invalid' }, { state: a.params.instanceId }]) {
      assert.equal((await h.start({ params: { ...a.params, ...change } })).status, 400);
    }
    assert.equal((await h.start(a, '&state=' + a.params.state)).status, 400);
    assert.equal((await h.start(a)).status, 200);
    assert.equal((await h.start(a)).status, 400);
    assert.equal(h.countSessions(), 0);
  });

  test('approval requires a verified browser transaction, explicit consent and an active entitled subject', async t => {
    const h = harness(t);
    await h.start(attempt());
    for (const invalid of [{ approved: false }, { authenticated: false }, { accountId: ' ' }, { clientId: 'other' },
      { browserKey: random() }, { state: random() }]) {
      assert.equal((await h.confirm(invalid)).status, 400);
    }
    h.enabled = false;
    assert.equal((await h.confirm()).status, 400);
    h.enabled = true;
    h.authorized = false;
    assert.equal((await h.confirm()).status, 400);
    h.authorized = true;
    assert.equal((await h.confirm()).status, 200);
    assert.equal((await h.confirm()).status, 400);
    assert.equal(h.db.prepare('SELECT count(*) AS n FROM uat_desktop_grant').get().n, 1);
    assert.equal(h.countSessions(), 0);
  });

  test('a late browser callback cannot approve after five minutes or authorize a different attempt', async t => {
    const h = harness(t), a = attempt();
    await h.start(a);
    const saved = h.binding;
    await h.start(attempt(a.params.instanceId));
    assert.equal((await h.confirm({ browserKey: saved.browserKey })).status, 400);
    h.time += 300000;
    assert.equal((await h.confirm(saved)).status, 400);
    assert.equal((await h.confirm()).status, 400);
    assert.equal((await h.start(a)).status, 200);
    assert.equal((await h.confirm(saved)).status, 400);
  });

  test('nonce lifetime is exclusive at 60 seconds, capped by the parent attempt and never before issuance', async t => {
    for (const [approvalDelay, exchangeDelay, status] of [[0, -1, 400], [0, 59999, 200], [0, 60000, 400],
      [299999, 0, 200], [299999, 1, 400]]) {
      const h = harness(t), a = attempt();
      await h.start(a);
      h.time += approvalDelay;
      const proof = ticket(a, await h.confirm());
      h.time += exchangeDelay;
      assert.equal((await h.exchange(proof)).status, status);
    }
  });

  test('incorrect proof fields, duplicate keys and client-asserted identity fail without consuming the ticket', async t => {
    const h = harness(t), proof = await h.issue();
    const rejected = { status: 400, type: 'application/json', body: '{"error":"rejected"}' };
    for (const key of Object.keys(proof)) {
      assert.deepEqual(await h.exchange({ ...proof, [key]: random() }), rejected);
      const missing = { ...proof };
      delete missing[key];
      assert.deepEqual(await h.exchange(missing), rejected);
    }
    assert.deepEqual(await h.exchange({ ...proof, code_verifier: proof.nonce }), rejected);
    assert.deepEqual(await h.exchange({ ...proof, code_challenge: hash(proof.code_verifier, 'base64url') }), rejected);
    assert.deepEqual(await h.exchange({ ...proof, id: 'b' }), rejected);
    assert.deepEqual(await h.exchange(proof, '{"state":"bogus",' + JSON.stringify(proof).slice(1)), rejected);
    assert.deepEqual(await h.exchange(proof, JSON.stringify(proof), 'text/plain'), rejected);
    assert.deepEqual(await h.exchange(proof, ' '.repeat(4096)), rejected);
    assert.deepEqual(await h.exchange(proof, ':::::'), rejected);
    assert.equal(h.consumed(), 0);
    assert.equal((await h.exchange(proof)).status, 200);
    assert.deepEqual(await h.exchange(proof), rejected);
    assert.equal(h.countSessions(), 1);
  });

  test('denial on recheck or failure after inserting a session rolls back both writes and never returns a token', async t => {
    const h = harness(t), proof = await h.issue();
    h.authorized = false;
    assert.equal((await h.exchange(proof)).status, 400);
    h.authorized = true;
    h.db.exec(`CREATE TRIGGER issuance_error AFTER INSERT ON uat_desktop_session
      BEGIN SELECT RAISE(FAIL, 'synthetic private diagnostic'); END;`);
    const failure = await h.exchange(proof);
    assert.equal(failure.status, 503);
    assert.equal(failure.body, '{"error":"unavailable"}');
    assert.equal(h.consumed(), 0);
    assert.equal(h.countSessions(), 0);
    h.db.exec('DROP TRIGGER issuance_error');
    assert.equal((await h.exchange(proof)).status, 200);
    assert.equal((await h.exchange(proof)).status, 400);
    assert.equal(h.consumed(), 1);
    assert.equal(h.countSessions(), 1);
  });

  test('only digests of the browser key, state, nonce, verifier and access token survive in SQLite', async t => {
    const h = harness(t), proof = await h.issue();
    const { accessToken } = JSON.parse((await h.exchange(proof)).body);
    const snapshot = JSON.stringify(['attempt', 'grant', 'session'].map(table =>
      h.db.prepare('SELECT * FROM uat_desktop_' + table).all()));
    for (const secret of [h.binding.browserKey, proof.state, proof.nonce, accessToken, proof.code_verifier]) {
      assert.ok(!snapshot.includes(secret));
      assert.ok(snapshot.includes(hash(secret, secret === proof.code_verifier ? 'base64url' : 'hex')));
    }
  });

  test('logout revokes only that token, with independent sessions for the same and different accounts', async t => {
    const h = harness(t), instance = random();
    const a = await h.signIn('a', instance), a2 = await h.signIn('a'), b = await h.signIn('b', instance);
    assert.equal(new Set([a.accessToken, a2.accessToken, b.accessToken]).size, 3);
    assert.equal((await h.me(random())).status, 401);
    assert.equal((await h.logout(a.accessToken)).status, 204);
    assert.equal((await h.logout(a.accessToken)).status, 401);
    assert.equal((await h.me(a.accessToken)).status, 401);
    assert.deepEqual(JSON.parse((await h.me(a2.accessToken, { 'x-user-id': 'b' })).body), { id: 'a', displayName: 'Synthetic a' });
    assert.deepEqual(JSON.parse((await h.me(b.accessToken)).body), { id: 'b', displayName: 'Synthetic b' });
    h.enabled = false;
    assert.equal((await h.me(a2.accessToken)).status, 401);
    h.enabled = true;
    h.time += b.expiresIn * 1000 - 1;
    assert.equal((await h.me(b.accessToken)).status, 200);
    h.time++;
    assert.equal((await h.me(b.accessToken)).status, 401);
    assert.equal((await h.logout(b.accessToken)).status, 401);
  });

  test('disabled, deauthorized or remapped subjects lose all old sessions across restart, then can sign in anew', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'pg-revocation-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    for (const [cause, user] of Object.entries({
      disabled: { id: 'a', enabled: false },
      denied: { id: 'a', authorized: false },
      remapped: { id: 'b', enabled: true, authorized: true, displayName: 'Synthetic b' }
    })) {
      const path = join(dir, cause + '.sqlite');
      const h = harness(null, path);
      let a, a2, b;
      try {
        a = await h.signIn('a');
        a2 = await h.signIn('a');
        b = await h.signIn('b');
        h.lookup = () => user;
        assert.equal((await h.me(a.accessToken)).status, 401);
      } finally {
        h.db.close();
      }
      const restored = harness(null, path);
      try {
        assert.equal((await restored.me(a.accessToken)).status, 401);
        assert.equal((await restored.me(a2.accessToken)).status, 401);
        assert.equal((await restored.me(b.accessToken)).status, 200);
        const fresh = await restored.signIn('a');
        assert.equal((await restored.me(fresh.accessToken)).status, 200);
        assert.equal((await restored.me(a.accessToken)).status, 401);
      } finally {
        restored.db.close();
      }
    }
  });

  test('gateway outages and incomplete records fail closed with 503 and leave existing sessions intact', async t => {
    const h = harness(t), a = await h.signIn('a'), a2 = await h.signIn('a');
    for (const lookup of [
      () => { throw new Error('private gateway diagnostic'); },
      () => null, () => undefined, () => ({}),
      () => ({ id: 'a', enabled: true }),
      () => ({ id: 'a', enabled: true, authorized: true, displayName: '' })
    ]) {
      h.lookup = lookup;
      const result = await h.me(a.accessToken);
      assert.equal(result.status, 503);
      assert.equal(result.body, '{"error":"unavailable"}');
      h.lookup = null;
      assert.equal((await h.me(a.accessToken)).status, 200);
      assert.equal((await h.me(a2.accessToken)).status, 200);
    }
  });

  test('revocation also commits on approval and exchange denial without committing the failed operation', async t => {
    const h = harness(t), first = await h.signIn('a');
    await h.start(attempt());
    h.enabled = false;
    assert.equal((await h.confirm()).status, 400);
    h.enabled = true;
    assert.equal((await h.me(first.accessToken)).status, 401);
    assert.equal((await h.confirm()).status, 200);
    const second = await h.signIn('a'), proof = await h.issue('a');
    h.authorized = false;
    assert.equal((await h.exchange(proof)).status, 400);
    h.authorized = true;
    assert.equal((await h.me(second.accessToken)).status, 401);
    assert.equal(h.consumed(), 2);
    assert.equal(h.countSessions(), 2);
  });

  test('a database failure while revoking cannot acknowledge 401 or leave a partial revocation', async t => {
    const h = harness(t), a = await h.signIn('a'), a2 = await h.signIn('a');
    h.db.exec(`CREATE TRIGGER revocation_error AFTER UPDATE OF revoked_at ON uat_desktop_session
      BEGIN SELECT RAISE(FAIL, 'private storage diagnostic'); END;`);
    h.enabled = false;
    assert.equal((await h.me(a.accessToken)).status, 503);
    assert.equal(h.db.prepare('SELECT count(*) AS n FROM uat_desktop_session WHERE revoked_at IS NOT NULL').get().n, 0);
    h.db.exec('DROP TRIGGER revocation_error');
    assert.equal((await h.me(a.accessToken)).status, 401);
    h.enabled = true;
    assert.equal((await h.me(a2.accessToken)).status, 401);
  });

  test('16 independent SQLite connections compete at one barrier and commit exactly one session', { timeout: 30000 }, async t => {
    const dir = mkdtempSync(join(tmpdir(), 'pg-exchange-')), path = join(dir, 'race.sqlite');
    const h = harness(null, path);
    const workers = [], gate = new Int32Array(new SharedArrayBuffer(4));
    t.after(async () => {
      await Promise.all(workers.map(w => w.terminate()));
      h.db.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const payload = await h.issue();
    for (let i = 0; i < 16; i++) workers.push(new Worker(new URL(import.meta.url), { workerData: { path, payload, gate } }));
    const ready = await Promise.all(workers.map(w => once(w, 'message')));
    assert.ok(ready.every(([message]) => message === 'ready'));
    const results = Promise.all(workers.map(w => once(w, 'message')));
    const exits = Promise.all(workers.map(w => once(w, 'exit')));
    Atomics.store(gate, 0, 1);
    Atomics.notify(gate, 0);
    const statuses = (await results).flat();
    assert.ok((await exits).every(([code]) => code === 0));
    assert.equal(statuses.filter(s => s === 200).length, 1);
    assert.equal(statuses.filter(s => s === 400).length, 15);
    assert.equal(h.countSessions(), 1);
    assert.equal(h.consumed(), 1);
  });
}
