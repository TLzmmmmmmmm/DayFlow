import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import {EventConflict} from '../../src/main/db/event-repository'

export function verifyV2(dir:string) {
  for(const version of [0,1,2,3,999]){
    const path=join(dir,'foreign-'+version+'.sqlite')
    const bad=new Database(path)
    bad.exec('CREATE TABLE sentinel (x); INSERT INTO sentinel VALUES (7); PRAGMA user_version='+version)
    bad.close()
    const before=readFileSync(path)
    assert.throws(()=>openDatabase(path))
    assert.deepEqual(readFileSync(path),before)
  }
  const broken=join(dir,'broken.sqlite')
  const bytes=Buffer.alloc(8192,17)
  writeFileSync(broken,bytes)
  assert.throws(()=>openDatabase(broken))
  assert.deepEqual(readFileSync(broken),bytes)
  const path=join(dir,'fresh.sqlite')
  const db=openDatabase(path)
  const service=new PlanningService(db)
  const list=()=>service.lists.tasks.list('2026-01-01','2027-01-01')
  assert.deepEqual(list(),[])
  const add=(planDate:string,title='Same')=>service.write(s=>s.tasks.create({planDate,title}))
  const day='2026-12-23'
  const first=add(day),second=add(day,'Second')
  const y=add('2026-12-22'),a=add('2026-12-18'),b=add('2026-12-18','B')
  const done=add('2026-12-17'),future=add('2026-12-30')
  service.write(s=>s.tasks.setCompleted(done.id,true,done))
  const original=list()
  db.exec("CREATE TRIGGER block BEFORE UPDATE ON tasks WHEN OLD.title='B' BEGIN SELECT RAISE(ABORT,'blocked'); END")
  assert.throws(()=>service.write(s=>s.tasks.rollover(day)),/blocked/)
  assert.deepEqual(list(),original)
  db.exec('DROP TRIGGER block')
  const roll=(date:string)=>service.write(s=>s.tasks.rollover(date))
  assert.equal(roll(day),3)
  assert.equal(roll(day),0)
  assert.deepEqual(list().map(t=>t.id),[done,first,second,a,b,y,future].map(t=>t.id))
  assert.deepEqual(list().slice(1,6).map(t=>t.sortOrder),[0,1,2,3,4])
  assert.equal(list()[0].planDate,done.planDate)
  assert.deepEqual(list().at(-1),future)
  assert.throws(()=>service.write(s=>s.tasks.delete(a.id,a)))
  const rolled=list()
  service.write(s=>s.tasks.update(a.id,{title:'Renamed'},rolled.find(t=>t.id===a.id)!))
  service.write(s=>s.tasks.setCompleted(b.id,true,rolled.find(t=>t.id===b.id)!))
  assert.equal(roll('2026-12-25'),4)
  assert.equal(list().find(t=>t.id===a.id)!.originalDate,a.planDate)
  assert.equal(list().find(t=>t.id===b.id)!.planDate,day)
  assert.equal(list().length,original.length)
  const before=list()
  const draft={title:'Civil',startMin:540,endMin:2100,notes:'note'}
  const items=[]
  for(let i=0;i<24;i++){
    const item=service.write(s=>s.events.create(draft))
    assert.equal(item.completed,false)
    items.push(item)
    if(!i)service.write(s=>s.events.update(item.id,{completed:true},{completed:false}))
  }
  for(const group of [items.slice(0,12),items.slice(12)])assert.equal(new Set(group.map(e=>e.colorKey)).size,12)
  const item=items[0]
  const next=service.write(s=>s.events.update(item.id,{title:'New',startMin:541},{title:'Civil',startMin:540,endMin:2100}))
  assert.equal(next.completed,true)
  assert.equal(next.colorKey,item.colorKey)
  assert.throws(()=>service.write(s=>s.events.update(item.id,{endMin:3000},{startMin:540,endMin:2100})),EventConflict)
  for(const sql of ['color_key=12','completed=2','end_min=start_min','start_min=0.5',"title=''"]){
    assert.throws(()=>db.exec('UPDATE events SET '+sql))
  }
  assert.deepEqual(list(),before)
  assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
  assert.deepEqual(db.pragma('foreign_key_check'),[])
  db.close()
  const reopened=openDatabase(path)
  const again=new PlanningService(reopened)
  assert.deepEqual(again.lists.tasks.list('2026-01-01','2027-01-01'),before)
  assert.deepEqual(again.lists.events.list(1440,2880).find(e=>e.id===item.id),next)
  reopened.close()
  console.log('12-A C E: refusal, schema, rollback, balance and task identity passed')
}
