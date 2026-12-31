import {test,expect} from 'vitest'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync} from 'node:fs'
import {openDatabase} from '../../src/main/db/connection'
import {History,HistoryConflict} from '../../src/main/db/history'
import {Events} from '../../src/main/db/event-repository'
import {Tasks} from '../../src/main/db/task-repository'
import {EndDates} from '../../src/main/db/end-dates'
import {bounds,localText,today} from '../../src/shared/civil'

const date=today(),cut=bounds(date).startMin,D=1440
const day=(offset:number)=>localText(cut+offset*D).slice(0,10)
const days=[1,2,3,4,5,6,7]
const file=()=>join(mkdtempSync(join(tmpdir(),'dayflow-history-')),'fixture.sqlite')
const draft=(startMin:number,endMin:number,title='Meeting')=>({startMin,endMin,title,notes:'keep'})
const key='00000000-0000-4000-8000-000000000001'

test('Schema 5 migration, end boundaries, logical task dates, rollback, restart and new history',()=>{
  const path=file()
  let db=openDatabase(path)
  db.exec(`ALTER TABLE series DROP COLUMN cleared_before;
    ALTER TABLE task_series DROP COLUMN cleared_before;
    PRAGMA user_version=5;
    INSERT INTO goals VALUES('g','Keep');
    INSERT INTO goal_steps VALUES('s','g','Read',1,42);
    INSERT INTO settings VALUES('timeFormat','"24h"');
    INSERT INTO series VALUES('legacy',0,60,'[4]','old','',1,1,1440,1,NULL);`)
  db.close()
  db=openDatabase(path)
  expect(db.pragma('user_version',{simple:true})).toBe(6)
  expect(db.prepare('SELECT cleared_before FROM series').pluck().get()).toBeNull()
  const h=new History(db),events=new Events(db),tasks=new Tasks(db)
  const d='2024-03-01',a=bounds(d).startMin
  const old=events.create(draft(a-33,a))
  events.update(old.id,{completed:true},{completed:false})
  events.create(draft(a-90,a-13))
  const kept=[events.create(draft(a-4*D,a+2*D)),events.create(draft(a-60,a+120)),events.create(draft(a,a+60))]
  const task=(planDate:string)=>tasks.create({title:'check',planDate})
  const done=task('2024-02-29')
  tasks.setCompleted(done.id,true,done)
  const rolled=task('2024-02-28')
  tasks.rollover(d)
  const next=task(d)
  tasks.reorder(d,[next.id,rolled.id],tasks.inclusive(d,d).map(t=>t.id))
  task('2023-12-31')
  task('2024-03-02')
  const retained=tasks.inclusive(d,'2024-03-02')
  const unaffected=()=>['goals','goal_steps','goal_progress','settings'].map(t=>db.prepare('SELECT * FROM '+t).all())
  const protectedRows=unaffected()
  db.exec("CREATE TRIGGER fault BEFORE DELETE ON tasks BEGIN SELECT RAISE(ABORT,'fault'); END")
  const p=h.preview(d)
  expect(p).toMatchObject({events:3,tasks:2})
  expect(()=>h.commit(d,p.token)).toThrow('fault')
  expect(events.list(a-D,a)).toContainEqual({...old,completed:true,updatedAtMs:expect.any(Number)})
  expect(()=>h.commit(d,p.token)).toThrow(HistoryConflict)
  db.exec('DROP TRIGGER fault')
  expect(h.commit(d,h.preview(d).token)).toEqual({events:3,tasks:2})
  expect(h.preview(d)).toMatchObject({events:0,tasks:0})
  expect(()=>h.commit(d,h.preview(d).token)).toThrow()
  db.close()
  db=openDatabase(path)
  expect(new Events(db).list(a-10*D,a+3*D)).toEqual(kept)
  expect(new Tasks(db).inclusive('2023-12-31','2024-03-02')).toEqual(retained)
  expect(unaffected()).toEqual(protectedRows)
  new Events(db).create(draft(a-2,a-1))
  new Tasks(db).create({planDate:'2024-02-29',title:'New'})
  expect(new History(db).preview(d)).toMatchObject({events:1,tasks:1})
  expect(db.pragma('integrity_check',{simple:true})).toBe('ok')
  expect(db.pragma('foreign_key_check')).toEqual([])
  db.close()
})

test('one-shot snapshots reject stale, cancelled, future, wrong-date and equal-count replacements',()=>{
  const path=file(),db=openDatabase(path),other=openDatabase(path),h=new History(db)
  const tasks=new Tasks(db)
  tasks.create({title:'old',planDate:day(-5)})
  for(const invalid of ['0000-01-01','2026-02-29',day(1),'',date+'T00:00'])expect(()=>h.preview(invalid)).toThrow()
  const old=h.preview(date),p=h.preview(date)
  expect(()=>h.commit(date,old.token)).toThrow()
  other.exec("UPDATE tasks SET id='replacement'")
  expect(()=>h.commit(date,p.token)).toThrow(HistoryConflict)
  const local=h.preview(date)
  db.exec("UPDATE tasks SET title='changed'")
  expect(()=>h.commit(date,local.token)).toThrow()
  const cancelled=h.preview(date)
  h.cancel(cancelled.token)
  expect(()=>h.commit(date,cancelled.token)).toThrow()
  expect(()=>h.commit(day(-1),h.preview(date).token)).toThrow()
  const move=h.preview(date)
  tasks.rollover(date)
  expect(()=>h.commit(date,move.token)).toThrow()
  expect(tasks.inclusive(date,date)).toHaveLength(1)
  other.close()
  db.close()
})

test('long segment, both directions of detach, pin, active task order and future rule changes',()=>{
  const path=file()
  let db=openDatabase(path)
  const e=new Events(db),t=new Tasks(db),h=new History(db)
  const first=e.series({action:'repeat',days,draft:draft(cut-120*D+540,cut-10*D+540)})!
  const root=first.id.split('@')[0]
  db.prepare("INSERT INTO event_rules VALUES(?,?,?,60,?,'Short','')").run(root,cut-100*D,cut-100*D+540,JSON.stringify(days))
  const at=(i:number)=>e.list(cut+i*D,cut+(i+1)*D).find(x=>x.startMin===cut+i*D+540)!
  const moved=e.series({action:'edit',seed:at(-30),draft:draft(cut+80,cut+91,'Moved')})!
  e.series({action:'edit',seed:at(2),draft:draft(cut-D,cut-D+15)})
  e.series({action:'complete',seed:at(3),done:true})
  db.prepare("INSERT INTO occurrence_state VALUES(?,?,'done',3)").run(root,cut-D+540)
  db.prepare("INSERT INTO event_pins VALUES(?,?,3000,?,'Pinned','')").run(root,cut-D+540,JSON.stringify(days))
  t.recurring({action:'create',date,planDate:day(-10),days,title:'Daily'})
  const seed=t.inclusive(day(2),day(2))[0]
  t.recurring({action:'complete',date,seed,done:true})
  t.recurring({action:'rename',date,seed:t.inclusive(day(1),day(1))[0],title:'Special'})
  const extra=t.create({title:'Other',planDate:date})
  const expected=t.inclusive(date,date)
  t.recurring({action:'order',date,planDate:date,ids:[extra.id,expected[0].id],expected})
  const before=e.list(cut-121*D,cut+7*D),keep=before.filter(x=>x.endMin>cut)
  const future=t.inclusive(date,day(6))
  const p=h.preview(date)
  expect(p).toMatchObject({events:before.length-keep.length,tasks:10})
  h.commit(date,p.token)
  expect(()=>h.commit(date,p.token)).toThrow()
  db.close()
  db=openDatabase(path)
  const after=new Events(db),tasks=new Tasks(db)
  const rows=after.list(cut-121*D,cut+7*D)
  expect(rows).toContainEqual(moved)
  expect(rows.filter(x=>x.title==='Meeting')).toHaveLength(10)
  expect(rows.map(x=>x.repeat?.guard)).not.toEqual(keep.map(x=>x.repeat?.guard))
  for(const [i,item] of keep.entries()){
    if(item.repeat?.guard)item.repeat.guard=expect.any(String)
    expect(rows[i]).toEqual(item)
  }
  expect(rows).toHaveLength(keep.length)
  expect(tasks.inclusive(day(-12),day(6))).toEqual(future)
  expect(db.prepare('SELECT event_id FROM event_origins').pluck().all()).toEqual([moved.id])
  const current=rows.find(x=>x.startMin===cut+540)!
  after.series({action:'following',date,seed:current,days,draft:draft(cut+600,cut+660,'Revised')})
  expect(after.list(cut+2*D,cut+3*D).some(x=>x.startMin===cut+2*D+600)).toBe(false)
  const ends=new EndDates(db)
  ends.remove(ends.read({kind:'event',id:root}))
  ends.remove(ends.read({kind:'task',id:seed.id.split('@')[0]}))
  expect(tasks.inclusive(day(2),day(2))[0].completed).toBe(true)
  expect(after.list(cut+3*D,cut+4*D).some(x=>x.completed&&x.startMin===cut+3*D+540)).toBe(true)
  expect(new History(db).preview(date)).toMatchObject({events:0,tasks:0})
  expect(db.pragma('foreign_key_check')).toEqual([])
  db.close()
})

test('a removed short pin still masks a long slot, a new historical series has its own boundary',()=>{
  const db=openDatabase(':memory:'),events=new Events(db),h=new History(db)
  const start=cut-D+60
  db.prepare("INSERT INTO series VALUES(?,?,3000,?,'Long','',0,1,NULL,1,NULL,NULL)").run(key,start,JSON.stringify(days))
  db.prepare("INSERT INTO occurrence_state VALUES(?,?,'done',1)").run(key,start)
  db.prepare("INSERT INTO event_pins VALUES(?,?,15,?,'Short','')").run(key,start,JSON.stringify(days))
  const future=events.series({action:'repeat',days,draft:draft(cut+D,cut+D+30,'Future')})!
  const before=events.list(cut,cut+3*D)
  expect(h.commit(date,h.preview(date).token)).toEqual({events:1,tasks:0})
  expect(events.list(cut-D,cut+3*D)).toEqual(before)
  expect(db.prepare('SELECT count(*) FROM event_pins').pluck().get()).toBe(0)
  expect(db.prepare('SELECT status FROM occurrence_state').pluck().get()).toBe('excluded')
  events.series({action:'stop',seed:future,date})
  events.series({action:'repeat',days,draft:draft(cut-D,cut-D+45,'Created later')})
  new Tasks(db).recurring({action:'create',date,planDate:day(-1),days,title:'Created later'})
  expect(h.preview(date)).toMatchObject({events:1,tasks:1})
  db.close()
})

test('stopped and deleted roots protect carry-in and suffix, no 20k cap or per-day exclusions',()=>{
  const db=openDatabase(':memory:'),h=new History(db)
  db.prepare("INSERT INTO series VALUES(?,?,60,?,'Past','',0,1,?,1,?,NULL)").run(key,cut-25000*D,JSON.stringify(days),cut-D,day(-2))
  db.prepare("INSERT INTO occurrence_state VALUES(?,?,'done',1)").run(key,cut+2*D)
  db.prepare("INSERT INTO task_series VALUES(?,?,?, ?,1,NULL,NULL)").run(key,cut-25000*D,day(-25000),cut-D)
  db.prepare("INSERT INTO task_rules VALUES(?,?,?,'Repeat')").run(key,cut-25000*D,JSON.stringify(days))
  db.prepare("INSERT INTO task_state VALUES(?,?,'done','Protected',?)").run(key,cut+2*D,JSON.stringify(days))
  const p=h.preview(date)
  expect(p).toMatchObject({events:24999,tasks:24999})
  h.commit(date,p.token)
  expect(new Tasks(db).inclusive(day(2),day(2))[0].title).toBe('Protected')
  expect(new Events(db).list(cut,cut+3*D)[0].completed).toBe(true)
  expect(db.prepare('SELECT count(*) FROM occurrence_state').pluck().get()).toBe(1)
  const ends=new EndDates(db)
  ends.save(ends.read({kind:'task',id:key}),null)
  expect(new Tasks(db).inclusive(day(-5),day(-1))).toEqual([])
  db.close()
})
