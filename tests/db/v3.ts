import {today,bounds} from '../../src/shared/civil'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import {readFileSync} from 'node:fs'
export function verifyV3(dir:string){
 const path=join(dir,'upgrade.sqlite')
 let db=new Database(path)
 db.exec(readFileSync('tests/db/v2-schema.sql','utf8').replaceAll('\r\n','\n'))
 db.exec(`INSERT INTO goals VALUES('g','Study');
 INSERT INTO goal_steps VALUES('s','g','SQL',3,99);
 INSERT INTO settings VALUES('timeFormat','"24h"');
 INSERT INTO tasks VALUES('t','task','2026-01-01','2026-01-02',4,1);
 INSERT INTO events VALUES('e','old',-120,-60,5,1,'note',3,4);`)
 const snapshot=()=>['events','tasks','settings','goals','goal_steps','goal_progress'].map(t=>db.prepare('SELECT * FROM '+t).all())
 const before=snapshot()
 db.exec('CREATE TABLE occurrence_state(x)')
 db.close()
 assert.throws(()=>openDatabase(path))
 db=new Database(path)
 assert.deepEqual(snapshot(),before)
 assert.equal(db.pragma('user_version',{simple:true}),2)
 assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='series'").get(),undefined)
 db.exec('DROP TABLE occurrence_state')
 db.close()
 db=openDatabase(path)
 assert.deepEqual(snapshot(),before)
 assert.equal(db.pragma('user_version',{simple:true}),4)
 db.close()
 db=openDatabase(path)
 assert.deepEqual(snapshot(),before)
 assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
 assert.deepEqual(db.pragma('foreign_key_check'),[])
 const service=new PlanningService(db)
 assert.equal(service.lists.events.list(-100,0).length,1)
 const draft={title:'Gym',startMin:540,endMin:600,notes:'keep'}
 const days=[1,2,3,4,5,6,7]
 const seed=service.write(s=>s.events.create(draft))
 const convert=()=>service.write(s=>s.events.series({action:'repeat',seed,draft,days}))
 db.exec("CREATE TRIGGER reject BEFORE INSERT ON series BEGIN SELECT RAISE(ABORT,'fail'); END")
 assert.throws(convert)
 assert.deepEqual(service.lists.events.list(0,1440),[seed])
 db.exec('DROP TRIGGER reject')
 const item=convert()!
 assert.throws(convert)
 assert.equal(item.colorKey,seed.colorKey)
 const edit=()=>service.write(s=>s.events.series({action:'edit',seed:item,draft:{...draft,title:'Changed'}}))
 db.exec("CREATE TRIGGER reject BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'fail'); END")
 assert.throws(edit)
 assert.deepEqual(service.lists.events.list(0,1440),[item])
 db.exec('DROP TRIGGER reject')
 const independent=edit()
 assert.throws(edit)
 assert.deepEqual(service.lists.events.list(0,1440),[independent])
 const next=service.lists.events.list(1440,2880)[0]
 assert.equal(next.title,'Gym')
 const completed=service.write(s=>s.events.series({action:'complete',seed:next,done:true}))!
 assert.throws(()=>service.write(s=>s.events.series({action:'delete',seed:next})))
 assert.equal(completed.completed,true)
 for(let i=0;i<40;i++)service.write(s=>s.events.series({action:'repeat',days,draft:{...draft,endMin:3840}}))
 const start=performance.now()
 for(let i=0;i<100;i++)assert.equal(service.lists.events.list(1440*(20000+i),1440*(20001+i)).length,121)
 console.log('13 D2 41 series, 100 day reads, 121 rows/day ms',performance.now()-start)
 assert.equal(db.prepare('SELECT count(*) FROM occurrence_state').pluck().get(),2)
 const date=today(),base=bounds(date).startMin
 for(const offset of [-2,0,2]){
   const title='Stop '+offset
   const create={...draft,title,startMin:base-3*1440+1380,endMin:base-2*1440+60}
   service.write(s=>s.events.series({action:'repeat',days,draft:create}))
   const get=(i:number)=>service.lists.events.list(base+i*1440+1380,base+i*1440+1381).find(e=>e.title===title)
   const initial=get(offset)!
   const stop=()=>service.write(s=>s.events.series({action:'stop',seed:initial,date}))
   const done=service.write(s=>s.events.series({action:'complete',seed:get(5)!,done:true}))!
   service.write(s=>s.events.series({action:'delete',seed:get(1)!}))
   const single=get(6)!
   service.write(s=>s.events.series({action:'edit',seed:single,draft:{...create,startMin:single.startMin,endMin:single.endMin,notes:'Changed'}}))
   const undone=service.write(s=>s.events.series({action:'complete',seed:get(4)!,done:true}))!
   service.write(s=>s.events.series({action:'complete',seed:undone,done:false}))
   assert.throws(()=>service.write(s=>s.events.series({action:'stop',seed:initial,date:'2000-01-01'})))
   db.exec("CREATE TRIGGER reject BEFORE UPDATE ON series BEGIN SELECT RAISE(ABORT,'stop'); END")
   assert.throws(stop)
   assert.ok(get(4))
   db.exec('DROP TRIGGER reject')
   stop()
   assert.throws(stop)
   assert.ok(get(-1))
   assert.equal(Boolean(get(0)),offset>=0)
   assert.equal(get(1),undefined)
   assert.equal(Boolean(get(2)),offset===2)
   assert.equal(get(4),undefined)
   assert.equal(get(5)?.completed,true)
   assert.equal(get(6)?.notes,'Changed')
   assert.throws(()=>service.write(s=>s.events.series({action:'complete',seed:done,done:false})))
   service.write(s=>s.events.series({action:'complete',seed:get(5)!,done:false}))
   assert.equal(get(5)?.completed,false)
 }
 for(const completed of [true,false])for(const match of [true,false]){
   const original=service.write(s=>s.events.create({...draft,title:'Source'}))
   const seed=completed?service.write(s=>s.events.update(original.id,{completed},{completed:false})):original
   const command={action:'repeat' as const,seed,days:[match?4:5],draft:{...draft,title:'Edited'}}
   const converted=service.write(s=>s.events.series(command))!
   assert.equal(converted.completed,match&&completed)
   assert.equal(converted.colorKey,seed.colorKey)
   assert.equal(converted.startMin,match?540:1980)
   assert.equal(service.lists.events.list(0,1440).find(e=>e.id===seed.id)?.completed,match?undefined:completed)
   assert.throws(()=>service.write(s=>s.events.series(command)))
 }
 db.close()
 db=openDatabase(path)
 assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
 assert.deepEqual(db.pragma('foreign_key_check'),[])
 const reopened=new PlanningService(db)
 assert.equal(reopened.lists.events.list(base+5*1440+1380,base+5*1440+1381).filter(e=>e.title.startsWith('Stop')&&!e.completed).length,3)
 db.close()
}
