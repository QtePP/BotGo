/** 3-state team mailbox (`queued` -> `delivered` -> `acked`) with idempotent
 * `deliveryKey` deduplication persisted inside BotGo's single SQLite ledger. */
import { randomUUID } from 'node:crypto'
import { checkId, problem } from '../store.mjs'

const STATES = new Set(['queued', 'delivered', 'acked'])

function cleanText(value, field, max = 160) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw problem(`无效的 ${field}`, 400)
  }
  return value.trim()
}

export function createMailbox({ ledger, onEvent } = {}) {
  if (!ledger?.db) throw problem('需要有效的账本实例', 500)
  const db = ledger.db

  function emit(type, message) {
    const ev = {
      type,
      id: message.id,
      deliveryKey: message.deliveryKey,
      from: message.from,
      to: message.to,
      topic: message.topic,
      taskId: message.taskId,
      state: message.state,
      at: message.updatedAt,
    }
    ledger.recordStreamEvent('mailbox', message.id, type, ev)
    if (typeof onEvent === 'function') {
      try { onEvent(type, message, ev) } catch {}
    }
  }

  function findRow(idOrKey) {
    if (typeof idOrKey !== 'string' || !idOrKey.trim()) throw problem('缺少消息标识', 400)
    const ref = idOrKey.trim()
    const row = db.prepare('SELECT body FROM botgo_mailbox WHERE id=? OR delivery_key=?').get(ref, ref)
    return row ? JSON.parse(row.body) : null
  }

  function send({ from, to, topic = 'message', payload = {}, deliveryKey, taskId = null } = {}) {
    checkId(from)
    checkId(to)
    const key = checkId(deliveryKey)
    const cleanTopic = cleanText(topic, 'topic', 120)
    if (taskId != null) checkId(taskId)
    if (payload != null && (typeof payload !== 'object' || Array.isArray(payload))) {
      throw problem('消息负载必须是对象', 400)
    }

    const existing = findRow(key)
    if (existing) {
      return { duplicate: true, message: existing }
    }

    const now = Date.now()
    const message = {
      id: 'mb-' + randomUUID().slice(0, 12),
      deliveryKey: key,
      from,
      to,
      topic: cleanTopic,
      taskId: taskId ?? null,
      state: 'queued',
      payload: payload ?? {},
      receipt: {
        state: 'queued',
        queuedAt: now,
        deliveredAt: null,
        ackedAt: null,
        deliveredBy: null,
        ackedBy: null,
        note: null,
      },
      createdAt: now,
      updatedAt: now,
    }

    db.exec('BEGIN IMMEDIATE')
    try {
      const race = db.prepare('SELECT body FROM botgo_mailbox WHERE delivery_key=?').get(key)
      if (race) {
        db.exec('COMMIT')
        return { duplicate: true, message: JSON.parse(race.body) }
      }
      db.prepare('INSERT INTO botgo_mailbox(id,delivery_key,created,updated,body) VALUES(?,?,?,?,?)')
        .run(message.id, message.deliveryKey, now, now, JSON.stringify(message))
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }

    emit('team.mailbox.queued', message)
    return { duplicate: false, message }
  }

  function deliver(idOrKey, { recipient } = {}) {
    if (recipient != null) checkId(recipient)
    const msg = findRow(idOrKey)
    if (!msg) throw problem('找不到该信箱消息', 404)
    if (recipient && recipient !== msg.to) throw problem('收件人不匹配', 403)
    if (msg.state === 'delivered' || msg.state === 'acked') {
      return { duplicate: true, message: msg }
    }

    const now = Date.now()
    const next = {
      ...msg,
      state: 'delivered',
      updatedAt: now,
      receipt: {
        ...msg.receipt,
        state: 'delivered',
        deliveredAt: now,
        deliveredBy: recipient ?? msg.to,
      },
    }
    db.prepare('UPDATE botgo_mailbox SET updated=?, body=? WHERE id=?')
      .run(now, JSON.stringify(next), msg.id)
    emit('team.mailbox.delivered', next)
    return { duplicate: false, message: next }
  }

  function ack(idOrKey, { recipient, note = null } = {}) {
    if (recipient != null) checkId(recipient)
    if (note != null && (typeof note !== 'string' || note.length > 240)) {
      throw problem('回执备注过长', 400)
    }
    const msg = findRow(idOrKey)
    if (!msg) throw problem('找不到该信箱消息', 404)
    if (recipient && recipient !== msg.to) throw problem('收件人不匹配', 403)
    if (msg.state === 'acked') {
      return { duplicate: true, message: msg }
    }
    if (msg.state !== 'delivered') {
      throw problem('消息尚未投递，无法确认回执', 409)
    }

    const now = Date.now()
    const next = {
      ...msg,
      state: 'acked',
      updatedAt: now,
      receipt: {
        ...msg.receipt,
        state: 'acked',
        ackedAt: now,
        ackedBy: recipient ?? msg.to,
        note: note ? note.trim() : null,
      },
    }
    db.prepare('UPDATE botgo_mailbox SET updated=?, body=? WHERE id=?')
      .run(now, JSON.stringify(next), msg.id)
    emit('team.mailbox.acked', next)
    return { duplicate: false, message: next }
  }

  function get(idOrKey) {
    return findRow(idOrKey)
  }

  function list({ to, from, state, taskId } = {}) {
    if (state != null && !STATES.has(state)) throw problem('无效的信箱状态', 400)
    const rows = db.prepare('SELECT body FROM botgo_mailbox ORDER BY created DESC, rowid DESC').all()
    const items = rows.map(r => JSON.parse(r.body))
    return items.filter(m =>
      (!to || m.to === to)
      && (!from || m.from === from)
      && (!state || m.state === state)
      && (!taskId || m.taskId === taskId))
  }

  return Object.freeze({ send, deliver, ack, get, list })
}
