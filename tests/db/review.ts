import { app } from 'electron'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { openDatabase } from '../../src/main/db/connection'
import { PlanningService } from '../../src/main/services/planning-service'

const day = '2026-12-15'
const tomorrow = '2026-12-16'
function run(name:string, profile:string) {
  const path = join(profile,'review.sqlite')
  const db = openDatabase(path)
  const external = openDatabase(path)
  const a = new PlanningService(db)
  const b = new PlanningService(external)
  const list = () => a.lists.tasks.list(day,tomorrow)
  const add = (service:PlanningService,title:string) => service.write(s => s.tasks.create({title,planDate:day}))
  try {
    if (name === 'R01') {
      const original = Array.from('ABCD',title => add(a,title))
      const ids = original.map(t => t.id)
      const [one,two,three,four] = ids
      const first = [two,one,three,four]
      const second = [one,two,four,three]
      const order = (service:PlanningService, keys:string[], base:string[]) =>
        service.write(s => Reflect.apply(s.tasks.reorder,s.tasks,[day,keys,base]))
      order(a,first,ids)
      assert.throws(() => order(b,second,ids))
      assert.throws(() => order(a,second,ids))
      assert.throws(() => order(a,[one,two,two,four],first))
      assert.throws(() => order(a,[one,two,three],first))
      assert.throws(() => order(a,second,first.slice(1)))
      assert.deepEqual(list().map(t => t.id),first)
      assert.throws(() => b.undo())
      order(a,second,first)
      assert.deepEqual(list().map(t => t.id),second)
      a.undo()
      assert.deepEqual(list().map(t => t.id),first)
      a.undo()
      assert.deepEqual(list(),original)
    } else if (name === 'R03-task') {
      const original = Array.from('ABCD',title => add(a,title))
      a.write(s => s.tasks.delete(original[3].id))
      const e = add(b,'E')
      assert.equal(e.sortOrder,3)
      const current = list()
      assert.throws(() => a.undo())
      assert.deepEqual(list(),current)
      b.undo()
      a.undo()
      assert.deepEqual(list(),original)
    } else if (name === 'R03-step') {
      const goal = a.write(s => s.goals.create('Goal'))
      for (const title of 'ABCD') a.write(s => s.goals.addStep(goal.id,title))
      const last = a.lists.goals.list()[0].steps[3]
      const original = a.write(s => s.goals.setStepCompleted(goal.id,last.id,true))
      a.write(s => s.goals.removeStep(goal.id,last.id))
      const current = b.write(s => s.goals.addStep(goal.id,'E'))
      assert.equal(current.steps[3].sortOrder,3)
      assert.throws(() => a.undo())
      assert.deepEqual(a.lists.goals.list(),[current])
      b.undo()
      a.undo()
      assert.deepEqual(a.lists.goals.list(),[original])
    } else if (name === 'R03-multi') {
      const original = Array.from('ABCD',title => add(a,title))
      a.write(s => {
        s.tasks.delete(original[3].id)
        s.tasks.setCompleted(original[0].id,true)
      })
      add(b,'E')
      const current = list()
      assert.throws(() => a.undo())
      assert.deepEqual(list(),current)
      b.undo()
      a.undo()
      assert.deepEqual(list(),original)
    } else if (name.startsWith('R04-')) {
      add(a,'sentinel')
      if (name === 'R04-view') db.exec('DROP VIEW goal_progress')
      if (name === 'R04-table') db.exec('DROP TABLE events')
      if (name === 'R04-column') db.exec('ALTER TABLE events RENAME COLUMN notes TO lost')
      const snapshot = () => db.prepare('SELECT * FROM sqlite_schema ORDER BY name').all()
      const structure = snapshot()
      const records = list()
      assert.throws(() => openDatabase(path).close())
      assert.deepEqual(snapshot(),structure)
      assert.deepEqual(list(),records)
      assert.equal(db.pragma('user_version',{simple:true}),1)
    } else if (name === 'R05') {
      const draft = {title:'Review',category:'study' as const,startAtMs:1,endAtMs:2,notes:''}
      const event = a.write(s => s.events.create(draft))
      const clock = Date.now
      Date.now = () => event.updatedAtMs + 5000
      try {
        for (const patch of [{},draft,{title:' Review '},{notes:''}]) {
          assert.deepEqual(a.write(s => s.events.update(event.id,patch)),event)
        }
        const changed = a.write(s => s.events.update(event.id,{notes:'note'}))
        assert.equal(changed.updatedAtMs,Date.now())
        a.undo()
        assert.deepEqual(a.lists.events.list(0,3),[event])
        a.undo()
        assert.deepEqual(a.lists.events.list(0,3),[])
      } finally {Date.now=clock}
    } else throw Error('Unknown case')
    console.log(name,'passed')
  } finally {external.close();db.close()}
}

app.whenReady().then(() => {
  const profile = app.getPath('userData')
  assert.equal(profile,process.argv.at(-1))
  run(process.argv.at(-2)!,profile)
  app.exit(0)
}).catch(error => { console.error(error);app.exit(1) })
