import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {openDatabase} from '../../src/main/db/connection'
import {EndDates} from '../../src/main/db/end-dates'
import {PlanningService} from '../../src/main/services/planning-service'
import {bounds,localText,today} from '../../src/shared/civil'
import type {SeriesCommand,TaskCommand} from '../../src/shared/schemas'

export function verifyManage(dir:string){
 const path=join(dir,'manage.sqlite')
 let db=new Database(path)
 for(const name of ['v2-schema','v4-series'])db.exec(readFileSync('tests/db/'+name+'.sql','utf8').replaceAll('\r\n','\n'))
 const date=today(),start=bounds(date).startMin
 const at=(i:number)=>start+1440*i,day=(i:number)=>localText(at(i)).slice(0,10)
 db.prepare("INSERT INTO events VALUES ('old','Detached',?,?,1,0,'',1,1)").run(at(3),at(3)+60)
 db.exec('CREATE TABLE event_origins(x)')
 db.close()
 assert.throws(()=>openDatabase(path))
 db=new Database(path)
 assert.equal(db.pragma('user_version',{simple:true}),4)
 for(const name of ['series','task_series'])assert(!db.prepare('SELECT sql FROM sqlite_schema WHERE name=?').pluck().get(name)!.toString().includes('deleted_on'))
 db.exec('DROP TABLE event_origins')
 db.close()
 db=openDatabase(path)
 try{
  assert.equal(db.pragma('user_version',{simple:true}),6)
  const service=()=>new PlanningService(db),ends=()=>new EndDates(db)
  const event=(c:SeriesCommand)=>service().write(s=>s.events.series(c))
  const task=(c:TaskCommand)=>service().write(s=>s.tasks.recurring(c))
  const days=[1,2,3,4,5,6,7]
  const draft=(i:number,title='Lab')=>({title,notes:'keep',startMin:at(i)+1380,endMin:at(i)+4680})
  const events=(i:number)=>service().lists.events.list(at(i),at(i+1))
  const e=(i:number)=>events(i).find(x=>x.repeat&&x.startMin===at(i)+1380)!
  const t=(i:number)=>service().lists.tasks.inclusive(day(i),day(i))[0]
  event({action:'repeat',days,draft:draft(-3)})
  task({action:'create',date,planDate:day(-3),title:'Lab',days})
  event({action:'following',seed:e(3),date,draft:draft(3,'Later'),days})
  task({action:'following',seed:t(3),date,title:'Later',days})
  event({action:'complete',seed:e(4),done:true})
  task({action:'complete',seed:t(4),date,done:true})
  task({action:'rename',seed:t(2),date,title:'Renamed'})
  const moved=event({action:'edit',seed:e(1),draft:draft(0,'Today')})!
  const detached=event({action:'edit',seed:e(2),draft:draft(3,'Detached')})!
  const done=event({action:'edit',seed:e(5),draft:draft(6,'Early')})!
  service().write(s=>s.events.update(done.id,{completed:true},{completed:false}))
  const movedOut=event({action:'edit',seed:e(-1),draft:draft(8,'Moved out')})!
  event({action:'complete',seed:e(9),done:true})
  task({action:'complete',seed:t(9),date,done:true})
  event({action:'stop',seed:e(7),date})
  task({action:'stop',seed:t(7),date})
  event({action:'complete',seed:e(9),done:false})
  task({action:'complete',seed:t(9),date,done:false})
  assert(e(9)&&t(9))
  const before=ends().list()
  assert.equal(before.length,2)
  for(const row of before){
   const key={kind:row.kind,id:row.id}
   const old=ends().read(key)
   if(row.kind==='event'){
    const writer=openDatabase(path)
    try{new PlanningService(writer).write(s=>s.events.update(detached.id,{notes:'changed'},{notes:detached.notes}))}finally{writer.close()}
    assert.throws(()=>ends().remove(old))
   }
   const seed=ends().read(key)
   assert.throws(()=>ends().remove({...seed,date:day(-1)}))
   db.exec("CREATE TRIGGER fault BEFORE UPDATE OF deleted_on ON "+(row.kind==='event'?'series':'task_series')+" BEGIN SELECT RAISE(ABORT,'fault'); END")
   assert.throws(()=>ends().remove(seed),/fault/)
   assert.deepEqual(ends().read(key),seed)
   db.exec('DROP TRIGGER fault')
   ends().remove(seed)
   assert.throws(()=>ends().remove(seed))
   assert.throws(()=>ends().save(seed,null))
   assert.throws(()=>ends().read(key))
  }
  db.close();db=openDatabase(path)
  assert.deepEqual(ends().list(),[])
  for(const i of [-2,0]){
   assert(e(i).repeat?.singleOnly&&t(i).repeat?.singleOnly)
   assert(events(i+2).some(x=>x.id===e(i).id))
  }
  assert(events(0).some(x=>x.id===moved.id))
  assert(!events(3).some(x=>x.id===detached.id))
  assert(events(3).some(x=>x.id==='old'))
  assert(events(6).some(x=>x.id===done.id&&x.completed))
  assert(!events(8).some(x=>x.id===movedOut.id))
  assert(!e(9)&&!t(9))
  assert(!e(3)&&!t(2)&&!t(3))
  assert(e(4).completed&&t(4).completed)
  assert.equal(e(4).title,'Later');assert.equal(t(4).title,'Later')
  assert.throws(()=>event({action:'following',seed:e(0),date,days,draft:draft(0,'bad')}))
  assert.throws(()=>task({action:'following',seed:t(0),date,days,title:'bad'}))
  event({action:'repeat',draft:draft(10),days})
  task({action:'create',date,planDate:day(10),title:'Future',days})
  assert.equal(ends().list().length,2)
  for(const {kind,id} of ends().list())ends().remove(ends().read({kind,id}))
  assert(!e(10)&&!t(10))
  assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
  assert.deepEqual(db.pragma('foreign_key_check'),[])
  console.log('F116 Schema 4 -> 6, rollback, exceptions, stale, restart and integrity OK')
 }finally{db.close()}
}
