import assert from 'node:assert/strict'
import { mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { apply } from '../runtime/plugins/desk/index.js'
import { latestPipeline } from '../runtime/rehearsal/pipeline.mjs'

const name = 'paymentgo_portal_native_read'
const project = 'demo-project'
const callId = 'pg-synthetic-user'
const privateText = 'https://private.invalid/body?token=hidden'

// Dispatch only the registered DSH observer and owner route. No listener, browser, or host process.
function monitor(t) {
  const root = mkdtempDisposableSync(join(tmpdir(), 'pg-native-trace-'))
  const host = '127.0.0.1:22001'
  let close, append, handler
  function open() {
    const env = { PG_REVIEW_ROOT: root.path, DSH_HOME: join(root.path, 'dsh') }
    const old = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
    try {
      Object.assign(process.env, env)
      apply({
        effect(fn) { const dispose = fn(); if (dispose) close = dispose },
        on(type, fn) { if (type === 'session/event') append = fn },
        webServer: {
          getOrigin: () => 'http://' + host,
          register(route) {
            if (route.path !== '/api/paymentgo/trace') return
            assert.equal(route.auth, 'required')
            handler = route.handler
          },
        },
      })
    } finally {
      for (const [key, value] of Object.entries(old)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    }
  }
  t.after(() => { close?.(); root.remove() })
  open()
  return {
    send(id, ...events) {
      for (const event of events) append({ id }, event)
    },
    reopen() { close(); open() },
    database(fn) {
      const db = new DatabaseSync(join(root.path, 'workbench.sqlite'))
      try { db.exec('PRAGMA foreign_keys=ON'); return fn(db) } finally { db.close() }
    },
    async trace(id, principal = 'owner') {
      const url = '/api/paymentgo/trace' + (id ? '?session=' + encodeURIComponent(id) : '')
      const request = { method: 'GET', url, headers: { host, 'x-pg-local': '1' } }
      let code, body
      await handler(request, { writeHead(n) { code = n }, end(text) { body = JSON.parse(text) } }, { principal: { kind: principal } })
      assert.equal(code, principal === 'owner' ? 200 : 403)
      if (code === 403) return body
      assert.equal(body.diagnostic, '')
      assert.ok(!JSON.stringify(body).includes(privateText))
      return body.trace
    },
  }
}

function events(source = 'active', mode = 'native', issueId = 'PG-252') {
  const turn = 7, step = 9
  const pipeline = latestPipeline({ issueId, project })
  const meta = source === 'fixture-api' ? { ...pipeline, source, requestId: callId } : {
    issueId, project, source, pipelineId: pipeline.pipelineId, status: pipeline.status,
    requestId: callId, instanceId: 'a'.repeat(32), marker: 'b'.repeat(32),
  }
  const start = { type: 'turn/start', seq: 30, time: 1, data: { turn } }
  const enter = { type: 'step/start', seq: 31, time: 2, data: { turn, step } }
  const call = { type: 'tool/call', seq: 32, time: 3, data: {
    turn, step, name, callId, arguments: JSON.stringify({ issueId, mode }),
  } }
  const message = {
    role: 'tool', id: 'synthetic-result', toolCallId: callId, source: { kind: 'tool', callId }, isError: false,
    content: [{ type: 'text', text: JSON.stringify(meta) }],
  }
  const result = { type: 'tool/result', seq: 34, time: 5, surfaceOp: 'append', sourceEventSeqs: [call.seq],
    data: { turn, step, meta, message } }
  return { start, enter, call, result, meta, message }
}

function noProof(rows) {
  assert.ok(rows.every(row => !Object.hasOwn(row, 'nativeProof') && !Object.hasOwn(row, 'proof')))
}

test('live session results retain the DSH turn and a distinct local receipt for each page and fixture read', async t => {
  const board = monitor(t)
  const receipts = new Set()
  for (const [source, mode, issueId] of [
    ['active', 'native', 'PG-251'], ['retained', 'latest', 'PG-252'], ['active', 'latest', 'PG-253'],
    ...['PG-251', 'PG-252', 'PG-253'].map(issue => ['fixture-api', 'latest', issue]),
  ]) {
    const session = 'session-' + receipts.size
    const { start, enter, call, result, meta } = events(source, mode, issueId)
    board.send(session, start, enter, call)
    noProof(await board.trace(session))
    board.send(session, result, { type: 'turn/end', seq: 35, time: 6, data: { turn: 7, reason: { kind: 'completed' } } })
    const rows = await board.trace(session)
    const [row] = rows.filter(row => row.type === 'tool/result')
    assert.equal(row.tool, name)
    assert.equal(row.session, session)
    assert.equal(row.correlation, callId)
    assert.equal(row.status, 'returned')
    const { localReceiptId, ...proof } = row.nativeProof
    assert.match(localReceiptId, /^PG-N-[a-f0-9]{64}$/)
    assert.deepEqual(proof, { ...meta, mode, turnId: start.data.turn, callSeq: call.seq })
    receipts.add(localReceiptId)
    noProof(rows.filter(other => other !== row))
    board.reopen()
    assert.deepEqual(await board.trace(session), rows)
  }
  assert.equal(receipts.size, 6)
  noProof(await board.trace())
  assert.deepEqual(await board.trace('session-0', 'guest'), { error: 'owner-only' })
})

test('the same call id in different live sessions cannot authorize another session or an earlier turn', async t => {
  const board = monitor(t)
  const { start, enter, call, result } = events()
  board.send('a', start, enter, call)
  board.send('b', start, enter, result)
  noProof(await board.trace('b'))
  board.send('b', { ...call, seq: 35 }, { ...result, seq: 36, sourceEventSeqs: [35] })
  noProof(await board.trace('b'))
  board.send('a', result, { ...result, seq: 35 })
  const [duplicate, first] = await board.trace('a')
  assert.ok(first.nativeProof)
  noProof([duplicate])
  board.send('c', start, enter, call, result)
  assert.notEqual((await board.trace('c'))[0].nativeProof.localReceiptId, first.nativeProof.localReceiptId)
  board.send('d', start, enter, call)
  board.reopen()
  board.send('d', result)
  noProof(await board.trace('d'))
  const middle = data => ({ seq: 33, time: 4, ...data })
  for (const [index, event] of [
    { ...call, seq: 33 }, { ...call, seq: 31 }, { ...call, seq: 29 },
    middle({ type: 'turn/start', data: { turn: 8 } }), middle({ type: 'turn/end', data: { turn: 7 } }),
    middle({ type: 'step/end', data: { turn: 7, step: 9 } }), middle({ type: 'agent/error', data: {} }),
    { ...result, seq: 33, data: { ...result.data, message: { ...result.data.message, isError: true } } },
  ].entries()) {
    const session = 'bad-' + index
    board.send(session, start, enter, call, event, result)
    noProof(await board.trace(session))
  }
  board.send('no-start', call, result)
  noProof(await board.trace('no-start'))
  board.send('pruned', start, enter, call)
  board.database(db => db.prepare('DELETE FROM trace WHERE session=? AND seq=?').run('pruned', start.seq))
  board.send('pruned', result)
  noProof(await board.trace('pruned'))
})

test('a malformed call, mismatched source, error, or changed JSON body cannot issue a receipt', async t => {
  const board = monitor(t)
  for (const [index, mutate] of [
    e => e.start.data.turn = 6,
    e => e.enter.data.step = 8,
    e => e.enter.data.turn = 6,
    e => e.call.data.turn = 6,
    e => e.call.data.step = 10,
    e => e.call.data.name = 'other-tool',
    e => e.call.data.callId = 'pg-other',
    e => e.call.data.sessionId = 'other',
    e => e.call.data.arguments = '{',
    e => e.call.data.arguments = { issueId: 'PG-252', mode: 'native' },
    e => e.call.data.arguments = '{"issueId":"PG-251","mode":"native"}',
    e => e.call.data.arguments = '{"issueId":"PG-252","mode":"write"}',
    e => e.call.data.arguments = '{"issueId":"PG-252","mode":"native","mode":"native"}',
    e => e.call.data.arguments = JSON.stringify({ issueId: 'PG-252', mode: 'native', url: privateText }),
    e => e.result.seq = 29,
    e => e.result.data.turn = 6,
    e => e.result.data.step = 8,
    e => e.result.data.error = { code: 'denied' },
    e => e.result.surfaceOp = { op: 'replace', startSeq: 30, endSeq: 31 },
    e => e.result.sourceEventSeqs = [31],
    e => e.result.sourceEventSeqs.push(31),
    e => delete e.result.sourceEventSeqs,
    e => e.message.source.kind = 'model',
    e => e.message.source.callId = 'pg-other',
    e => e.message.source.url = privateText,
    e => e.message.toolCallId = 'pg-other',
    e => e.message.role = 'assistant',
    e => e.message.error = { code: 'denied' },
    e => e.message.id = '',
    e => e.message.isError = true,
    e => delete e.message.isError,
    e => e.message.content[0].type = 'reasoning',
    e => e.message.content.push({ type: 'text', text: privateText }),
    e => e.message.content[0].text = JSON.stringify({ ...e.meta, status: 'success' }),
    e => e.message.content[0].text = privateText,
    e => delete e.result.data.meta,
    e => {
      e.meta.requestId = e.call.data.callId = e.message.source.callId = e.message.toolCallId = privateText
      e.message.content[0].text = JSON.stringify(e.meta)
    },
  ].entries()) {
    const session = 'bad-' + index
    const e = events()
    mutate(e)
    board.send(session, e.start, e.enter, e.call, e.result)
    noProof(await board.trace(session))
  }
  board.database(db => {
    for (const table of ['trace', 'native_proof']) {
      assert.ok(!JSON.stringify(db.prepare('SELECT * FROM ' + table).all()).includes(privateText))
    }
  })
})

test('only the public page fields and exact latest fixture evidence survive even with matching JSON', async t => {
  const board = monitor(t)
  const cases = [
    ['active', 'native', [
      { source: 'hidden' }, { project: 'other' }, { issueId: 'PG-251' }, { requestId: 'pg-other' },
      { pipelineId: 'DEMO-01' }, { pipelineId: ['DEMO-123'] }, { status: 'passing' },
      { instanceId: 'X'.repeat(32) }, { marker: '0'.repeat(33) }, { marker: undefined },
      { url: privateText }, { cookie: privateText }, { note: privateText }, { repository: 'game-card' },
    ]],
    ['fixture-api', 'native', [{}]],
    ['fixture-api', 'latest', [
      { repository: 'other' }, { startedAt: '2026-12-23T09:21:00.000Z' }, { evidenceId: 'EVID-25201' },
      { failureReason: privateText }, { status: 'success' }, { project: 'other' }, { issueId: 'PG-251' },
      { requestId: 'pg-other' }, { instanceId: '0'.repeat(32) }, { url: privateText },
    ]],
  ]
  let index = 0
  for (const [source, mode, patches] of cases) {
    for (const patch of patches) {
      const session = 'bad-' + index++
      const { start, enter, call, result, message, meta } = events(source, mode)
      Object.assign(meta, patch)
      message.content[0].text = JSON.stringify(meta)
      board.send(session, start, enter, call, result)
      noProof(await board.trace(session))
    }
  }
  const { start, enter, call, result } = events()
  board.send('stored', start, enter, call, result)
  const { nativeProof } = (await board.trace('stored'))[0]
  assert.ok(nativeProof)
  for (const value of ['{', 'null', JSON.stringify({ ...nativeProof, url: privateText }),
    JSON.stringify({ ...nativeProof, requestId: 'pg-other' }), JSON.stringify({ ...nativeProof, callSeq: result.seq })]) {
    board.database(db => db.prepare('UPDATE native_proof SET proof=?').run(value))
    noProof(await board.trace('stored'))
  }
})

test('deleting any cited trace row cascades to the proof and leaves legacy portal records intact', async t => {
  const board = monitor(t)
  const { start, enter, call, result } = events()
  const old = { portalId: 'issues', issueId: 'PG-252', revision: 3, tabId: '7' }
  board.send('original', start, enter, { ...call, data: { ...call.data, name: 'paymentgo_portal' } },
    { ...result, data: { ...result.data, meta: old } })
  const legacy = (await board.trace('original'))[0]
  for (const key of Object.keys(old)) assert.equal(legacy[key], old[key])
  noProof([legacy])
  for (const seq of [start.seq, call.seq, result.seq]) {
    const session = 'purge-' + seq
    board.send(session, start, enter, call, result)
    assert.ok((await board.trace(session))[0].nativeProof)
    board.database(db => {
      db.prepare('DELETE FROM trace WHERE session=? AND seq=?').run(session, seq)
      assert.equal(db.prepare('SELECT count(*) AS n FROM native_proof').get().n, 0)
    })
    noProof(await board.trace(session))
  }
  assert.deepEqual((await board.trace('original'))[0], legacy)
})
