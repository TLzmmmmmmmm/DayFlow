import {preservesGroups} from '../../shared/task-order'
import { randomUUID } from 'node:crypto'
import type { Task } from '../../shared/types'
import { taskDraft, dateRange, day, id } from '../../shared/schemas'
import { Repository, TitleConflict } from './rows'

const columns = 'SELECT id,title,original_date AS originalDate,plan_date AS planDate,sort_order AS sortOrder,completed FROM tasks'
type Draft = Pick<Task,'title'|'planDate'>
function task(row: unknown): Task {
  if (!row) throw new TaskConflict()
  const item = row as Task
  return {...item,completed:Boolean(item.completed)}
}

import {endBoundary} from '../../shared/end-date'
import {firstMatch} from '../../shared/recurrence'
import {sameTask} from '../../shared/following'
import {isDeepStrictEqual} from 'node:util'
import {bounds,localText,today,firstMinute} from '../../shared/civil'
import {earlierStop,weekday} from '../../shared/recurrence'
import {recurringTask,type TaskCommand} from '../../shared/schemas'
import {RangeCapacity} from './series'

interface Root {deleted_on:string|null,cleared_before:number|null,id:string,first:number,original:string,stop:number|null,revision:number}
interface Rule {since:number,days:string,title:string}
interface Saved {start:number,status:'done'|'open'|'excluded',title:string|null,days:string|null}

function byDate<T>(items:T[],key:(t:T)=>string){
 const map=new Map<string,T[]>()
 for(const t of items){
   const d=key(t)
   if(!map.has(d))map.set(d,[])
   map.get(d)!.push(t)
 }
 return map
}

export class Tasks extends Repository {
  private rules(key:string){
    return this.db.prepare('SELECT * FROM task_rules WHERE series_id=? ORDER BY since').all(key) as Rule[]
  }
  inclusive(from:string,to:string,limit=Infinity) {
    const a=bounds(day.parse(from)).startMin,b=bounds(day.parse(to)).endMin
    if(a>=b)throw Error('Invalid range')
    const ordinary=this.db.prepare(columns+' WHERE plan_date>=? AND plan_date<=? ORDER BY plan_date,sort_order,id LIMIT ?')
      .all(from,to,Number.isFinite(limit)?limit+1:-1).map(task)
    if(ordinary.length>limit)throw new RangeCapacity()
    const items:Task[]=[]
    this.visit(a,b,task=>{
      if(items.length+ordinary.length>=limit)throw new RangeCapacity()
      items.push(task)
    })
    if(!items.length)return ordinary
    return this.ordered(items,ordinary,from,to)
  }
  countBefore(boundary:number){
    let count=0
    this.visit(firstMinute,boundary,()=>count++)
    return count
  }
  private visit(a:number,b:number,append:(task:Task)=>void){
    const saved=this.db.prepare('SELECT * FROM task_state WHERE series_id=? AND start>=? AND start<? ORDER BY start')
    // Protected or renamed instances may still be visible after the stop.
    const roots=this.db.prepare(`SELECT s.* FROM task_series s WHERE s.first<? AND (
      s.stop IS NULL OR s.stop>? OR EXISTS (
        SELECT 1 FROM task_state t WHERE t.series_id=s.id AND t.start>=? AND t.start<?
          AND t.title IS NOT NULL AND t.status!='excluded'))
      ORDER BY s.rowid`).iterate(b,a,a,b) as Iterable<Root>
    for(const root of roots){
      const floor=Math.max(a,root.cleared_before??root.first)
      if(floor>=b)continue
      const rules=this.rules(root.id).map(r=>({...r,days:JSON.parse(r.days) as number[]}))
      const states=new Map((saved.all(root.id,floor,b) as Saved[]).map(s=>[s.start,s]))
      const emit=(n:number,r:typeof rules[number],s?:Saved,next?:number)=>{
        if(s?.status==='excluded')return
        const planDate=localText(n).slice(0,10)
        append({id:root.id+'@'+planDate,planDate,originalDate:n===root.first?root.original:planDate,
          title:s?.title??r.title,completed:s?.status==='done',sortOrder:0,
          repeat:{days:s?.days?JSON.parse(s.days):r.days,revision:root.revision,stop:root.stop,
            ...(root.deleted_on?{deleted:true,singleOnly:true}:s?.title!=null?{singleOnly:true}:next!==undefined&&(root.stop===null||next<root.stop)?{next}:{})}})
      }
      for(const [i,r] of rules.entries()){
        const end=Math.min(b,root.stop??b,rules[i+1]?.since??b)
        for(let n=Math.max(floor,r.since);n<end;n+=1440){
          if(!r.days.includes(weekday(n)))continue
          const s=states.get(n)
          emit(n,r,s,rules[i+1]?.since)
          states.delete(n)
        }
      }
      // Renamed and protected occurrences keep their own title and weekdays.
      for(const s of states.values())if(s.title!==null)emit(s.start,rules[0],s)
    }
  }
  private ordered(items:Task[],ordinary:Task[],from:string,to:string){
    const manual=new Map((this.db.prepare('SELECT * FROM task_order WHERE day BETWEEN ? AND ?').all(from,to) as
      {day:string,keys_json:string}[]).map(r=>[r.day,JSON.parse(r.keys_json) as string[]]))
    const groups=byDate([...items,...ordinary],t=>t.planDate)
    return [...groups.keys()].sort().flatMap(date=>{
      const rows=groups.get(date)!
      const keys=manual.get(date)
      if(!keys)return rows
      const pending=new Map(rows.map(t=>[t.id,t]))
      const kept:Task[]=[]
      for(const k of keys){
        const t=pending.get(k)
        if(t){kept.push(t);pending.delete(k)}
      }
      const extra=[...pending.values()]
      kept.splice(kept.findLastIndex(t=>!!t.repeat)+1,0,...extra.filter(t=>t.repeat))
      return kept.concat(extra.filter(t=>!t.repeat))
    })
  }
  list(start:string,end:string) {
    dateRange.parse([start,end])
    return this.inclusive(start,localText(bounds(end).startMin-1440).slice(0,10))
  }
  // Called within the same immediate write transaction as the resulting list.
  recurring(input:TaskCommand){
    const c=recurringTask.parse(input)
    const date='seed' in c?c.seed.planDate:c.planDate
    const n=bounds(date).startMin
    if(c.date!==today())throw new OrderConflict()
    const rows=this.inclusive(date,date)
    if('seed' in c&&!isDeepStrictEqual(rows.find(t=>t.id===c.seed.id),c.seed))throw new OrderConflict()
    if(c.action==='order'){
      if(!isDeepStrictEqual(c.expected,rows)||!preservesGroups(rows,c.ids))throw new OrderConflict()
      this.db.prepare('INSERT INTO task_order VALUES (?,?) ON CONFLICT(day) DO UPDATE SET keys_json=excluded.keys_json')
        .run(date,JSON.stringify(c.ids))
      c.ids.forEach((k,i)=>{if(!k.includes('@'))this.change('UPDATE tasks SET sort_order=? WHERE id=? AND plan_date=?',i,k,date)})
    }else if(c.action==='create'||c.action==='convert'){
      const seed=c.action==='convert'?c.seed:undefined
      if(seed&&(seed.repeat||date<c.date||!c.days.includes(weekday(n))))throw new OrderConflict()
      const key=randomUUID()
      const stop=endBoundary(c.endDate??null,firstMatch(n,c.days))
      if(seed)this.delete(seed.id,seed)
      this.change('INSERT INTO task_series(id,first,original,stop) VALUES(?,?,?,?)',key,n,seed?.originalDate??date,stop)
      this.change('INSERT INTO task_rules VALUES(?,?,?,?)',key,n,JSON.stringify(c.days),c.title)
      if(seed?.completed)this.change("INSERT INTO task_state VALUES(?,?,'done',NULL,NULL)",key,n)
      if(seed){
        const prior=this.db.prepare('SELECT keys_json FROM task_order WHERE day=?').pluck().get(date)
        if(prior)this.change('UPDATE task_order SET keys_json=? WHERE day=?',
          JSON.stringify((JSON.parse(String(prior)) as string[]).map(k=>k===seed.id?key+'@'+date:k)),date)
      }
    }else{
      const t=c.seed
      if(!t.repeat)throw new OrderConflict()
      const {stop,revision}=t.repeat
      const key=id.parse(t.id.split('@')[0])
      if(c.action==='following'||c.action==='stop'){
        if(t.repeat.deleted)throw new OrderConflict()
        const cutoff=c.action==='following'?n:earlierStop(n,c.date,stop)
        if(cutoff===null||cutoff<bounds(c.date).startMin||(stop!==null&&cutoff>=stop))throw new OrderConflict()
        const {singleOnly,next}=t.repeat
        let until:number|null=stop
        if(c.action==='following'){
          if(singleOnly)throw new OrderConflict()
          if(sameTask(t,c.title,c.days))return rows
          if((next!==undefined)!==(c.choice!==undefined))throw new OrderConflict()
          if(c.choice==='until')until=next!
        }
        this.freeze(key,cutoff,until)
        if(c.action==='following'){
          this.db.prepare('DELETE FROM task_rules WHERE series_id=? AND since>=? AND (? IS NULL OR since<?)')
            .run(key,n,until,until)
          this.change('INSERT INTO task_rules VALUES(?,?,?,?)',key,n,JSON.stringify(c.days),c.title)
        }else this.change('UPDATE task_series SET stop=? WHERE id=?',cutoff,key)
      }else if(c.action==='rename'){
        if(sameTask(t,c.title))return rows
        this.change(`INSERT INTO task_state VALUES(?,?,?,?,?) ON CONFLICT(series_id,start)
          DO UPDATE SET title=excluded.title,days=excluded.days`,key,n,t.completed?'done':'open',c.title,JSON.stringify(t.repeat.days))
      }else{
        this.change(`INSERT INTO task_state VALUES(?,?,?,NULL,NULL) ON CONFLICT(series_id,start)
          DO UPDATE SET status=excluded.status`,key,n,c.action==='delete'?'excluded':c.done?'done':'open')
      }
      this.change('UPDATE task_series SET revision=revision+1 WHERE id=? AND revision=?',key,revision)
    }
    return this.inclusive(date,date)
  }
  private freeze(key:string,from:number,until:number|null){
    const rules=this.rules(key)
    const done=this.db.prepare("SELECT start FROM task_state WHERE series_id=? AND start>=? AND status='done' AND title IS NULL AND (? IS NULL OR start<?)")
      .all(key,from,until,until) as {start:number}[]
    for(const x of done){
      const r=rules.findLast(r=>r.since<=x.start)!
      this.change('UPDATE task_state SET title=?,days=? WHERE series_id=? AND start=?',r.title,r.days,key,x.start)
    }
  }
  setEnd(key:string,stop:number|null,revision:number){
    if(stop!==null)this.freeze(key,stop,null)
    this.change('UPDATE task_series SET stop=?,revision=revision+1 WHERE id=? AND revision=?',stop,key,revision)
  }
  private get(key:string) {
    return task(this.db.prepare(columns+' WHERE id=?').get(id.parse(key)))
  }
  private position(date:string) {
    return this.db.prepare('SELECT coalesce(max(sort_order)+1,0) FROM tasks WHERE plan_date=?').pluck().get(date)
  }
  create(input:Draft) {
    const {title,planDate} = taskDraft.parse(input)
    const key = randomUUID()
    this.change('INSERT INTO tasks VALUES (?,?,?,?,?,0)',key,title,planDate,planDate,this.position(planDate))
    return this.get(key)
  }
  update(key:string, patch:Pick<Draft,'title'>, expected:Draft) {
    const current=this.get(key)
    if(current.planDate!==expected.planDate)throw new TaskConflict()
    if(current.title!==expected.title && current.title!==patch.title)throw new TitleConflict(current.title)
    const name=taskDraft.pick({title:true}).parse(patch)
    this.change('UPDATE tasks SET title=? WHERE id=?',name.title,id.parse(key))
    return this.get(key)
  }
  setCompleted(key:string, done:boolean, expected:Pick<Task,'completed'|'planDate'>) {
    const current=this.get(key)
    if(current.planDate!==expected.planDate || current.completed!==expected.completed)throw new TaskConflict()
    if (typeof done !== 'boolean') throw new TypeError()
    this.change('UPDATE tasks SET completed=? WHERE id=?',Number(done),id.parse(key))
    return this.get(key)
  }
  delete(key:string,seed:Task) {
    if(!isDeepStrictEqual(this.get(key),seed))throw new TaskConflict()
    this.change('DELETE FROM tasks WHERE id=?',id.parse(key))
  }
  // Caller holds PlanningService's IMMEDIATE transaction. Recheck every move.
  rollover(today:string) {
    day.parse(today)
    const rows = this.db.prepare(
      'SELECT id,plan_date FROM tasks WHERE completed=0 AND plan_date<? ORDER BY plan_date,sort_order,id'
    ).all(today) as {id:string,plan_date:string}[]
    const base = Number(this.position(today))
    rows.forEach((row,i)=>this.change(
      'UPDATE tasks SET plan_date=?,sort_order=? WHERE id=? AND completed=0 AND plan_date=? AND plan_date<?',
      today,base+i,row.id,row.plan_date,today))
    return rows.length
  }
  reorder(date:string, keys:string[], expected:string[]) {
    this.db.transaction(() => {
      const rows=this.inclusive(date,date)
      if(rows.some(t=>t.repeat)||!preservesGroups(rows,keys))throw new OrderConflict()
      this.db.prepare('DELETE FROM task_order WHERE day=?').run(date)
      const current = this.db.prepare(
        'SELECT id FROM tasks WHERE plan_date=? ORDER BY sort_order,id'
      ).pluck().all(day.parse(date))
      const requested = new Set(keys)
      if (keys.length !== current.length || !current.every(k => requested.has(k as string))) {
        throw new Error('Invalid order')
      }
      if (expected.length !== current.length || current.some((k,i) => k !== expected[i])) {
        throw new OrderConflict()
      }
      keys.forEach((key,i) => this.change('UPDATE tasks SET sort_order=? WHERE id=?',i,key))
    }).immediate()
  }
}

export class TaskConflict extends Error {}
export class OrderConflict extends Error {}
