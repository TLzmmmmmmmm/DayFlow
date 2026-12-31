import {verifyManage} from './manage'
import {verifyEnds} from './end-dates'
import {verifyScopes} from './scopes'
import {verifyChanges} from './changes'
import {verifyTasks} from './task-changes'
import {verifyProjections} from './projections'
import {verifyFour} from './v4'
import {verifyBudget} from './budget'
import {verifyContext} from './contexts'
import {verifyImports} from './imports'
import {verifyEarlierStop} from './earlier-stop'
import {verifyV3} from './v3'
import {verifyV2} from './v2'
import { GoalConflict } from '../../src/main/db/goal-repository'
import { app } from 'electron'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { join } from 'node:path'
import { openDatabase } from '../../src/main/db/connection'
import { eventDraft, taskDraft } from '../../src/shared/schemas'

import { Tasks } from '../../src/main/db/task-repository'
import { Events } from '../../src/main/db/event-repository'

import { Goals } from '../../src/main/db/goal-repository'

import { PlanningService } from '../../src/main/services/planning-service'

function run() {
  verifyManage(app.getPath('userData'))
  verifyEnds(app.getPath('userData'))
  verifyScopes(app.getPath('userData'))
  verifyChanges(app.getPath('userData'))
  verifyTasks(app.getPath('userData'))
  verifyProjections(app.getPath('userData'))
  verifyFour(app.getPath('userData'))
  verifyBudget()
  verifyContext(app.getPath('userData'))
  verifyImports(app.getPath('userData'))
  verifyEarlierStop(app.getPath('userData'))
  verifyV3(app.getPath('userData'))
  verifyV2(app.getPath('userData'))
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
  assert.equal(db.pragma('user_version',{simple:true}),6)
  assert.equal(db.pragma('journal_mode', {simple:true}), 'wal')
  assert.equal(db.pragma('foreign_keys', {simple:true}), 1)
  for (const table of ['tasks','events','goals','goal_steps','settings','goal_progress']) {
    assert.deepEqual(db.prepare('SELECT * FROM ' + table).all(), [])
  }
  db.close()
  db = openDatabase(path)
  assert.equal(db.pragma('user_version',{simple:true}),6)
  const draft = { title:'买菜', notes:'', startMin:1, endMin:2 }
  for (const change of [{title:' '},{startMin:1.5},{startMin:NaN},{endMin:Infinity},{endMin:1},{endMin:0}]) {
    assert.equal(eventDraft.safeParse({...draft,...change}).success, false)
  }
  assert.equal(taskDraft.safeParse({title:'test', planDate:'2026-02-29'}).success, false)
  console.log('M3.1 invalid layout refused, reopen 6, empty store, WAL, FK and validation passed')
  const tasks = new Tasks(db)
  const events = new Events(db)
  const planDate = '2026-12-15'
  const t = tasks.create({title:draft.title,planDate})
  const next = tasks.create({title:'next',planDate:'2026-12-16'})
  const e = events.create({...draft})
  assert.throws(() => events.update(e.id,{endMin:1},{endMin:e.endMin}))
  assert.throws(() => events.update(e.id,{startMin:Infinity},{startMin:e.startMin}))
  assert.throws(() => tasks.reorder(planDate,[next.id],[t.id]))
  assert.throws(() => tasks.reorder(planDate,[t.id,t.id],[t.id]))
  assert.throws(() => events.update(t.id,{title:'missing'},{title:e.title}))
  assert.deepEqual(events.list(0,3),[e])
  events.delete(e.id,e)
  assert.deepEqual(tasks.list(planDate,next.planDate),[t])
  const midnight = Date.parse('2026-12-16T00:00:00Z')/60000
  const overnight = events.create({...draft,startMin:midnight-60,endMin:midnight+60})
  events.create({...draft,startMin:midnight-1,endMin:midnight})
  tasks.delete(t.id,t)
  assert.equal(events.list(midnight-1,midnight)[0].id,overnight.id)
  assert.deepEqual(events.list(midnight,midnight+1),[overnight])
  console.log('M3.2 independent CRUD, invalid writes, ordering and midnight passed')
  let goals = new Goals(db)
  const g = goals.create('Release')
  const other = goals.create('Other')
  for (let i=0; i<4; i++) goals.addStep(g.id, 'step '+i)
  const steps = goals.get(g.id).steps
  assert.throws(() => goals.setStepCompleted(other.id,steps[0].id,true,false))
  assert.throws(() => goals.removeStep(other.id,steps[0].id,steps[0]))
  assert.deepEqual(goals.get(other.id), other)
  for (const s of steps.slice(0,3)) goals.setStepCompleted(g.id,s.id,true,false)
  const before = goals.get(g.id)
  assert.deepEqual(goals.setStepCompleted(g.id,steps[0].id,true,true),before)
  db.close()
  db = openDatabase(path)
  goals = new Goals(db)
  assert.deepEqual(goals.get(g.id),before)
  assert.deepEqual(goals.get(other.id),other)
  assert.equal(before.progress,75)
  assert.equal(other.progress,0)
  console.log('M3.3 restart 75%, unchanged step order, completion timestamps and empty sibling',before)
  const service = new PlanningService(db)
  // A failure after deleting the children must roll back the whole operation.
  db.exec("CREATE TRIGGER reject_parent BEFORE DELETE ON goals BEGIN SELECT RAISE(ABORT,'parent blocked'); END")
  assert.throws(() => service.write(stores => {
    assert.equal(db.inTransaction,true)
    stores.goals.delete(g.id,before)
  }),/parent blocked/)
  assert.deepEqual(goals.get(g.id),before)
  db.exec('DROP TRIGGER reject_parent')
  assert.throws(() => service.write(stores => stores.goals.delete(g.id,{...before,steps:[...before.steps].reverse()})))
  assert.deepEqual(goals.get(g.id),before)
  console.log('11-B parent delete failure and stale step order preserved all steps')
  const another = service.write(({tasks}) => tasks.create({title:'Later',planDate:next.planDate}))
  const list = () => new Tasks(db).list(next.planDate,'2026-12-17')
  const original = list()
  const order = [another.id,next.id]
  service.write(({events}) => events.update(overnight.id,{startMin:midnight},{startMin:overnight.startMin}))
  service.write(({tasks}) => tasks.reorder(next.planDate,order,original.map(t => t.id)))
  service.write(({goals}) => goals.removeStep(g.id,steps[0].id,before.steps[0]))
  assert.equal(goals.get(g.id).steps.length,3)
  assert.deepEqual(list().map(t=>t.id),order)
  assert.equal(new Events(db).list(midnight,midnight+1)[0].startMin,midnight)
  const sorted = list()
  db.exec("CREATE TRIGGER fail_order BEFORE UPDATE ON tasks WHEN NEW.sort_order=1 BEGIN SELECT RAISE(ABORT,'order'); END")
  assert.throws(() => service.write(({tasks}) => tasks.reorder(next.planDate,original.map(t=>t.id),order)),/order/)
  assert.deepEqual(list(),sorted)
  db.exec('DROP TRIGGER fail_order')
  service.write(({tasks}) => tasks.reorder(next.planDate,original.map(t=>t.id),order))
  assert.deepEqual(list(),original)
  const shared = service.write(({goals}) => goals.create('Shared'))
  const external = openDatabase(path)
  const saved = new Goals(external).addStep(shared.id,'Keep this')
  external.close()
  assert.throws(() => service.write(s=>s.goals.delete(shared.id,shared)), GoalConflict)
  assert.deepEqual(goals.get(shared.id),saved)
  console.log('M3.4 partial reorder rolled back and external child protected')
  db.close()
}
app.whenReady().then(() => { run(); app.exit(0) }).catch(error => { console.error(error); app.exit(1) })
