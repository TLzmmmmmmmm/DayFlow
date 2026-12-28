import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {bounds,today} from '../../shared/civil'
import {endBoundary,firstRuleDay} from '../../shared/end-date'
import {seriesEnd,seriesKey,type SeriesKey,type SeriesEnd} from '../../shared/schemas'
import {Repository} from './rows'
import {SeriesStore,EventConflict} from './series'
import {Tasks} from './task-repository'

type Root=SeriesKey&{first:number,stop:number|null,revision:number}
type Segment={title:string,days:string,since:number,first?:number,duration?:number}
type EventRoot=Root&Required<Omit<Segment,'since'>>

// A new rule takes effect at midnight on "since", even when that weekday
// has no occurrence. An explicit rule wins over the initial event on day one.
function describe(root:Root,rules:Segment[],date:string){
  const {kind,id,first,stop,revision}=root
  const origin=Math.floor(first/1440)*1440
  const anchor=Math.max(origin,bounds(date).startMin)
  const visible=rules.filter(r=>stop===null||r.since<stop)
  const current=visible.findLast(r=>r.since<=anchor)
    ??(kind==='event'?root as EventRoot:visible[0])
  if(!current)throw new EventConflict()
  const clock=kind==='event'?{start:current.first!,duration:current.duration!}:null
  return {summary:{kind,id,first,stop,revision,date,title:current.title,days:JSON.parse(current.days) as number[],clock},
    future:visible.filter(r=>r.since>anchor).map(({since,title})=>({since,title}))}
}

export class EndDates extends Repository {
  // Keep roots and their ordered segments on a single SQLite read snapshot.
  list(){
    return this.db.transaction(()=>{
      const date=today(),now=bounds(date).startMin
      const collect=(kind:SeriesKey['kind'])=>{
        const event=kind==='event'
        const roots=event?'series':'task_series'
        const table=event?'event_rules':'task_rules'
        const active='s.deleted_on IS NULL AND (s.stop IS NULL OR s.stop>?)'
        const grouped=new Map<string,Segment[]>()
        const rules=this.db.prepare(`SELECT r.series_id,r.since,r.title,r.days${event?',r.first,r.duration':''}
          FROM ${table} r JOIN ${roots} s ON s.id=r.series_id WHERE ${active} ORDER BY r.series_id,r.since`)
        for(const r of rules.iterate(now) as Iterable<Segment&{series_id:string}>){
          const group=grouped.get(r.series_id)??[]
          group.push(r)
          grouped.set(r.series_id,group)
        }
        const rows=this.db.prepare(`SELECT s.id,s.first,s.stop,s.revision${event?',s.title,s.days,s.duration':''}
          FROM ${roots} s WHERE ${active}`).all(now) as Omit<Root,'kind'>[]
        return rows.map(row=>{
          const {summary,future}=describe({...row,kind},grouped.get(row.id)??[],date)
          return {...summary,future}
        })
      }
      return [...collect('event'),...collect('task')]
    })()
  }
  read(input:SeriesKey):SeriesEnd {
    const {kind,id}=seriesKey.parse(input)
    const event=kind==='event'
    const root=this.db.prepare(event?'SELECT * FROM series WHERE id=?':'SELECT * FROM task_series WHERE id=?').get(id) as Omit<Root,'kind'>&{deleted_on:string|null}
    if(!root||root.deleted_on)throw new EventConflict()
    const rules=this.db.prepare(event?'SELECT * FROM event_rules WHERE series_id=? ORDER BY since':
      'SELECT * FROM task_rules WHERE series_id=? ORDER BY since').all(id) as Segment[]
    const {summary}=describe({...root,kind},rules,today())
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
    return {...summary,minimum:firstRuleDay(root.first,rules),guard:hash.digest('hex')}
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
