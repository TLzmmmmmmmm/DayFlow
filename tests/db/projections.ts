import assert from 'node:assert/strict'
import {join} from 'node:path'
import {openDatabase} from '../../src/main/db/connection'
import {Contexts} from '../../src/main/services/contexts'
import {bounds,localText} from '../../src/shared/civil'
import {PlanningService} from '../../src/main/services/planning-service'

export function verifyProjections(dir:string){
 const path=join(dir,'projections.sqlite'),now='2027-01-06'
 const a=bounds(now).startMin,days=[1,2,3,4,5,6,7]
 const real=Date.now
 Date.now=()=>new Date(now+'T12:00').getTime()
 let db=openDatabase(path)
 try{
   const s=new PlanningService(db)
   for(let i=0;i<2;i++)s.write(x=>x.tasks.recurring({action:'create',title:'Daily reading',date:now,days,planDate:now}))
   const seed=s.lists.tasks.inclusive('2027-01-07','2027-01-07')[0]
   s.write(x=>x.tasks.recurring({action:'complete',seed,date:now,done:true}))
   s.write(x=>x.events.series({action:'repeat',days,draft:{startMin:a+540,endMin:a+600,title:'Lab',notes:'Hidden notes'}}))
   db.close();db=openDatabase(path)
   const context=new Contexts(db)
   const d=(n:number)=>localText(a+n*1440).slice(0,10)
   for(const [i,j] of [[0,0],[-6,0],[1,7],[-1,2]]){
     for(const purpose of ['planning','calendar','analysis'] as const){
       const {counts,text}=context.build({from:d(i),to:d(j),purpose,notes:false},now)
       assert.doesNotMatch(text,/Hidden notes/)
       if(purpose==='calendar'){
         assert.doesNotMatch(text,/Daily reading|"repeat"|"completed"/)
         continue
       }
       assert.match(text,/"repeat":\s*"Every Mon/)
       const candidate=purpose==='planning'&&i>0?2:0
       assert.equal(counts.candidates,candidate)
       const size=j-Math.max(i,0)+1
       assert.equal(text.split('Daily reading').length-1,size*2+candidate)
       assert.equal(text.split('"repeat"').length-1,size*3+candidate)
       if(j>=1)assert.match(text,/"completed":\s*true/)
     }
   }
   assert.throws(()=>context.build({from:now,to:d(7000),purpose:'analysis',notes:false},now))
   assert.equal(context.build({from:now,to:d(7000),purpose:'calendar',notes:false},now).counts.events,7001)
   console.log('R4 C01 four ranges, three purposes, combined budget OK')
 }finally{db.close();Date.now=real}
}
