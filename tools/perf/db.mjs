import process from 'node:process'
import {fixture,openDatabase,Events,Tasks,EndDates,log,day,base,hash,sizes,verify} from './fixture.mjs'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
const now=()=>performance.now()
function trace(db,run){
 const prepare=db.prepare,plans=new Map()
 const m={prepare:0,execute:0,rows:0,prepareMs:0,executeMs:0}
 db.prepare=function(sql){
  const t=now(),s=prepare.call(db,sql)
  m.prepareMs+=now()-t
  m.prepare++
  for(const op of ['get','all','iterate','run']){
   const original=s[op]
   s[op]=(...args)=>{
    plans.set(sql,args)
    m.execute++
    const t=now(),value=original.apply(s,args)
    m.executeMs+=now()-t
    if(op==='iterate')return (function*(){
     for(;;){
      const t=now(),item=value.next()
      m.executeMs+=now()-t
      if(item.done)return
      m.rows++
      yield item.value
     }
    })()
    m.rows+=op==='all'?value.length:Number(op==='get'&&!!value)
    return value
   }
  }
  return s
 }
 try{
  const t=now()
  run()
  m.syncMs=now()-t
 }finally{db.prepare=prepare}
 m.residualMs=m.syncMs-m.prepareMs-m.executeMs
 m.plans=[...plans].map(([q,args])=>[q,db.prepare('EXPLAIN QUERY PLAN '+q).all(...args)])
 return m
}
const [mode='all',target]=process.argv.slice(2)
assert(['all','scale','a03'].includes(mode))
assert(!target||Object.hasOwn(sizes,target))
function bench(size,kind){
 const {file}=fixture(size,kind)
 let db=openDatabase(file)
 const a=base,b=a+1440
 const operations={events:()=>new Events(db).list(a,b),tasks:()=>new Tasks(db).inclusive(day(0),day(0)),manage:()=>new EndDates(db).list()}
 for(const [name,run] of Object.entries(operations)){
  const samples=[]
  let rows
  for(let i=0;i<31;i++){
   const t=now()
   rows=run()
   samples.push(now()-t)
  }
  if(kind!=='mixed')assert.equal(rows.length,0)
  log({size,kind,name,count:rows.length,dynamic:rows.filter(r=>r.repeat).length,first:samples.shift(),samples,trace:trace(db,run)})
 }
 if(kind==='mixed'){
  const capture=d=>[new Events(db).list(a+d*1440,b+d*1440),new Tasks(db).inclusive(day(d),day(d))]
  const before=hash(capture(0))
  db.close()
  db=openDatabase(file)
  assert.equal(hash(capture(0)),before)
  const dates=new Set([-365,-1826,-30,-28,-26,-1,0,1,2,3,4,5,6,7,8])
  for(const table of ['series','task_series']){
   for(const {stop} of db.prepare('SELECT stop FROM '+table+' WHERE stop IS NOT NULL LIMIT 6').all())
    for(const delta of [-7,-5,-3,-2,-1,0,1,2])dates.add((stop-base)/1440+delta)
  }
  for(const d of dates)log({size,d,digest:hash(capture(d))})
  log({size,origins:hash(db.prepare('SELECT * FROM event_origins').all()),catalogue:hash(operations.manage())})
  if(size==='backlog'||size==='y5'){
   const tasks=new Tasks(db)
   const start=now(),moved=db.transaction(()=>tasks.rollover(day(1))).immediate()
   log({size,moved,midnightMs:now()-start})
   assert.equal(db.prepare('SELECT count(*) FROM tasks WHERE completed=0 AND plan_date<?').pluck().get(day(1)),0)
  }
  verify(db)
 }
 db.close()
}
if(mode!=='scale')for(const n of [0,10,100,500,1000,5000])for(const kind of ['end','stop','deleted'])bench(n,kind)
if(mode!=='a03')for(const size of target?[target]:Object.keys(sizes))bench(size,'mixed')
