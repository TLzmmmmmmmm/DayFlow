import {join} from 'node:path'
import assert from 'node:assert/strict'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import type {Task} from '../../src/shared/types'

export function verifyTasks(dir:string){
 const path=join(dir,'tasks4.sqlite')
 const real=Date.now
 let date='2027-01-06'
 Date.now=()=>new Date(date+'T12:00').getTime()
 let db=openDatabase(path),s=new PlanningService(db)
 const day=(n:number)=>'2027-01-'+String(n).padStart(2,'0')
 const list=(n:number)=>s.lists.tasks.inclusive(day(n),day(n))
 const days=[1,2,3,4,5,6,7],title='Same'
 const write=(action:string,fields:object)=>s.write(x=>Reflect.apply(Reflect.get(x.tasks,'recurring'),x.tasks,[{date,action,...fields}])) as Task[]
 try{
  const regular=s.write(x=>x.tasks.create({title,planDate:date}))
  write('create',{days,title,planDate:date})
  assert.equal(list(6).length,2)
  const stale=list(6)
  const ids=stale.map(x=>x.id).reverse()
  assert.equal(ids[0],regular.id)
  write('order',{planDate:date,expected:stale,ids})
  assert.throws(()=>write('order',{planDate:date,expected:stale,ids}))
  db.close()
  db=openDatabase(path);s=new PlanningService(db)
  assert.deepEqual(list(6).map(x=>x.id),ids)
  const row=(n:number)=>list(n).find(t=>t.id.includes('@'))!
  write('complete',{seed:row(6),done:true})
  assert.throws(()=>write('delete',{seed:stale[0]}))
  assert.equal(row(7).completed,false)
  date=day(9)
  assert.equal(s.write(x=>x.tasks.rollover(date)),1)
  assert.equal(s.write(x=>x.tasks.rollover(date)),0)
  assert.equal(list(9)[1].id,regular.id)
  assert.throws(()=>write('following',{seed:row(6),days,title:'Past'}))
  write('rename',{seed:row(6),title:'History'})
  assert.equal(row(6).completed,true)
  write('delete',{seed:row(12)})
  write('complete',{seed:row(16),done:true})
  write('stop',{seed:row(14)})
  write('complete',{seed:row(16),done:false})
  write('stop',{seed:row(13)})
  assert.equal(row(16).completed,false)
  assert.equal(row(14),undefined)
  write('following',{seed:row(9),days:[7,1],title:'Sun'})
  assert.equal(row(9),undefined)
  assert.equal(row(10).title,'Sun')
  write('following',{seed:row(10),days,title:'Back'})
  assert.equal(row(12),undefined)
  assert.throws(()=>s.write(x=>x.tasks.setCompleted(regular.id,true,regular)))
  const carried=list(9).find(t=>t.id===regular.id)!
  const seed=s.write(x=>x.tasks.setCompleted(regular.id,true,carried))
  db.exec("CREATE TRIGGER bad BEFORE INSERT ON task_rules BEGIN SELECT RAISE(ABORT,'bad'); END")
  assert.throws(()=>write('convert',{seed,title,days}),/bad/)
  assert.equal(list(9)[0].id,seed.id)
  db.exec('DROP TRIGGER bad')
  write('convert',{seed,title,days})
  assert.equal(row(9).completed,true)
  assert.equal(row(9).originalDate,day(6))
  write('rename',{seed:row(9),title:'Only once'})
  write('complete',{seed:row(9),done:false})
  const old=date
  date=day(10)
  assert.throws(()=>write('delete',{seed:row(9),date:old}))
  assert.equal(s.write(x=>x.tasks.rollover(date)),0)
  db.close();db=openDatabase(path);s=new PlanningService(db)
  assert.equal(row(9).title,'Only once')
  assert.equal(list(10).length,2)
  assert.equal(list(16).length,2)
  assert.equal(list(12).length,1)
  assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
  assert.deepEqual(db.pragma('foreign_key_check'),[])
  const original=row(10)
  write('rename',{seed:original,title:original.title})
  write('following',{seed:row(10),title:'Updated',days})
  assert.equal(row(10).title,'Updated')
  assert.equal(row(16).title,'Same')
  console.log('R4 T01-T06 OK')
 }finally{db.close();Date.now=real}
}
