import {endBoundary} from '../../shared/end-date'
import {sameEvent} from '../../shared/following'
import {randomUUID,createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {bounds,today,minute,firstMinute} from '../../shared/civil'
import {earlierStop,occurrences,firstMatch,occurrence,type Rule} from '../../shared/recurrence'
import type {ScheduleEvent} from '../../shared/schedule'
import {seriesCommand,id,type SeriesCommand} from '../../shared/schemas'
import {Repository} from './rows'

export class RangeCapacity extends Error {}
export const toolCapacity=20000
export class EventConflict extends Error {}
type Series={deleted_on:string|null,cleared_before:number|null} & Rule & Pick<ScheduleEvent,'title'|'notes'|'colorKey'|'createdAtMs'> & {stop:number|null,revision:number}
interface State {pinned?:number|null,start:number,status:'excluded'|'open'|'done',stamp:number}
function decode(row:unknown):Series {
  const value=row as Omit<Series,'days'> & {days:string}
  return {...value,days:JSON.parse(value.days)}
}
function instance(s:Series,n:number,state?:State):ScheduleEvent|undefined {
  if(state?.status==='excluded'||(s.stop!==null&&n>=s.stop&&!state))return
  return {...occurrence(s.id,n,s.duration),title:s.title,notes:s.notes,colorKey:s.colorKey,
    completed:state?.status==='done',createdAtMs:s.createdAtMs,updatedAtMs:state?.stamp??s.createdAtMs,
    repeat:{...(s.deleted_on?{deleted:true as const,singleOnly:true as const}:{}),days:s.days,revision:s.revision,stop:s.stop}}
}

export class SeriesStore extends Repository {
  private rules(root:Series){
    const rows=this.db.prepare('SELECT * FROM event_rules WHERE series_id=? ORDER BY since').all(root.id)
    return [root,...rows.map(r=>decode({...root,...r as object}))]
  }
  countBefore(boundary:number){
    let count=0
    for(const row of this.db.prepare('SELECT * FROM series WHERE first<? AND (cleared_before IS NULL OR cleared_before<?)').iterate(boundary,boundary)){
      this.expand(decode(row),firstMinute,boundary,e=>{if(e.endMin<=boundary)count++},true)
    }
    return count
  }
  private expand(root:Series,a:number,b:number,append:(e:ScheduleEvent)=>void,counting=false){
    // All three paths compare the actual end against a. Never clip carry-in.
    a=Math.max(a,root.cleared_before??firstMinute)
    const rules=this.rules(root)
    const cutoff=Math.min(b,root.stop??b)
    const states=this.db.prepare('SELECT o.*,p.start AS pinned FROM occurrence_state o LEFT JOIN event_pins p USING(series_id,start) WHERE o.series_id=? AND o.start>=? AND o.start<?')
    const day=(n:number)=>Math.floor(n/1440)*1440
    // The series revision covers rule edits. Capture independent occurrence changes
    // as well when a range decision can outlive the displayed data.
    const boundaries=rules.slice(1).map(s=>day(s.first)).filter(n=>root.stop===null||n<root.stop)
    let guard:string|undefined
    function single(e:ScheduleEvent){
      e.repeat!.singleOnly=true
      append(e)
    }
    // An exception masks the entire original slot even when a later rule moves the clock.
    for(const [i,s] of rules.entries()){
      const end=Math.min(cutoff,rules[i+1]?day(rules[i+1].first):cutoff)
      if(s.first>=end||end+s.duration<=a)continue
      const rows=states.all(root.id,day(Math.max(s.first,a-s.duration)),Math.ceil(end/1440)*1440) as State[]
      const byDay=new Map(rows.map(x=>[day(x.start),x]))
      for(const item of occurrences(s,a,end)){
        const state=byDay.get(day(item.startMin))
        if(state?.status==='excluded')continue
        // Pinned rows are returned separately, including long carry-in fragments.
        if(state?.pinned!=null)continue
        const e=instance(s,item.startMin,state)
        if(e){
          const next=boundaries[i]
          if(next!==undefined&&!counting){
            guard??=createHash('sha256').update(JSON.stringify([rules,this.db.prepare(
              'SELECT * FROM occurrence_state WHERE series_id=? ORDER BY start').all(root.id)],
              (key,value)=>key==='cleared_before'&&value===null?undefined:value)).digest('hex')
            e.repeat!.next=next
            e.repeat!.guard=guard
          }
          append(e)
        }
      }
    }
    const pins=this.db.prepare(`SELECT p.*,o.status,o.stamp FROM event_pins p JOIN occurrence_state o USING(series_id,start)
      WHERE p.series_id=? AND p.start<? AND p.start+p.duration>? AND o.status!='excluded'`)
    for(const row of pins.iterate(root.id,b,a) as Iterable<State>){
      single(instance(decode({...root,...row}),row.start,row)!)
    }
    if(cutoff<b){
      const suffix=this.db.prepare(`SELECT o.* FROM occurrence_state o LEFT JOIN event_pins p USING(series_id,start)
        WHERE o.series_id=? AND o.start>=? AND o.start<? AND o.status!='excluded' AND p.start IS NULL`)
      for(const state of suffix.iterate(root.id,cutoff,b) as Iterable<State>){
        const s=rules.findLast(r=>r.first<=state.start)!
        if(state.start+s.duration>a)single(instance(s,state.start,state)!)
      }
    }
  }
  list(a:number,b:number,limit=Infinity){
    const result:ScheduleEvent[]=[]
    // Stop bounds the start, not the end. Any segment may carry into the
    // window. Pins have their own durations and legacy states can outlive stop.
    const candidates=this.db.prepare(`SELECT s.* FROM series s WHERE s.first<? AND (
      s.stop IS NULL OR s.stop+s.duration>?
      OR EXISTS (SELECT 1 FROM event_rules r WHERE r.series_id=s.id AND s.stop+r.duration>?)
      OR EXISTS (SELECT 1 FROM event_pins p WHERE p.series_id=s.id AND p.start<? AND p.start+p.duration>?)
      OR EXISTS (SELECT 1 FROM occurrence_state o WHERE o.series_id=s.id
        AND o.start>=s.stop AND o.start<? AND o.status!='excluded'))`)
    for(const row of candidates.all(Math.ceil(b/1440)*1440,a,a,b,a,b)){
      this.expand(decode(row),a,b,e=>{
        if(result.length>=limit)throw new RangeCapacity('Too many events')
        result.push(e)
      })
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
      const stop=endBoundary(command.endDate??null,first)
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
      this.change('INSERT INTO series(id,first,duration,days,title,notes,colorKey,createdAtMs,stop) VALUES (?,?,?,?,?,?,?,?,?)',key,first,duration,JSON.stringify(days),
        draft.title,draft.notes,seed?.colorKey??color(first,item.endMin),now,stop)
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
        if(sameEvent(current,command.draft))return current
        this.record(key,start,'excluded',stamp)
        const detached=randomUUID()
        this.change('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?)',detached,title,startMin,endMin,
          current.colorKey,Number(current.completed),notes,stamp,stamp)
        this.change('INSERT INTO event_origins VALUES(?,?,?)',detached,key,start)
        return {id:detached,title,notes,startMin:minute(startMin),endMin:minute(endMin),colorKey:current.colorKey,
          completed:current.completed,createdAtMs:stamp,updatedAtMs:stamp}
      }
      case 'following': {
        const {date,days,draft}=command
        const d=Math.floor(start/1440)*1440
        const {stop,revision}=current.repeat!
        if(date!==today()||d<bounds(date).startMin||Math.floor(draft.startMin/1440)*1440!==d||
          (stop!==null&&d>=stop))throw new EventConflict()
        const {singleOnly,next}=current.repeat!
        if(singleOnly)throw new EventConflict()
        if(sameEvent(current,draft,days))return current
        if((next!==undefined)!==(command.choice!==undefined))throw new EventConflict()
        const until=command.choice==='until'?next!:stop
        const first=firstMatch(draft.startMin,days)
        minute(first+draft.endMin-draft.startMin)
        this.freeze(decode(this.db.prepare('SELECT * FROM series WHERE id=?').get(key)),d,until)
        this.clearOpen(key,d,until)
        this.db.prepare('DELETE FROM event_rules WHERE series_id=? AND since>=? AND (? IS NULL OR since<?)')
          .run(key,d,until,until)
        this.change('INSERT INTO event_rules VALUES(?,?,?,?,?,?,?)',key,d,draft.startMin,
          draft.endMin-draft.startMin,JSON.stringify(days),draft.title,draft.notes)
        this.change('UPDATE series SET revision=revision+1 WHERE id=? AND revision=?',key,revision)
        return
      }
      case 'stop': {
        const date=today()
        if(command.date!==date||!current.repeat||current.repeat.deleted)throw new EventConflict()
        const {stop,revision}=current.repeat
        const cutoff=earlierStop(start,date,stop)
        if(cutoff===null)throw new EventConflict()
        // Only the newly removed interval contains ordinary unchecked rows.
        // Beyond the old boundary, open means a protected completion later unchecked.
        this.clearOpen(key,cutoff,stop)
        this.change(`UPDATE series SET stop=?,revision=revision+1
          WHERE id=? AND revision=? AND (stop IS NULL OR stop>?)`,cutoff,key,revision,cutoff)
        return this.get(current.id)
      }
    }
  }
  // R5 stored checked (and later unchecked) rows beyond a stop without pins.
  // Freeze their actual segment before exposing them again or hiding more days.
  private freeze(root:Series,from:number,until:number|null){
    const {id:key,stop}=root
    const rules=this.rules(root)
    const preserved=this.db.prepare(`SELECT o.start FROM occurrence_state o LEFT JOIN event_pins p USING(series_id,start)
      WHERE o.series_id=? AND o.start>=? AND p.start IS NULL
      AND ((o.status='done' AND (? IS NULL OR o.start<?))
        OR (o.status IN ('done','open') AND o.start>=?))`).all(key,from,until,until,stop) as {start:number}[]
    for(const state of preserved){
      const r=rules.findLast(x=>Math.floor(x.first/1440)<=Math.floor(state.start/1440))!
      this.change('INSERT INTO event_pins VALUES(?,?,?,?,?,?)',key,state.start,r.duration,JSON.stringify(r.days),r.title,r.notes)
    }
  }
  setEnd(key:string,stop:number|null,revision:number){
    const root=decode(this.db.prepare('SELECT * FROM series WHERE id=?').get(key))
    this.freeze(root,Math.min(root.stop??Infinity,stop??Infinity),null)
    if(stop!==null)this.clearOpen(key,stop,root.stop)
    this.change('UPDATE series SET stop=?,revision=revision+1 WHERE id=? AND revision=?',stop,key,revision)
  }
  private record(key:string,n:number,status:State['status'],stamp:number){
    this.change(`INSERT INTO occurrence_state VALUES(?,?,?,?)
      ON CONFLICT(series_id,start) DO UPDATE SET status=excluded.status,stamp=excluded.stamp`,key,n,status,stamp)
  }
  private clearOpen(key:string,from:number,stop:number|null){
    this.db.prepare(`DELETE FROM occurrence_state WHERE series_id=? AND status='open' AND start>=?
      AND (? IS NULL OR start<?) AND NOT EXISTS (SELECT 1 FROM event_pins p
        WHERE p.series_id=occurrence_state.series_id AND p.start=occurrence_state.start)`).run(key,from,stop,stop)
  }
  private get(identity:string){
    const [key,date]=identity.split('@')
    const row=this.db.prepare('SELECT * FROM series WHERE id=?').get(id.parse(key))
    if(!row)throw new EventConflict()
    const {startMin,endMin}=bounds(date)
    let found:ScheduleEvent|undefined
    this.expand(decode(row),startMin,endMin,e=>{if(e.id===identity)found=e})
    if(!found)throw new EventConflict()
    return found as ScheduleEvent
  }
}
