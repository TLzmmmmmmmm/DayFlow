import {EndDates} from '../../src/main/db/end-dates'
import {Contexts} from '../../src/main/services/contexts'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {bounds,localText} from '../../src/shared/civil'
import {openDatabase} from '../../src/main/db/connection'
import {PlanningService} from '../../src/main/services/planning-service'
import type {Choice} from '../../src/shared/following'
import type {SeriesCommand,TaskCommand} from '../../src/shared/schemas'

export function verifyEnds(dir:string){
 const real=Date.now,date='2027-01-06',D=bounds(date).startMin
 const days=[1,2,3,4,5,6,7]
 const at=(i:number)=>D+i*1440
 const day=(i:number)=>localText(at(i)).slice(0,10)
 Date.now=()=>new Date(date+'T12:00').getTime()
 try{
  for(const duration of [120,1560,3300]){
   const path=join(dir,'ends'+duration+'.sqlite')
   let db=openDatabase(path),s=new PlanningService(db)
   try{
    const event=(c:SeriesCommand)=>s.write(x=>x.events.series(c))
    const task=(c:TaskCommand)=>s.write(x=>x.tasks.recurring(c))
    const e=(i:number)=>s.lists.events.list(at(i),at(i+1)).find(x=>x.repeat&&x.startMin>=at(i))!
    const t=(i:number)=>s.lists.tasks.inclusive(day(i),day(i))[0]
    const draft=(i:number,title:string)=>({title,notes:'Mixed\r\n'+title,startMin:at(i)+1380,endMin:at(i)+1380+duration})
    const E=(i:number,title:string,choice?:Choice)=>({action:'following' as const,seed:e(i),date,days,draft:draft(i,title),choice})
    const T=(i:number,title:string,choice?:Choice)=>({action:'following' as const,seed:t(i),date,days,title,choice})
    event({action:'repeat',draft:draft(-1,'A'),days})
    task({action:'create',title:'A',date,planDate:day(-1),days})
    for(const [i,title] of [[3,'B'],[6,'C'],[9,'D']] as const){
      event(E(i,title));task(T(i,title))
    }
    event({action:'complete',seed:e(7),done:true})
    task({action:'complete',seed:t(7),date,done:true})
    event({action:'stop',seed:e(2),date})
    task({action:'stop',seed:t(2),date})
    event({action:'complete',seed:e(7),done:false})
    task({action:'complete',seed:t(7),date,done:false})
    const hidden=()=>['event_rules','task_rules'].map(table=>db.prepare('SELECT * FROM '+table+' WHERE since>=? ORDER BY since').all(at(3)))
    const original=hidden()
    assert.deepEqual(original.map(a=>a.length),[3,3])
    assert.equal(e(0).repeat?.next,undefined)
    assert.equal(t(0).repeat?.next,undefined)
    event(E(0,'New'));task(T(0,'New'))
    console.log('D05 hidden rules before/after following',original.map(a=>a.length),hidden().map(a=>a.length))
    assert.deepEqual(hidden(),original)
    const ends=()=>new EndDates(db)
    const read=(kind:'event'|'task')=>{
      const {id}=ends().list().find(x=>x.kind===kind)!
      return ends().read({id,kind})
    }
    const set=(n:number|null)=>{
      for(const kind of ['event','task'] as const)ends().save(read(kind),n===null?null:day(n))
    }
    const total=()=>db.prepare('SELECT total_changes()').pluck().get()
    const count=total()
    set(2)
    assert.equal(total(),count)
    assert.equal(e(3),undefined);assert.equal(t(3),undefined)
    const key=e(0).id,color=e(0).colorKey
    for(const kind of ['event','task'] as const){
      const seed=read(kind)
      assert.throws(()=>ends().save({...seed,guard:'invalid'},null))
      assert.throws(()=>ends().save({...seed,date:day(1)},null))
      assert.throws(()=>ends().save(seed,day(-1)))
      assert.throws(()=>ends().save(seed,'2027-02-30'))
      const table=kind==='event'?'series':'task_series'
      db.exec("CREATE TRIGGER fail BEFORE UPDATE ON "+table+" BEGIN SELECT RAISE(ABORT,'fail'); END")
      assert.throws(()=>ends().save(seed,null),/fail/)
      assert.deepEqual(read(kind),seed)
      db.exec('DROP TRIGGER fail')
      ends().save(seed,day(3))
      assert.throws(()=>ends().save(seed,null))
    }
    assert.equal(e(3).title,'B');assert.equal(t(3).title,'B')
    assert(!e(4)&&!t(4))
    assert.equal(e(3).endMin,at(3)+1380+duration)
    assert(s.lists.events.list(at(4),at(5)).some(x=>x.id===e(3).id))
    set(5)
    event(E(0,'Until','until'));task(T(0,'Until','until'))
    assert.deepEqual(hidden(),original)
    event(E(0,'All','all'));task(T(0,'All','all'))
    assert.deepEqual(hidden(),original.map(x=>x.slice(1)))
    assert.equal(e(3).title,'All');assert.equal(t(3).title,'All')
    set(null)
    for(const x of [e(7),t(7)]){
      assert.equal(x.completed,false);assert.equal(x.repeat?.singleOnly,true);assert.equal(x.title,'C')
    }
    assert.equal(e(0).id,key);assert.equal(e(9).colorKey,color)
    assert.equal(e(9).title,'D');assert.equal(t(9).title,'D')
    event({action:'edit',seed:e(10),draft:draft(12,'Moved')})
    task({action:'rename',seed:t(10),date,title:'Renamed'})
    event({action:'delete',seed:e(11)});task({action:'delete',seed:t(11),date})
    const old=read('event')
    event({action:'complete',seed:e(13),done:true})
    task({action:'complete',seed:t(13),date,done:true})
    assert.throws(()=>ends().save(old,day(2)))
    const before=read('event')
    db.exec("CREATE TRIGGER rollback BEFORE UPDATE ON series BEGIN SELECT RAISE(ABORT,'rollback'); END")
    assert.throws(()=>ends().save(before,day(2)),/rollback/)
    db.exec('DROP TRIGGER rollback')
    assert.deepEqual(read('event'),before)
    set(2)
    for(const purpose of ['planning','analysis','calendar'] as const){
      const {text}=new Contexts(db).build({purpose,from:day(1),to:day(14),notes:false},date)
      if(purpose==='calendar')assert(!text.includes('repeatEndDate'))
      else assert.match(text,/"repeatEndDate":\s*"2027-01-08"/)
      assert(!text.includes('Mixed'))
    }
    db.close();db=openDatabase(path);s=new PlanningService(db)
    set(null)
    assert(!e(10)&&!e(11)&&!t(11))
    assert.equal(t(10).title,'Renamed')
    assert(s.lists.events.list(at(12),at(13)).some(x=>x.title==='Moved'))
    for(const x of [e(13),t(13)])assert(x.completed&&x.repeat?.singleOnly)
    assert.equal(e(0).id,key)
    // Conversion, first matching day, sparse exceptions and mixed ordering.
    const base=day(20),plan=at(20),nextDay=day(21)
    const only=[new Date(nextDay+'T00:00Z').getUTCDay()||7]
    const input={action:'create' as const,title:'Weekly',date,planDate:base,days:only}
    const create={action:'repeat' as const,draft:draft(20,'Weekly'),days:only}
    assert.throws(()=>task({...input,endDate:base}))
    assert.throws(()=>event({...create,endDate:base}))
    task({...input,endDate:nextDay});event({...create,endDate:day(22)})
    assert.equal(s.lists.tasks.inclusive(base,day(28)).filter(x=>x.title==='Weekly').length,1)
    assert.equal(s.lists.events.list(plan,at(29)).filter(x=>x.title==='Weekly').length,1)
    // R07: editing must enforce the same first weekday as creation, even via IPC.
    const weekly=(kind:'task'|'event')=>{
      const row=ends().list().find(x=>x.kind===kind&&x.title==='Weekly')!
      return ends().read({kind,id:row.id})
    }
    for(const kind of ['task','event'] as const){
      const seed=weekly(kind),changes=total()
      assert.throws(()=>ends().save(seed,base))
      assert.equal(total(),changes)
      assert.deepEqual(weekly(kind),seed)
      ends().save(seed,nextDay)
    }
    db.close();db=openDatabase(path);s=new PlanningService(db)
    for(const kind of ['task','event'] as const)assert.equal(weekly(kind).stop,at(22))
    const once=s.write(r=>r.tasks.create({title:'Once',planDate:base}))
    task({action:'convert',date,seed:once,title:'Once',days,endDate:base})
    const rows=s.lists.tasks.inclusive(base,base)
    const item=rows.find(x=>x.title==='Once')!
    assert.equal(item.repeat?.stop,at(21))
    task({action:'delete',seed:item,date})
    const orphan=ends().list().find(x=>x.title==='Once')!
    ends().save(ends().read({kind:'task',id:orphan.id}),null)
    assert(!s.lists.tasks.inclusive(base,base).some(x=>x.title==='Once'))
    assert(s.lists.tasks.inclusive(nextDay,nextDay).some(x=>x.title==='Once'))
    const ordinary=s.write(r=>r.tasks.create({title:'D',planDate:day(15)}))
    const mixed=s.lists.tasks.inclusive(day(15),day(15))
    const order=[ordinary.id,...mixed.filter(x=>x.repeat).map(x=>x.id)]
    task({action:'order',date,planDate:day(15),expected:mixed,ids:order})
    const root=()=>ends().read({kind:'task',id:t(9).id.split('@')[0]})
    ends().save(root(),day(14))
    const expired=root()
    Date.now=()=>new Date(day(18)+'T12:00').getTime()
    assert.throws(()=>ends().save(expired,null))
    ends().save(root(),null)
    assert.deepEqual(s.lists.tasks.inclusive(day(15),day(15)).map(x=>x.id),order)
    assert.equal(s.write(r=>r.tasks.rollover(day(18))),1)
    assert.equal(t(15).originalDate,day(15))
    assert.equal(t(15).planDate,day(15))
    assert(s.lists.tasks.inclusive(day(18),day(18)).some(x=>x.id===ordinary.id))
    Date.now=()=>new Date(date+'T12:00').getTime()
    const context=new Contexts(db).build({purpose:'planning',from:day(1),to:day(14),notes:false},date)
    assert(context.counts.candidates&&context.counts.completedRepeats)
    assert.match(context.text,/"repeatEndDate":\s*null/)
    const plain=s.write(r=>r.events.create(draft(31,'Convert me')))
    assert.throws(()=>event({action:'repeat',seed:plain,draft:draft(31,'Convert me'),days,endDate:day(30)}))
    const converted=event({action:'repeat',seed:plain,draft:draft(31,'Convert me'),days,endDate:day(31)})
    assert.equal(converted?.repeat?.stop,at(32))
    // Jan 26 (Tue) is the anchor. A Friday rule ends before Friday.
    // Jan 28 (Thu) is initially hidden but remains the first rule slot.
    const start=day(20),label='R07 gap'
    const gap=event({action:'repeat',draft:draft(20,label),days})!
    const gapTask=task({action:'create',title:label,date,planDate:start,days}).find(x=>x.title===label)!
    const gapE=(i:number)=>s.lists.events.list(at(i),at(i+1)).find(x=>x.id===gap.id.split('@')[0]+'@'+day(i))!
    const gapT=(i:number)=>s.lists.tasks.inclusive(day(i),day(i)).find(x=>x.id===gapTask.id.split('@')[0]+'@'+day(i))!
    const gapRead=(kind:'event'|'task')=>ends().read({kind,id:(kind==='task'?gapTask:gap).id.split('@')[0]})
    event({action:'following',seed:gapE(22),date,days:[4],draft:draft(22,'Later')})
    task({action:'following',seed:gapT(22),date,days:[4],title:'Later'})
    event({action:'stop',seed:gapE(20),date})
    task({action:'stop',seed:gapT(20),date})
    event({action:'following',seed:gapE(20),date,days:[5],draft:draft(20,label)})
    task({action:'following',seed:gapT(20),date,days:[5],title:label})
    for(const kind of ['event','task'] as const){
      const seed=gapRead(kind),changes=total()
      assert.equal(seed.minimum,at(22))
      ends().save(seed,start)
      assert.throws(()=>ends().save(seed,day(21)))
      assert.throws(()=>ends().save({...seed,minimum:at(20)},day(21)))
      assert.equal(total(),changes)
      ends().save(seed,day(22))
    }
    assert.equal(gapE(22).title,'Later')
    assert.equal(gapT(22).title,'Later')
    event({action:'delete',seed:gapE(22)})
    task({action:'delete',date,seed:gapT(22)})
    for(const kind of ['event','task'] as const){
      const seed=gapRead(kind)
      assert.equal(seed.minimum,at(22))
      ends().save(seed,null)
      ends().save(gapRead(kind),day(22))
      ends().save(gapRead(kind),null)
    }
    assert(!gapE(22)&&!gapT(22))
    assert.equal(gapE(29).title,'Later')
    assert.equal(gapT(29).title,'Later')
    console.log('R07 hidden first slot, stale minimum, exclusion and restoration OK',duration)
    assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
    assert.deepEqual(db.pragma('foreign_key_check'),[])
    console.log('D01-D12 R6 restoration, hidden ranges and pins OK',duration)
   }finally{db.close()}
  }
 }finally{Date.now=real}
}
