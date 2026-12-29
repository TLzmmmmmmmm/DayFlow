import { writeSync } from 'node:fs'
import { app } from 'electron'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { openDatabase } from '../../src/main/db/connection'
import { PlanningService } from '../../src/main/services/planning-service'

const day = '2026-12-15'
const tomorrow = '2026-12-16'
function stage(label:string){writeSync(1,'[sqlite-stage] '+label+'\n')}
function run(name:string, profile:string) {
  const path = join(profile,'review.sqlite')
  const db = openDatabase(path)
  const external = openDatabase(path)
  const a = new PlanningService(db)
  const b = new PlanningService(external)
  const list = () => a.lists.tasks.list(day,tomorrow)
  const add = (service:PlanningService,title:string) => service.write(s => s.tasks.create({title,planDate:day}))
  try {
    stage('connections ready')
    if (name === 'R01') {
      const original = Array.from('ABCD',title => add(a,title))
      const ids = original.map(t => t.id)
      const [one,two,three,four] = ids
      const first = [two,one,three,four]
      const second = [one,two,four,three]
      const order = (service:PlanningService, keys:string[], base:string[]) =>
        service.write(s => s.tasks.reorder(day,keys,base))
      order(a,first,ids)
      stage('initial reorder committed')
      assert.throws(() => order(b,second,ids))
      assert.throws(() => order(a,second,ids))
      assert.throws(() => order(a,[one,two,two,four],first))
      assert.throws(() => order(a,[one,two,three],first))
      assert.throws(() => order(a,second,first.slice(1)))
      assert.deepEqual(list().map(t => t.id),first)
      stage('stale and invalid orders rejected')
      order(a,second,first)
      assert.deepEqual(list().map(t => t.id),second)
      order(b,first,second)
      assert.deepEqual(list().map(t=>t.id),first)
      order(a,ids,first)
      assert.deepEqual(list(),original)
    } else if (name === 'R03-task') {
      const original = Array.from('ABCD',title => add(a,title))
      a.write(s => s.tasks.delete(original[3].id,original[3]))
      const e = add(b,'E')
      assert.equal(e.sortOrder,3)
      const current = list()
      assert.throws(() => a.write(s=>s.tasks.reorder(day,original.map(t=>t.id),original.map(t=>t.id))))
      assert.deepEqual(list(),current)
    } else if (name === 'R03-step') {
      const goal = a.write(s => s.goals.create('Goal'))
      for (const title of 'ABCD') a.write(s => s.goals.addStep(goal.id,title))
      const last = a.lists.goals.list()[0].steps[3]
      const original = a.write(s => s.goals.setStepCompleted(goal.id,last.id,true,false))
      a.write(s => s.goals.removeStep(goal.id,last.id,original.steps[3]))
      const current = b.write(s => s.goals.addStep(goal.id,'E'))
      assert.equal(current.steps[3].sortOrder,3)
      assert.throws(() => a.write(s=>s.goals.delete(goal.id,original)))
      assert.deepEqual(a.lists.goals.list(),[current])
    } else if (name === 'R03-multi') {
      const original = Array.from('ABCD',title => add(a,title))
      a.write(s => {
        s.tasks.delete(original[3].id,original[3])
        s.tasks.setCompleted(original[0].id,true,original[0])
      })
      add(b,'E')
      const current = list()
      assert.throws(() => a.write(s=>{s.tasks.setCompleted(original[0].id,false,current[0]); s.tasks.delete(original[3].id,original[3])}))
      assert.deepEqual(list(),current)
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
      assert.equal(db.pragma('user_version',{simple:true}),5)
    } else if (name === 'R05') {
      const draft = {title:'Review',startMin:1,endMin:2,notes:''}
      const event = a.write(s => s.events.create(draft))
      const clock = Date.now
      Date.now = () => event.updatedAtMs + 5000
      try {
        for (const patch of [{},draft,{title:' Review '},{notes:''}]) {
          assert.deepEqual(a.write(s => s.events.update(event.id,patch,draft)),event)
        }
        const changed = a.write(s => s.events.update(event.id,{notes:'note'},{notes:event.notes}))
        assert.equal(changed.updatedAtMs,Date.now())
        assert.deepEqual(a.lists.events.list(0,3),[changed])
        a.write(s=>s.events.delete(event.id,changed))
        assert.deepEqual(a.lists.events.list(0,3),[])
      } finally {Date.now=clock}
    } else throw Error('Unknown case')
    writeSync(1,name+' passed\n')
  } finally {external.close();db.close();stage('connections closed')}
}

app.whenReady().then(() => {
  const profile = app.getPath('userData')
  assert.equal(profile,process.argv.at(-1))
  run(process.argv.at(-2)!,profile)
  stage('assertions passed and connections closed')
  // Leave the ready callback before requesting normal Electron shutdown.
  // The parent still requires both the final stage and a clean exit.
  setImmediate(()=>app.quit())
}).catch(error => { writeSync(2,String(error?.stack??error)+'\n');app.exit(1) })
