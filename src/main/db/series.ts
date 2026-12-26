import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {bounds,today,minute} from '../../shared/civil'
import {earlierStop,occurrences,firstMatch,occurrence,type Rule} from '../../shared/recurrence'
import type {ScheduleEvent} from '../../shared/schedule'
import {seriesCommand,id,type SeriesCommand} from '../../shared/schemas'
import {Repository} from './rows'

export class RangeCapacity extends Error {}
export const toolCapacity=20000
export class EventConflict extends Error {}
type Series=Rule & Pick<ScheduleEvent,'title'|'notes'|'colorKey'|'createdAtMs'> & {stop:number|null,revision:number}
interface State {start:number,status:'excluded'|'open'|'done',stamp:number}
function decode(row:unknown):Series {
  const value=row as Omit<Series,'days'> & {days:string}
  return {...value,days:JSON.parse(value.days)}
}
function instance(s:Series,n:number,state?:State):ScheduleEvent|undefined {
  if(state?.status==='excluded'||(s.stop!==null&&n>=s.stop&&!state))return
  return {...occurrence(s.id,n,s.duration),title:s.title,notes:s.notes,colorKey:s.colorKey,
    completed:state?.status==='done',createdAtMs:s.createdAtMs,updatedAtMs:state?.stamp??s.createdAtMs,
    repeat:{days:s.days,revision:s.revision,stop:s.stop}}
}

export class SeriesStore extends Repository {
  list(a:number,b:number,limit=Infinity){
    const result:ScheduleEvent[]=[]
    const states=this.db.prepare('SELECT * FROM occurrence_state WHERE series_id=? AND start>? AND start<? ORDER BY start')
    const protectedStates=this.db.prepare(
      "SELECT * FROM occurrence_state WHERE series_id=? AND start>? AND start>=? AND start<? AND status IN ('done','open') ORDER BY start"
    )
    for(const row of this.db.prepare('SELECT * FROM series WHERE first<?').all(b)){
      const s=decode(row)
      const cutoff=Math.min(b,s.stop??b)
      const saved=states.all(s.id,a-s.duration,cutoff) as State[]
      const byStart=new Map(saved.map(x=>[x.start,x]))
      const append=(start:number,state?:State)=>{
        const event=instance(s,start,state)
        if(event)result.push(event)
        if(result.length>limit)throw new RangeCapacity('Too many events')
      }
      for(const item of occurrences(s,a,cutoff))append(item.startMin,byStart.get(item.startMin))
      // Saved starts form a disjoint suffix. The SQL predicate includes carry-in.
      if(cutoff<b){
        for(const state of protectedStates.iterate(s.id,a-s.duration,cutoff,b) as Iterable<State>){
          append(state.start,state)
        }
      }
    }
    return result
  }

  // Called only inside PlanningService.write. Never trust a renderer-generated occurrence.
  write(input:SeriesCommand,color:(a:number,b:number)=>number):ScheduleEvent|undefined {
    const command=seriesCommand.parse(input)
    const seed=command.seed
    if(command.action==='repeat'){
      const {draft,days}=command
      const first=firstMatch(draft.startMin,days),duration=draft.endMin-draft.startMin
      const key=randomUUID(),now=Date.now()
      const item=occurrence(key,first,duration)
      if(seed){
        const old=this.db.prepare(`SELECT id,title,start_min AS startMin,end_min AS endMin,color_key AS colorKey,
          completed,notes,created_at_ms AS createdAtMs,updated_at_ms AS updatedAtMs FROM events WHERE id=?`).get(id.parse(seed.id)) as ScheduleEvent
        if(!old||!isDeepStrictEqual({...old,completed:Boolean(old.completed)},seed))throw new EventConflict()
        if(first===draft.startMin)this.change('DELETE FROM events WHERE id=?',seed.id)
        else this.change('UPDATE events SET title=?,notes=?,start_min=?,end_min=?,updated_at_ms=? WHERE id=?',
          draft.title,draft.notes,draft.startMin,draft.endMin,Math.max(now,seed.updatedAtMs+1),seed.id)
      }
      this.change('INSERT INTO series VALUES (?,?,?,?,?,?,?,?,NULL,0)',key,first,duration,JSON.stringify(days),
        draft.title,draft.notes,seed?.colorKey??color(first,item.endMin),now)
      if(seed?.completed&&first===draft.startMin)this.record(key,first,'done',now)
      return this.get(item.id)
    }

    const current=this.get(command.seed.id)
    if(!isDeepStrictEqual(current,command.seed))throw new EventConflict()
    const key=current.id.split('@')[0],start=current.startMin
    const stamp=Math.max(Date.now(),current.updatedAtMs+1)
    switch(command.action){
      case 'complete':
        if(command.done!==current.completed)this.record(key,start,command.done?'done':'open',stamp)
        return this.get(current.id)
      case 'delete':
        this.record(key,start,'excluded',stamp)
        return
      case 'edit': {
        const {title,notes,startMin,endMin}=command.draft
        if(title===current.title&&notes===current.notes&&start===startMin&&endMin===current.endMin)return current
        this.record(key,start,'excluded',stamp)
        const detached=randomUUID()
        this.change('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?)',detached,title,startMin,endMin,
          current.colorKey,Number(current.completed),notes,stamp,stamp)
        return {id:detached,title,notes,startMin:minute(startMin),endMin:minute(endMin),colorKey:current.colorKey,
          completed:current.completed,createdAtMs:stamp,updatedAtMs:stamp}
      }
      case 'stop': {
        const date=today()
        if(command.date!==date||!current.repeat)throw new EventConflict()
        const {stop,revision}=current.repeat
        const cutoff=earlierStop(start,date,stop)
        if(cutoff===null)throw new EventConflict()
        // Only the newly removed interval contains ordinary unchecked rows.
        // Beyond the old boundary, open means a protected completion later unchecked.
        this.db.prepare(`DELETE FROM occurrence_state
          WHERE series_id=? AND status='open' AND start>=? AND (? IS NULL OR start<?)`)
          .run(key,cutoff,stop,stop)
        this.change(`UPDATE series SET stop=?,revision=revision+1
          WHERE id=? AND revision=? AND (stop IS NULL OR stop>?)`,cutoff,key,revision,cutoff)
        return this.get(current.id)
      }
    }
  }
  private record(key:string,n:number,status:State['status'],stamp:number){
    this.change(`INSERT INTO occurrence_state VALUES(?,?,?,?)
      ON CONFLICT(series_id,start) DO UPDATE SET status=excluded.status,stamp=excluded.stamp`,key,n,status,stamp)
  }
  private get(identity:string){
    const [key,date]=identity.split('@')
    const row=this.db.prepare('SELECT * FROM series WHERE id=?').get(id.parse(key))
    if(!row)throw new EventConflict()
    const s=decode(row),n=bounds(date).startMin+((s.first%1440)+1440)%1440
    if(n<s.first||firstMatch(n,s.days)!==n)throw new EventConflict()
    const state=this.db.prepare('SELECT * FROM occurrence_state WHERE series_id=? AND start=?').get(key,n) as State|undefined
    const item=instance(s,n,state)
    if(!item||item.id!==identity)throw new EventConflict()
    return item
  }
}
