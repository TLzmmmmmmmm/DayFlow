import type Database from 'better-sqlite3'
import {endDate} from '../../shared/end-date'
import {ruleText} from '../../shared/recurrence'
import {toolCapacity} from '../db/series'
import {createHash} from 'node:crypto'
import {PlanningService} from './planning-service'
import {bounds,localText,today} from '../../shared/civil'
import {prompt,type Query} from '../../shared/context'
import type {Task} from '../../shared/types'

const key='personalPlanningPreferences'
const taskFields=({title,planDate,repeat,completed}:Task)=>({
 title,planDate,...(repeat?{repeat:ruleText(repeat.days),repeatEndDate:endDate(repeat.stop),completed}:{})
})

export class Contexts {
 private lists:PlanningService['lists']
 constructor(private db:Database.Database){this.lists=new PlanningService(db).lists}
 get():string{
   const raw=this.db.prepare('SELECT value_json FROM settings WHERE key=?').pluck().get(key)
   if(raw===undefined)return ''
   const value=JSON.parse(String(raw))
   if(typeof value!=='string')throw Error('Invalid preferences')
   return value
 }
 save(text:string){
   this.db.prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json')
     .run(key,JSON.stringify(text.trim()?text:''))
 }
 build(q:Query,now=today()){
   return this.db.transaction(()=>{
     const start=bounds(q.from).startMin,end=bounds(q.to).endMin
     const calendar=q.purpose==='calendar',analysis=q.purpose==='analysis'
     const events=this.lists.events.list(start,end,toolCapacity).map(e=>({
       title:e.title,start:localText(e.startMin).replace('T',' '),end:localText(e.endMin).replace('T',' '),
       ...(!calendar?{completed:e.completed,...(e.repeat?{repeat:ruleText(e.repeat.days),repeatEndDate:endDate(e.repeat.stop)}:{})}:{}),...(q.notes&&e.notes?{notes:e.notes}:{})
     }))
     const counts={events:events.length,tasks:0,completedRepeats:0,candidates:0,goals:0,preferences:false}
     const data:Record<string,unknown>={events}
     if(!calendar){
       const all=this.lists.tasks.inclusive(q.from,q.to,toolCapacity-events.length)
       const tasks=all.filter(t=>analysis||!t.completed)
       if(!analysis){
         const finished=all.filter(t=>t.repeat&&t.completed)
         counts.completedRepeats=finished.length
         if(finished.length)data.completedRecurringTasks=finished.map(taskFields)
       }
       counts.tasks=tasks.length
       data.tasks=tasks.map(t=>analysis?{...taskFields(t),originalDate:t.originalDate,completed:t.completed}:taskFields(t))
       const goals=this.lists.goals.list().filter(g=>analysis||!g.steps.length||g.steps.some(s=>s.completedAtMs===null))
       counts.goals=goals.length
       data.currentGoals=goals.map(g=>({title:g.title,progressPercent:g.progress,
         steps:g.steps.filter(s=>analysis||s.completedAtMs===null)
           .map(s=>analysis?{title:s.title,completed:s.completedAtMs!==null}:{title:s.title})}))
       if(!analysis){
         if(q.to>now&&q.from>now){
           const listed=new Set(tasks.map(t=>t.id))
           const extra=this.lists.tasks.inclusive(now,now,toolCapacity-events.length-all.length).filter(t=>!t.completed&&!listed.has(t.id))
           counts.candidates=extra.length
           if(extra.length)data.todayCandidates=extra.map(taskFields)
         }
         const prefs=this.get()
         counts.preferences=!!prefs
         if(prefs)data.preferences=prefs
       }
     }
     const text=prompt(q.purpose,q,data)
     const token=createHash('sha256').update(text).digest('hex')
     return {counts,token,text}
   })()
 }
}
