import assert from 'node:assert/strict'
import {join} from 'node:path'
import {bounds,localText} from '../../src/shared/civil'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import {Contexts} from '../../src/main/services/contexts'
import type {Choice} from '../../src/shared/following'
import type {SeriesCommand,TaskCommand} from '../../src/shared/schemas'

export function verifyScopes(dir:string){
 const real=Date.now,date='2027-01-06',D=bounds(date).startMin
 const days=[1,2,3,4,5,6,7]
 const at=(i:number)=>D+i*1440
 const day=(i:number)=>localText(at(i)).slice(0,10)
 Date.now=()=>new Date(date+'T12:00').getTime()
 try{
  for(const duration of [120,1560,3300]){
   const path=join(dir,'scope'+duration+'.sqlite')
   let db=openDatabase(path),s=new PlanningService(db)
   try{
    const event=(c:SeriesCommand)=>s.write(x=>x.events.series(c))
    const task=(c:TaskCommand)=>s.write(x=>x.tasks.recurring(c))
    const e=(i:number)=>s.lists.events.list(at(i),at(i+1)).find(x=>x.repeat&&x.startMin>=at(i))!
    const t=(i:number)=>s.lists.tasks.inclusive(day(i),day(i))[0]
    const draft=(i:number,title:string)=>({title,notes:'Mixed\r\n'+title,startMin:at(i)+1380,endMin:at(i)+1380+duration})
    const E=(i:number,title:string,choice?:Choice)=>({action:'following' as const,seed:e(i),date,days,draft:draft(i,title),choice})
    const T=(i:number,title:string,choice?:Choice)=>({action:'following' as const,seed:t(i),date,days,title,choice})
    const state=()=>['series','event_rules','occurrence_state','event_pins','task_series','task_rules','task_state','events']
      .map(table=>db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())
    const total=()=>db.prepare('SELECT total_changes()').pluck().get()
    event({action:'repeat',draft:draft(-1,'A'),days})
    task({action:'create',title:'A',date,planDate:day(-1),days})
    for(const [i,title] of [[3,'B'],[6,'C'],[9,'D']] as const){
      event(E(i,title));task(T(i,title))
    }
    event({action:'stop',seed:e(14),date})
    task({action:'stop',seed:t(14),date})
    for(const i of [1,5,11]){
      event({action:'complete',seed:e(i),done:true})
      task({action:'complete',seed:t(i),date,done:true})
    }
    event({action:'delete',seed:e(7)})
    task({action:'delete',seed:t(7),date})
    event({action:'edit',seed:e(8),draft:draft(10,'Moved')})
    task({action:'rename',date,seed:t(8),title:'Detached'})
    const before=state(),writes=total()
    event({...E(0,'A'),days:[...days].reverse(),draft:{...draft(0,'A'),title:' A ',notes:'Mixed\nA'}})
    task({...T(0,' A '),days:[...days].reverse()})
    task({action:'rename',seed:t(0),date,title:' A '})
    event({action:'edit',seed:e(0),draft:draft(0,'A')})
    assert.equal(total(),writes)
    assert.deepEqual(state(),before)
    assert.throws(()=>event(E(0,'X')))
    assert.throws(()=>task(T(0,'X')))
    assert.throws(()=>task({...T(0,'X','until'),date:day(1)}))
    assert.throws(()=>event({...E(0,'X','until'),date:day(1)}))
    const staleE=E(0,'Stale','all'),staleT=T(0,'Stale','all')
    assert.equal(staleE.seed.repeat?.next,at(3))
    assert.equal(staleT.seed.repeat?.next,at(3))
    for(const table of ['series','task_series']){
      db.exec("CREATE TRIGGER fault BEFORE UPDATE ON "+table+" BEGIN SELECT RAISE(ABORT,'failure'); END")
      if(table==='series')assert.throws(()=>event(E(0,'X','until')),/failure/)
      else assert.throws(()=>task(T(0,'X','until')),/failure/)
      assert.deepEqual(state(),before)
      db.exec('DROP TRIGGER fault')
    }
    event(E(0,'X','until'));task(T(0,'X','until'))
    assert.throws(()=>event(staleE));assert.throws(()=>task(staleT))
    assert.equal(e(-1).title,'A')
    assert.equal(s.lists.events.list(D,D+1).some(x=>x.title==='A'),true)
    for(const [i,title] of [[0,'X'],[1,'A'],[2,'X'],[3,'B'],[6,'C'],[9,'D']] as const){
      assert.equal(e(i).title,title);assert.equal(t(i).title,title)
    }
    assert.equal(e(5).repeat?.singleOnly,undefined)
    assert.equal(t(5).repeat?.singleOnly,undefined)
    for(const done of [true,false]){
      if(!done){
        event({action:'complete',seed:e(1),done})
        task({action:'complete',seed:t(1),date,done})
      }
      assert.equal(e(1).repeat?.singleOnly,true)
      assert.equal(t(1).repeat?.singleOnly,true)
      const snapshot=state()
      assert.throws(()=>event(E(1,'Bad','all')))
      assert.throws(()=>task(T(1,'Bad','all')))
      const forged=E(1,'Bad')
      delete forged.seed.repeat!.singleOnly
      assert.throws(()=>event(forged))
      const forgedTask=T(1,'Bad')
      delete forgedTask.seed.repeat!.singleOnly
      assert.throws(()=>task(forgedTask))
      assert.deepEqual(state(),snapshot)
    }
    assert.throws(()=>task(T(8,'Bad')))
    event(E(5,'From completed','until'));task(T(5,'From completed','until'))
    assert.equal(e(5).title,'B');assert.equal(t(5).title,'B')
    event(E(0,'Final','all'));task(T(0,'Final','all'))
    for(const i of [3,6,9,10,14]){
      assert.equal(e(i).title,'Final');assert.equal(t(i).title,'Final')
    }
    assert.equal(e(11).title,'D');assert.equal(t(11).title,'D')
    assert.equal(e(1).title,'A');assert.equal(t(1).title,'A')
    assert.equal(e(7),undefined);assert.equal(t(7),undefined)
    assert.equal(e(8),undefined);assert.equal(t(8).title,'Detached')
    assert.equal(e(15),undefined);assert.equal(t(15),undefined)
    assert.equal(e(0).repeat?.stop,at(15));assert.equal(t(0).repeat?.stop,at(15))
    assert.equal(e(0).repeat?.next,undefined);assert.equal(t(0).repeat?.next,undefined)
    const context=()=>new Contexts(db).build({purpose:'analysis',from:date,to:day(16),notes:true},date)
    const expected=context()
    assert.match(expected.text,/Moved/)
    assert.match(expected.text,/Detached/)
    const end=state()
    db.close();db=openDatabase(path);s=new PlanningService(db)
    assert.deepEqual(context(),expected)
    assert.deepEqual(state(),end)
    assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
    assert.deepEqual(db.pragma('foreign_key_check'),[])
    console.log('R5 SQLite scopes, rollback and restart OK',duration)
   }finally{db.close()}
  }
 }finally{Date.now=real}
}
