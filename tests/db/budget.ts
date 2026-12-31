import assert from 'node:assert/strict'
import {openDatabase} from '../../src/main/db/connection'
import {bounds,afterLastMinute} from '../../src/shared/civil'
import {Contexts} from '../../src/main/services/contexts'
import {SeriesStore} from '../../src/main/db/series'
import {Imports} from '../../src/main/services/imports'

export function verifyBudget(){
 const db=openDatabase(':memory:')
 const start=bounds('2027-01-05').startMin+540
 db.prepare("INSERT INTO series(id,first,duration,days,title,notes,colorKey,createdAtMs,stop,revision,deleted_on) VALUES ('s',?,1560,'[1,2,3,4,5,6,7]','Lab','',1,0,NULL,1,NULL)").run(start)
 const state=new SeriesStore(db),c=new Contexts(db),i=new Imports(db)
 const end=(n:number)=>new Date((start+(n-1)*1440)*60000).toISOString().slice(0,10)
 const ctx={from:'2027-01-05',to:end(20000),purpose:'planning' as const,notes:false}
 const raw=(n:number)=>ctx.from+'\n09:00-09:00+'+n+' Long'
 const bench=(label:string,fn:()=>void)=>{
   const t=performance.now(),heap=process.memoryUsage().heapUsed
   fn()
   console.log('Q113',label,'ms',performance.now()-t,'heap delta',process.memoryUsage().heapUsed-heap,'rss',process.memoryUsage().rss)
 }
 bench('26h self overlap',()=>{
   const both=state.list(start+1440,start+1440+60)
   assert.deepEqual(both.map(e=>e.startMin),[start,start+1440])
 })
 bench('20k',()=>{
   assert.equal(c.build(ctx).counts.events,20000)
   assert.equal(i.inspect(raw(20000)).existing.length,20000)
 })
 bench('20001',()=>{
   assert.throws(()=>c.build({...ctx,to:end(20001)}),/Too many/)
   assert.throws(()=>i.inspect(raw(20001)),/Too many/)
   assert.equal(state.list(start,start+20001*1440).length,20001)
 })
 const save=db.prepare('INSERT INTO occurrence_state VALUES (?,?,?,1)')
 for(const [n,status] of [[3,'done'],[5,'open'],[7,'excluded']] as const)save.run('s',start+n*1440,status)
 const stop=db.prepare("UPDATE series SET stop=?,revision=revision+1 WHERE id='s'")
 for(const n of [3,2,1]){
   stop.run(start+n*1440)
   bench('shrink '+n,()=>{
     const protectedRows=state.list(start+3*1440,start+8*1440).filter(x=>x.startMin>=start+3*1440)
     assert.deepEqual(protectedRows.map(x=>x.completed),[true,false])
     assert.equal(state.list(start+6*1440,start+6*1440+119).length,1)
     assert.equal(state.list(start+6*1440+120,start+7*1440).length,0)
   })
 }
 bench('stopped to 9999',()=>assert.equal(state.list(start,afterLastMinute).length,3))
 db.close()
}
