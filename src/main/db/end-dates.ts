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
    return this.db.prepare(`SELECT 'event' AS kind,id,first,stop,coalesce(
      (SELECT title FROM event_rules WHERE series_id=series.id AND (series.stop IS NULL OR since<series.stop)
       ORDER BY since DESC LIMIT 1),title) AS title FROM series
      UNION ALL SELECT 'task',id,first,stop,
      (SELECT title FROM task_rules WHERE series_id=task_series.id AND (task_series.stop IS NULL OR since<task_series.stop)
       ORDER BY since DESC LIMIT 1) FROM task_series ORDER BY title,first,id`).all() as Pick<SeriesEnd,'kind'|'id'|'title'|'first'|'stop'>[]
  }
  read(input:SeriesKey):SeriesEnd {
    const {kind,id}=seriesKey.parse(input)
    const event=kind==='event'
    const root=this.db.prepare(event?'SELECT * FROM series WHERE id=?':'SELECT * FROM task_series WHERE id=?').get(id) as
      {first:number,stop:number|null,revision:number,title:string}
    if(!root)throw new EventConflict()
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
    return {kind,id,title,revision,stop,first,minimum:firstRuleDay(first,rules),date:today(),guard:hash.digest('hex')}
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
