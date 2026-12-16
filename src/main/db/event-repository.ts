import { randomUUID } from 'node:crypto'
import type { ScheduleEvent } from '../../shared/schedule'
import { eventDraft, eventRange, id } from '../../shared/schemas'
import { Repository } from './rows'

const columns = `SELECT id,title,category,notes,start_at_ms AS startAtMs,end_at_ms AS endAtMs,
  created_at_ms AS createdAtMs,updated_at_ms AS updatedAtMs FROM events`
type Draft = Omit<ScheduleEvent,'id'|'createdAtMs'|'updatedAtMs'>

export class EventConflict extends Error {}

export class Events extends Repository {
  list(start:number,end:number) {
    eventRange.parse([start,end])
    return this.db.prepare(columns+' WHERE start_at_ms<? AND end_at_ms>? ORDER BY start_at_ms,id').all(end,start) as ScheduleEvent[]
  }
  private get(key:string) {
    const row = this.db.prepare(columns+' WHERE id=?').get(id.parse(key))
    if (!row) throw new Error('Missing event')
    return row as ScheduleEvent
  }
  create(input:Draft) {
    const e = eventDraft.parse(input)
    const key = randomUUID()
    const now = Date.now()
    this.change('events',key,'INSERT INTO events VALUES (?,?,?,?,?,?,?,?)',
      key,e.title,e.startAtMs,e.endAtMs,e.category,e.notes,now,now)
    return this.get(key)
  }
  update(key:string,patch:Partial<Draft>,expected?:Partial<Draft>) {
    const current = this.get(key)
    // Only compare the fields the editor changed, in the same transaction as the merge.
    if (expected) {
      // A gesture is relative to the entire original range. Even a concurrent
      // change to one endpoint that happens to equal the target invalidates it.
      if (expected.startAtMs !== undefined && expected.endAtMs !== undefined &&
          (expected.startAtMs !== current.startAtMs || expected.endAtMs !== current.endAtMs)) {
        throw new EventConflict()
      }
      for (const field of Object.keys(expected) as (keyof Draft)[]) {
        if (expected[field] !== current[field] && patch[field] !== current[field]) throw new EventConflict()
      }
    }
    const {title,startAtMs,endAtMs,category,notes} = current
    const e = eventDraft.parse({title,startAtMs,endAtMs,category,notes,...patch})
    if (e.title === title && e.startAtMs === startAtMs && e.endAtMs === endAtMs &&
        e.category === category && e.notes === notes) return current
    this.change('events',key,`UPDATE events SET title=?,start_at_ms=?,end_at_ms=?,category=?,notes=?,updated_at_ms=? WHERE id=?`,
      e.title,e.startAtMs,e.endAtMs,e.category,e.notes,Date.now(),key)
    return this.get(key)
  }
  delete(key:string) {
    this.change('events',key,'DELETE FROM events WHERE id=?',id.parse(key))
  }
}
