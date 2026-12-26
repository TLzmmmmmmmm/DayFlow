import {join} from 'node:path'
import assert from 'node:assert/strict'
import {bounds} from '../../src/shared/civil'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import type {SeriesCommand} from '../../src/shared/schemas'
import {Imports} from '../../src/main/services/imports'

export function verifyChanges(dir:string){
 const file=join(dir,'change.sqlite'), date='2027-01-06', D=bounds(date).startMin
 const real=Date.now
 Date.now=()=>new Date(date+'T12:00').getTime()
 let db=openDatabase(file),service=new PlanningService(db)
 try{
  const run=(c:SeriesCommand)=>service.write(s=>s.events.series(c))
  const at=(n:number,h=9)=>D+1440*n+h*60
  const draft=(n:number,h=9)=>({title:'Gym',startMin:at(n,h),endMin:at(n,h)+60,notes:'Original'})
  const days=[1,3,5]
  const color=run({action:'repeat',draft:draft(-2),days})!.colorKey
  const list=(n:number)=>service.lists.events.list(at(n,0),at(n+1,0))
  const row=(n:number)=>list(n).find(e=>e.repeat)!
  const split=(n:number,d=days,h=11)=>({action:'following',seed:row(n),days:d,date,draft:{...draft(n,h),title:'New',notes:'Updated'}} as SeriesCommand)
  assert.throws(()=>run(split(-2)))
  run({action:'complete',seed:row(5),done:true})
  run({action:'delete',seed:row(7)})
  run({action:'edit',seed:row(9),draft:{...draft(10),title:'Moved'}})
  run({action:'stop',seed:row(14),date})
  const stale=split(0)
  db.exec("CREATE TRIGGER broken BEFORE UPDATE ON series BEGIN SELECT RAISE(ABORT,'broken'); END")
  assert.throws(()=>run(stale),/broken/)
  db.exec('DROP TRIGGER broken')
  assert.equal(row(0).startMin,at(0))
  run(stale)
  assert.throws(()=>run(stale))
  assert.equal(row(-2).title,'Gym')
  assert.equal(row(0).startMin,at(0,11))
  assert.equal(row(2).colorKey,color)
  assert.equal(row(2).notes,'Updated')
  assert.equal(list(0).length,1)
  run({action:'complete',seed:row(5),done:false})
  run(split(0,[2,4,6]))
  assert.equal(list(0).length+list(2).length,0)
  assert.equal(row(1).startMin,at(1,11))
  assert.equal(list(10).length,2)
  run(split(1,days,12))
  db.close()
  db=openDatabase(file)
  service=new PlanningService(db)
  assert.equal(row(5).title,'Gym')
  assert.equal(row(5).completed,false)
  assert.equal(list(7).length+list(9).length+list(16).length,0)
  assert.equal(list(10)[0].title,'Moved')
  const imports=new Imports(db)
  const raw='2027-01-08\n12:00-13:00 New'
  assert.equal(imports.commit(raw,imports.inspect(raw).token,{}).duplicates,1)
  assert.equal(list(2).length,1)
  const night={title:'Train',startMin:at(-1,23),endMin:at(-1,23)+3300,notes:'55h'}
  const root=run({action:'repeat',draft:night,days:[1,2,3,4,5,6,7]})!.id.split('@')[0]
  const train=(i:number)=>list(i).find(e=>e.id.startsWith(root+'@')&&e.startMin===at(i,23))!
  run({action:'complete',seed:train(6),done:true})
  run({action:'stop',seed:train(4),date})
  run({action:'complete',seed:train(6),done:false})
  run({action:'following',date,seed:train(0),days,draft:draft(0)})
  assert.equal(list(0).filter(e=>e.title==='Train').length,1)
  assert.equal(train(6).title,'Train')
  assert.equal(list(8).filter(e=>e.title==='Train').length,1)
  assert.equal(train(6).completed,false)
  assert.equal(train(6).endMin,at(6,23)+3300)
  console.log('R4 E01-E03 E05 C02 OK')
 }finally{db.close();Date.now=real}
}
