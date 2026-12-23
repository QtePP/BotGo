/** Per-test SQLite fixture. No existing profile, account or Session is opened. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

export function isolatedBoard(t) {
  const root = mkdtempSync(join(realpathSync.native(fileURLToPath(new URL('.', import.meta.url))), 'rehearsal-db-'))
  const home = join(root, 'dsh')
  const file = join(root, 'workbench.sqlite')
  const previous = { PG_REVIEW_ROOT: process.env.PG_REVIEW_ROOT, DSH_HOME: process.env.DSH_HOME }
  let db
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    if (db?.isOpen) db.close()
    rmSync(root, { recursive: true })
  })
  mkdirSync(home)
  process.env.PG_REVIEW_ROOT = root
  process.env.DSH_HOME = home
  return {
    root, home, file,
    open() {
      db = new DatabaseSync(file)
      db.exec('PRAGMA journal_mode=WAL; CREATE TABLE workspace(id INTEGER PRIMARY KEY, rev INTEGER NOT NULL, body TEXT); INSERT INTO workspace VALUES(1,0,NULL)')
      return db
    },
    save(items, cards = [], personal = 'private-extra', portals) {
      db.prepare('UPDATE workspace SET body=?, rev=rev+1 WHERE id=1').run(JSON.stringify({ schema: 1, items, studio: { cards }, personal, portals }))
    },
  }
}

/** The studio's synthetic acceptTask layout with privacy sentinels in every non-projected field. */
export function handoffFixture(receiverSessionId, number = '251') {
  const issueId = 'PG-' + number
  const card = { receiverSessionId, issueId, status: 'accepted', kind: 'delegate', message: 'private-invitation', from: 'private-member' }
  const item = {
    id: issueId, title: 'private-title', health: 'active', owner: 'private-owner',
    se: { id: 'SE-' + number, title: 'private-design' },
    stories: ['首发卡片展示', '预约与取消', '开服提醒及下载', '状态切换与验收'].map((title, i) =>
      ({ id: 'ST-' + number + '-' + (i + 1), title, stage: 'build', notes: ['private-notes'] })),
  }
  return { item, card }
}

/** Add only synthetic trace metadata, mirroring the desk plugin's scoped table and sequence key. */
export function traceFixture(db) {
  db.exec('CREATE TABLE trace(id INTEGER PRIMARY KEY,session TEXT NOT NULL,seq INTEGER NOT NULL,at INTEGER NOT NULL,type TEXT NOT NULL,tool TEXT,status TEXT,correlation TEXT,UNIQUE(session,seq))')
  const insert = db.prepare('INSERT INTO trace(session,seq,at,type,tool,status,correlation) VALUES(?,?,?,?,?,?,?)')
  return (session, seq, type, correlation, status = '') => {
    insert.run(session, seq, 1, type, 'private-tool', status, correlation)
  }
}

/** An active local tab with one synthetic draft and one unrelated tab. */
export function portalFixture(portal = 'issues', issue = 'PG-251') {
  const key = portal + '/' + issue
  const base = { version: 0, title: 'private-title', note: 'private-note' }
  const tab = {
    id: '2', portal, selected: issue, manual: false, paused: false, offline: false, revision: 0,
    drafts: { [key]: { ...base, base } }, history: ['private-history'], address: 'private-address',
  }
  return { active: tab.id, tabs: [{ id: '1', portal: 'google' }, tab], records: {}, custom: [] }
}
