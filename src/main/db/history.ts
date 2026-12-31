import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {bounds,today} from '../../shared/civil'
import {day} from '../../shared/schemas'
import {Repository} from './rows'
import {SeriesStore} from './series'
import {Tasks} from './task-repository'

export class HistoryConflict extends Error {}

interface Snapshot {
  date:string
  clock:string
  local:number
  external:number
  events:number
  tasks:number
}

// A ticket lives on this connection only. SQLite's total_changes covers our
// connection, data_version covers other connections (including equal-count swaps).
export class History extends Repository {
  private ticket?:{token:string,snapshot:Snapshot}

  private snapshot(date:string):Snapshot {
    const clock=today()
    const boundary=bounds(day.parse(date)).startMin
    if(date>clock)throw new RangeError('Future cutoff')
    const external=this.db.pragma('data_version',{simple:true}) as number
    const local=this.db.prepare('SELECT total_changes()').pluck().get() as number
    const count=(sql:string,value:string|number)=>this.db.prepare(sql).pluck().get(value) as number
    const events=count('SELECT count(*) FROM events WHERE end_min<=?',boundary)+new SeriesStore(this.db).countBefore(boundary)
    const tasks=count('SELECT count(*) FROM tasks WHERE plan_date<?',date)+new Tasks(this.db).countBefore(boundary)
    if(!Number.isSafeInteger(events)||!Number.isSafeInteger(tasks))throw new RangeError()
    return {clock,date,local,external,events,tasks}
  }

  preview(date:string){
    this.ticket=undefined
    const snapshot=this.db.transaction(()=>this.snapshot(date))()
    const token=randomUUID()
    this.ticket={token,snapshot}
    return {date,events:snapshot.events,tasks:snapshot.tasks,token}
  }

  cancel(token:string){
    if(this.ticket?.token===token)this.ticket=undefined
  }

  commit(date:string,token:string){
    const ticket=this.ticket
    if(!ticket||ticket.token!==token)throw new HistoryConflict()
    this.ticket=undefined
    return this.db.transaction(()=>{
      const current=this.snapshot(date)
      const {events,tasks}=current
      if(!isDeepStrictEqual(ticket.snapshot,current)||(!events&&!tasks))throw new HistoryConflict()
      const cutoff=bounds(date).startMin
      this.db.prepare('DELETE FROM events WHERE end_min<=?').run(cutoff)
      this.db.prepare('DELETE FROM tasks WHERE plan_date<?').run(date)
      this.db.prepare('DELETE FROM task_order WHERE day<?').run(date)
      this.db.prepare('DELETE FROM task_state WHERE start<?').run(cutoff)
      this.clearEventStates(cutoff)
      for(const table of ['series','task_series']){
        this.db.prepare('UPDATE '+table+' SET cleared_before=? WHERE first<? AND (cleared_before IS NULL OR cleared_before<?)')
          .run(cutoff,cutoff,cutoff)
      }
      // A trigger or an incomplete cleanup must never produce a success receipt.
      const remaining=this.snapshot(date)
      if(remaining.clock!==current.clock||remaining.events||remaining.tasks)throw new HistoryConflict()
      return {events,tasks}
    }).immediate()
  }

  private clearEventStates(cutoff:number){
    // Removing a short pin must not reveal a longer rule on that same day.
    // Keep the existing exclusion if the slot might cross the boundary.
    this.db.prepare(`UPDATE occurrence_state SET status='excluded' WHERE (series_id,start) IN
      (SELECT series_id,start FROM event_pins WHERE start+duration<=?)`).run(cutoff)
    this.db.prepare('DELETE FROM event_pins WHERE start+duration<=?').run(cutoff)
    // A retained exception needs its source even if the original slot is old.
    // Use the longest segment and the latest possible clock for masked slots.
    this.db.prepare(`DELETE FROM occurrence_state AS o WHERE o.start<?
      AND NOT EXISTS (SELECT 1 FROM event_origins x WHERE x.series_id=o.series_id AND x.start=o.start)
      AND NOT EXISTS (SELECT 1 FROM event_pins p WHERE p.series_id=o.series_id AND p.start=o.start)
      AND o.start + 1439 + max(
        (SELECT duration FROM series WHERE id=o.series_id),
        coalesce((SELECT max(duration) FROM event_rules WHERE series_id=o.series_id),0)
      )<=?`).run(cutoff,cutoff)
  }
}
