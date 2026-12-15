import { app } from 'electron'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { join } from 'node:path'
import { openDatabase } from '../../src/main/db/connection'
import { eventDraft, taskDraft } from '../../src/shared/schemas'

import { Tasks } from '../../src/main/db/task-repository'
import { Events } from '../../src/main/db/event-repository'

function run() {
  const path = join(app.getPath('userData'), 'test.sqlite')
  const broken = new Database(path)
  broken.exec('CREATE TABLE events (id TEXT)')
  broken.close()
  assert.throws(() => openDatabase(path))
  const check = new Database(path)
  assert.equal(check.pragma('user_version', {simple:true}), 0)
  assert.equal(check.prepare("SELECT name FROM sqlite_master WHERE name='tasks'").get(), undefined)
  check.exec('DROP TABLE events')
  check.close()
  let db = openDatabase(path)
  assert.equal(db.pragma('user_version', {simple:true}), 1)
  assert.equal(db.pragma('journal_mode', {simple:true}), 'wal')
  assert.equal(db.pragma('foreign_keys', {simple:true}), 1)
  for (const table of ['tasks','events','goals','goal_steps','settings','goal_progress']) {
    assert.deepEqual(db.prepare('SELECT * FROM ' + table).all(), [])
  }
  db.close()
  db = openDatabase(path)
  assert.equal(db.pragma('user_version', {simple:true}), 1)
  const draft = { title:'买菜', category:'personal', notes:'', startAtMs:1, endAtMs:2 }
  for (const change of [{title:' '},{category:'bad'},{startAtMs:NaN},{endAtMs:Infinity},{endAtMs:1},{endAtMs:0}]) {
    assert.equal(eventDraft.safeParse({...draft,...change}).success, false)
  }
  assert.equal(taskDraft.safeParse({title:'test', planDate:'2026-02-29'}).success, false)
  console.log('M3.1 migration rollback 0, reopen 1, empty store, WAL, FK and validation passed')
  const tasks = new Tasks(db)
  const events = new Events(db)
  const planDate = '2026-12-15'
  const t = tasks.create({title:draft.title,planDate})
  const next = tasks.create({title:'next',planDate:'2026-12-16'})
  const e = events.create({...draft,category:'personal'})
  assert.throws(() => events.update(e.id,{endAtMs:1}))
  assert.throws(() => events.update(e.id,{startAtMs:Infinity}))
  assert.throws(() => tasks.reorder(planDate,[next.id]))
  assert.throws(() => tasks.reorder(planDate,[t.id,t.id]))
  assert.throws(() => events.update(t.id,{title:'missing'}))
  assert.deepEqual(events.list(0,3),[e])
  events.delete(e.id)
  assert.deepEqual(tasks.list(planDate,next.planDate),[t])
  const midnight = Date.parse('2026-12-16T00:00:00-08:00')
  const overnight = events.create({...draft,category:'personal',startAtMs:midnight-3600000,endAtMs:midnight+3600000})
  events.create({...draft,category:'personal',startAtMs:midnight-1,endAtMs:midnight})
  tasks.delete(t.id)
  assert.equal(events.list(midnight-1,midnight)[0].id,overnight.id)
  assert.deepEqual(events.list(midnight,midnight+1),[overnight])
  console.log('M3.2 independent CRUD, invalid writes, ordering and midnight passed')
  db.close()
}
app.whenReady().then(() => { run(); app.exit(0) }).catch(error => { console.error(error); app.exit(1) })
