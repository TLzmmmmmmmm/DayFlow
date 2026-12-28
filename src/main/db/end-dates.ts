import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {bounds,today} from '../../shared/civil'
import {endBoundary,firstRuleDay} from '../../shared/end-date'
import {seriesEnd,seriesKey,type SeriesKey,type SeriesEnd} from '../../shared/schemas'
import {Repository} from './rows'
import {SeriesStore,EventConflict} from './series'
import {Tasks} from './task-repository'

export class EndDates extends Repository {
  // The catalogue deliberately does not depend on any visible occurrence.
  list(){
    const now=bounds(today()).startMin
    const rows=this.db.prepare(`
      WITH er AS (
        SELECT s.id, s.first, s.stop, coalesce(r.title,s.title) title, coalesce(r.days,s.days) days
        FROM series s LEFT JOIN event_rules r ON r.series_id=s.id AND r.since=(
          SELECT max(since) FROM event_rules WHERE series_id=s.id AND (s.stop IS NULL OR since<s.stop))
        WHERE s.deleted_on IS NULL AND (s.stop IS NULL OR s.stop>?)
      )
      SELECT 'event' kind,* FROM er
      UNION ALL
      SELECT 'task',s.id,s.first,s.stop,r.title,r.days FROM task_series s
        JOIN task_rules r ON r.series_id=s.id AND r.since=(
          SELECT max(since) FROM task_rules WHERE series_id=s.id AND (s.stop IS NULL OR since<s.stop))
        WHERE s.deleted_on IS NULL AND (s.stop IS NULL OR s.stop>?)`).all(now,now) as
      (Pick<SeriesEnd,'kind'|'id'|'title'|'first'|'stop'>&{days:string})[]
    return rows.map(row=>({...row,days:JSON.parse(row.days) as number[]}))
  }
  read(input:SeriesKey):SeriesEnd {
    const {kind,id}=seriesKey.parse(input)
    const event=kind==='event'
    const root=this.db.prepare(event?'SELECT * FROM series WHERE id=?':'SELECT * FROM task_series WHERE id=?').get(id) as
      {deleted_on:string|null,first:number,stop:number|null,revision:number,title:string}
    if(!root||root.deleted_on)throw new EventConflict()
    const rules=this.db.prepare(event?'SELECT * FROM event_rules WHERE series_id=? ORDER BY since':
      'SELECT * FROM task_rules WHERE series_id=? ORDER BY since').all(id) as {title:string,since:number,days:string}[]
    const {first,revision,stop}=root
    const title=rules.findLast(r=>stop===null||r.since<stop)?.title??root.title
    const hash=createHash('sha256').update(JSON.stringify([root,rules]))
    // Individual event changes need not advance the root revision.
    for(const table of event?['occurrence_state','event_pins']:['task_state']){
      for(const row of this.db.prepare('SELECT * FROM '+table+' WHERE series_id=? ORDER BY start').iterate(id))
        hash.update(JSON.stringify(row))
    }
    if(event){
      const detached=this.db.prepare('SELECT o.start,e.* FROM event_origins o JOIN events e ON e.id=o.event_id WHERE o.series_id=? ORDER BY e.id')
      for(const row of detached.iterate(id))hash.update(JSON.stringify(row))
    }
    return {kind,id,title,revision,stop,first,minimum:firstRuleDay(first,rules),date:today(),guard:hash.digest('hex')}
  }
  remove(input:SeriesEnd){
    const seed=seriesEnd.parse(input)
    this.db.transaction(()=>{
      const {kind,id,date,stop,revision}=seed
      const {startMin,endMin}=bounds(date)
      if(!isDeepStrictEqual(seed,this.read({kind,id}))||stop!==null&&stop<=startMin)throw new EventConflict()
      // The next midnight is exclusive. Keep the full duration of carry-in occurrences.
      const cutoff=Math.min(stop??endMin,endMin)
      const event=kind==='event'
      const store=event?new SeriesStore(this.db):new Tasks(this.db)
      store.setEnd(id,cutoff,revision)
      // Unlike Stop repeating, also cancel renamed or formerly protected open rows.
      const states=event?'occurrence_state':'task_state'
      this.db.prepare("UPDATE "+states+" SET status='excluded' WHERE series_id=? AND start>=? AND status='open'").run(id,endMin)
      if(event){
        this.db.prepare(`DELETE FROM events WHERE completed=0 AND start_min>=?
          AND id IN (SELECT event_id FROM event_origins WHERE series_id=?)`).run(endMin,id)
      }
      const roots=event?'series':'task_series'
      this.change('UPDATE '+roots+' SET deleted_on=? WHERE id=? AND revision=? AND deleted_on IS NULL',date,id,revision+1)
    }).immediate()
  }
  save(input:SeriesEnd,value:string|null){
    const seed=seriesEnd.parse(input)
    return this.db.transaction(()=>{
      const {kind,id,revision,stop,date,minimum}=seed
      if(!isDeepStrictEqual(seed,this.read({kind,id})))throw new EventConflict()
      const next=endBoundary(value)
      if(next===stop)return
      if(next!==null){
        if((stop===null||next<stop)&&next<=bounds(date).startMin)throw new EventConflict()
        if(minimum===null||next<=minimum)throw new EventConflict()
      }
      const store=kind==='event'?new SeriesStore(this.db):new Tasks(this.db)
      store.setEnd(id,next,revision)
    }).immediate()
  }
}
