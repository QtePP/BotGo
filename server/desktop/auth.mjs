/** PaymentGo UAT desktop protocol. The host supplies an authenticated gateway and a dedicated SQLite connection. */
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const sql = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const schema = sql('sqlite.sql') + sql('uat-reference.sql');
const consume = sql('consume.sql');
const clientId = 'paymentgo-uat';
const root = '/paymentgo/auth/';
const attemptMs = 300_000, ticketMs = 60_000, sessionSeconds = 900;
const fresh = () => randomBytes(32).toString('base64url');
const digest = (s, encoding = 'hex') => createHash('sha256').update(s, 'ascii').digest(encoding);
const valid = s => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s)
  && Buffer.from(s, 'base64url').toString('base64url') === s;
const label = s => typeof s === 'string' && s.length <= 256 && s.trim() && !/[\x00-\x1f\x7f]/.test(s);
const exact = (o, keys) => o && typeof o === 'object' && Object.keys(o).length === keys.length
  && keys.every(k => Object.hasOwn(o, k));
const json = (status, data) => ({ status, type: 'application/json', body: JSON.stringify(data) });
const html = body => ({ status: 200, type: 'text/html', body });
class Rejected extends Error {
  constructor(status = 400) { super('rejected'); this.status = status; }
}
class AccessRevoked extends Rejected {
  constructor(id, status) { super(status); this.id = id; }
}

async function exchangeFields(req) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type'] ?? ''))
    throw new Rejected();
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 2048) { req.resume(); throw new Rejected(); }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  // Exactly five scalar fields. Neither their names nor allowed values contain a colon.
  if (text.split(':').length !== 6) throw new Rejected();
  let data;
  try { data = JSON.parse(text); } catch { throw new Rejected(); }
  if (!exact(data, ['client_id', 'instanceId', 'state', 'nonce', 'code_verifier'])
      || data.client_id !== clientId || ![data.instanceId, data.state, data.nonce, data.code_verifier].every(valid))
    throw new Rejected();
  return data;
}

function bearer(req) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!valid(token) || req.headersDistinct.authorization.length !== 1) throw new Rejected(401);
  return digest(token);
}

/** Create a request dispatcher. Only the trusted gateway may authenticate and confirm a subject.
 * The caller owns the dedicated DatabaseSync connection and closes it after draining requests.
 */
export function createDesktopAuth({ db, gateway, now = Date.now }) {
  if (['begin', 'verifyApproval', 'lookup'].some(k => typeof gateway?.[k] !== 'function'))
    throw new TypeError('trusted_gateway_required');
  db.exec('PRAGMA busy_timeout=15000');
  db.exec(schema);
  db.function('clock_timestamp', () => now());
  const take = db.prepare(consume);

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  }

  function checkedTransaction(work) {
    const result = transaction(() => {
      db.exec('SAVEPOINT pending_request');
      try { return work(); } catch (error) {
        if (!(error instanceof AccessRevoked)) throw error;
        // Undo only this request's approval or consumption. Commit revocation before reporting denial.
        db.exec('ROLLBACK TO pending_request');
        db.prepare(`UPDATE uat_desktop_session SET revoked_at = clock_timestamp()
          WHERE account_id = ? AND revoked_at IS NULL`).run(error.id);
        return error;
      }
    });
    if (result instanceof AccessRevoked) throw result;
    return result;
  }

  function account(id, status) {
    const user = gateway.lookup(id, clientId);
    if (!label(user?.id)) throw new Error('lookup_unavailable');
    if (user.id !== id || user.enabled === false || user.authorized === false) throw new AccessRevoked(id, status);
    if (user.enabled !== true || user.authorized !== true || !label(user.displayName))
      throw new Error('lookup_unavailable');
    return { id, displayName: user.displayName };
  }

  async function start(req, query) {
    const params = new URLSearchParams(query);
    const fields = Object.fromEntries(params);
    const { state, instanceId, code_challenge: challenge } = fields;
    if (params.size !== 5 || !exact(fields, ['client_id', 'state', 'instanceId', 'code_challenge_method', 'code_challenge'])
        || fields.client_id !== clientId || fields.code_challenge_method !== 'S256'
        || ![state, instanceId, challenge].every(valid) || new Set([state, instanceId, challenge]).size !== 3)
      throw new Rejected();
    const browserKey = fresh();
    const expiresAt = transaction(() => {
      const t = now();
      db.prepare('DELETE FROM uat_desktop_attempt WHERE expires_at <= ?').run(t);
      db.prepare('DELETE FROM uat_desktop_grant WHERE expires_at <= ?').run(t);
      db.prepare('DELETE FROM uat_desktop_session WHERE expires_at <= ?').run(t);
      const inserted = db.prepare(`INSERT INTO uat_desktop_attempt
        (state_digest, browser_digest, instance_id, code_challenge, started_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(state_digest) DO NOTHING`)
        .run(digest(state), digest(browserKey), instanceId, challenge, t, t + attemptMs);
      if (inserted.changes !== 1) throw new Rejected();
      return t + attemptMs;
    });
    return gateway.begin({ clientId, state, browserKey, expiresAt }, req);
  }

  async function confirm(req) {
    const claim = await gateway.verifyApproval(req);
    if (!claim || claim.authenticated !== true || claim.approved !== true || claim.clientId !== clientId
        || !label(claim.accountId) || !valid(claim.browserKey) || !valid(claim.state)) throw new Rejected();
    const { state, accountId, browserKey } = claim;
    const nonce = fresh();
    checkedTransaction(() => {
      const t = now(), key = digest(state);
      const pending = db.prepare(`UPDATE uat_desktop_attempt SET approved_at = ?
        WHERE state_digest = ? AND browser_digest = ? AND approved_at IS NULL
          AND started_at <= ? AND expires_at > ? RETURNING instance_id, code_challenge, expires_at`)
        .get(t, key, digest(browserKey), t, t);
      if (!pending) throw new Rejected();
      account(accountId, 400);
      db.prepare(`INSERT INTO uat_desktop_grant
        (state_digest, nonce_digest, client_id, instance_id, code_challenge, account_id, issued_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(key, digest(nonce), clientId, pending.instance_id, pending.code_challenge,
          accountId, t, Math.min(pending.expires_at, t + ticketMs));
    });
    return html(`<!doctype html><html lang="zh"><meta charset="utf-8"><title>PaymentGo</title>
      <a id="complete" href="paymentgo-uat:/auth/callback?state=${state}&amp;nonce=${nonce}">返回 PaymentGo</a></html>`);
  }

  function exchange(data) {
    return checkedTransaction(() => {
      const match = take.get({
        stateDigest: digest(data.state), nonceDigest: digest(data.nonce), clientId,
        instanceId: data.instanceId, challengeFromVerifier: digest(data.code_verifier, 'base64url')
      });
      if (!match) throw new Rejected();
      account(match.account_id, 400);
      const accessToken = fresh(), t = now();
      db.prepare(`INSERT INTO uat_desktop_session (token_digest, account_id, issued_at, expires_at)
        VALUES (?, ?, ?, ?)`).run(digest(accessToken), match.account_id, t, t + sessionSeconds * 1000);
      return json(200, { accessToken, expiresIn: sessionSeconds });
    });
  }

  function me(req) {
    const token = bearer(req);
    return checkedTransaction(() => {
      const row = db.prepare(`SELECT account_id FROM uat_desktop_session
        WHERE token_digest = ? AND revoked_at IS NULL AND issued_at <= clock_timestamp() AND expires_at > clock_timestamp()`)
        .get(token);
      if (!row) throw new Rejected(401);
      return json(200, account(row.account_id, 401));
    });
  }

  function logout(req) {
    const result = db.prepare(`UPDATE uat_desktop_session SET revoked_at = clock_timestamp()
      WHERE token_digest = ? AND revoked_at IS NULL AND issued_at <= clock_timestamp() AND expires_at > clock_timestamp()`)
      .run(bearer(req));
    if (result.changes !== 1) throw new Rejected(401);
    return { status: 204 };
  }

  return async function dispatch(req) {
    try {
      if (req.method === 'GET' && req.url.startsWith(root + 'desktop/start?') && !req.url.includes('#'))
        return await start(req, req.url.slice(req.url.indexOf('?') + 1));
      if (req.method === 'POST' && req.url === root + 'desktop/confirm') return await confirm(req);
      if (req.method === 'POST' && req.url === root + 'desktop/exchange') return exchange(await exchangeFields(req));
      if (req.method === 'GET' && req.url === root + 'me') return me(req);
      if (req.method === 'POST' && req.url === root + 'logout') return logout(req);
      throw new Rejected(404);
    } catch (error) {
      const status = error instanceof Rejected ? error.status : 503;
      return json(status, { error: status === 503 ? 'unavailable' : 'rejected' });
    }
  };
}

/** Write a dispatcher response. Never log the request, redirect, body, cookie or authorization header. */
export function sendDesktopResponse(res, response) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (response.cookie) res.setHeader('Set-Cookie', response.cookie);
  if (response.location) res.setHeader('Location', response.location);
  if (response.type) res.setHeader('Content-Type', response.type + '; charset=utf-8');
  res.writeHead(response.status);
  res.end(response.body);
}
