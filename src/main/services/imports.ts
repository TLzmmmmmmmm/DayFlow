import type Database from 'better-sqlite3'
import {toolCapacity,RangeCapacity} from '../db/series'
import {createHash} from 'node:crypto'
import {compare,parseBatch,windows,type Decisions} from '../../shared/quick-input'
import {PlanningService} from './planning-service'
import type {ScheduleEvent} from '../../shared/schedule'

export class Imports {
 private service:PlanningService
 constructor(private db:Database.Database){this.service=new PlanningService(db)}

 private snapshot(raw:string){
   const {rows,errors}=parseBatch(raw)
   if(errors.length)throw Error('Invalid import')
   const events=new Map<string,ScheduleEvent>()
   for(const {a,b} of windows(rows)){
     for(const item of this.service.lists.events.list(a,b,toolCapacity))events.set(item.id,item)
     if(events.size>toolCapacity)throw new RangeCapacity('Too many events')
   }
   const values=[...events.values()]
   // Includes occurrence identity, completion, revision and the exact original draft.
   const token=createHash('sha256').update(JSON.stringify([raw,values])).digest('hex')
   const existing=values.map(({title,startMin,endMin})=>({title,startMin,endMin}))
   return {rows,existing,token}
 }

 inspect(raw:string){
   return this.db.transaction(()=>this.snapshot(raw))()
 }

 commit(raw:string,token:string,choices:Decisions){
   return this.service.write(({events})=>{
     const fresh=this.snapshot(raw)
     const none={created:0,duplicates:0,skipped:0}
     if(token!==fresh.token)return {...none,status:'stale' as const}
     const plan=compare(fresh.rows,fresh.existing,choices,token)
     if(plan.pending)return {...none,status:'pending' as const}
     for(const {title,startMin,endMin} of plan.accepted){
       events.create({title,startMin,endMin,notes:''})
     }
     return {status:'done' as const,created:plan.accepted.length,duplicates:plan.duplicates,skipped:plan.skipped}
   })
 }
}
