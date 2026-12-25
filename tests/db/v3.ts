import {join} from 'node:path'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import {readFileSync} from 'node:fs'
export function verifyV3(dir:string){
 const path=join(dir,'upgrade.sqlite')
 let db=new Database(path)
 db.exec(readFileSync('tests/db/v2-schema.sql','utf8'))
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
 assert.equal(db.pragma('user_version',{simple:true}),3)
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
 db.close()
}
