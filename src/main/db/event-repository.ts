import { isDeepStrictEqual } from 'node:util'
import { randomUUID } from 'node:crypto'
import type { ScheduleEvent } from '../../shared/schedule'
import { eventDraft, eventRange, id } from '../../shared/schemas'
import { Repository } from './rows'

import {EventConflict,SeriesStore,RangeCapacity} from './series'
import type {SeriesCommand,OrdinaryEvent} from '../../shared/schemas'

const columns = `SELECT id,title,color_key AS colorKey,completed,notes,start_min AS startMin,end_min AS endMin,
  created_at_ms AS createdAtMs,updated_at_ms AS updatedAtMs FROM events`
type Draft = {title:string,startMin:number,endMin:number,notes:string}
type Patch = Partial<Draft & {completed:boolean}>
function decode(value:unknown):ScheduleEvent {
  const row=value as ScheduleEvent
  return {...row,completed:Boolean(row.completed)}
}

export {EventConflict}

export class Events extends Repository {
  series(command:SeriesCommand){
    return new SeriesStore(this.db).write(command,(a,b)=>this.assignColor(a,b))
  }
  list(start:number,end:number,limit=Infinity) {
    eventRange.parse([start,end])
    const rows=this.db.prepare(columns+' WHERE start_min<? AND end_min>? ORDER BY start_min,id LIMIT ?')
      .all(end,start,Number.isFinite(limit)?limit+1:-1).map(decode)
    if(rows.length>limit)throw new RangeCapacity('Too many events')
    return rows.concat(new SeriesStore(this.db).list(start,end,limit-rows.length))
      .sort((a,b)=>a.startMin-b.startMin||a.id.localeCompare(b.id))
  }
  private get(key:string) {
    const row = this.db.prepare(columns+' WHERE id=?').get(id.parse(key))
    if (!row) throw new EventConflict()
    return decode(row)
  }
  private assignColor(start:number,end:number){
    const day=Math.floor(start/1440)*1440
    const counts=Array<number>(12).fill(0)
    const near=new Set<number>()
    // Count the whole start day, plus touching/overlapping ranges on either
    // side (even when the new event spans several subsequent dates).
    const rows=this.db.prepare(
      'SELECT start_min,end_min,color_key FROM events WHERE start_min<=? AND end_min>=?'
    ).all(Math.max(day+1440,end),day) as {start_min:number,end_min:number,color_key:number}[]
    for(const event of new SeriesStore(this.db).list(day-1,Math.max(day+1440,end)+1)){
      rows.push({start_min:event.startMin,end_min:event.endMin,color_key:event.colorKey})
    }
    for(const row of rows){
      if(row.start_min<day+1440 && row.end_min>day) counts[row.color_key]++
      if(row.start_min<=end && row.end_min>=start)near.add(row.color_key)
    }
    const min=Math.min(...counts)
    const candidates=counts.map((_,i)=>i).filter(i=>counts[i]===min)
    const distinct=candidates.filter(i=>!near.has(i))
    const pool=distinct.length?distinct:candidates
    return pool[Math.floor(Math.random()*pool.length)]
  }
  create(input:Draft) {
    const e = eventDraft.parse(input)
    const key = randomUUID()
    const now = Date.now()
    this.change('INSERT INTO events VALUES (?,?,?,?,?,0,?,?,?)',
      key,e.title,e.startMin,e.endMin,this.assignColor(e.startMin,e.endMin),e.notes,now,now)
    return this.get(key)
  }
  update(key:string,patch:Patch,expected:Patch) {
    for (const field of Object.keys(patch) as (keyof Patch)[]) {
      if (expected[field] === undefined || patch[field] === undefined) throw new EventConflict()
    }
    const current = this.get(key)
    // Only compare the fields the editor changed, in the same transaction as the merge.
    // A gesture is relative to the entire original range. Even a concurrent
    // change to one endpoint that happens to equal the target invalidates it.
    if (expected.startMin !== undefined && expected.endMin !== undefined &&
        (expected.startMin !== current.startMin || expected.endMin !== current.endMin)) {
      throw new EventConflict()
    }
    for (const field of Object.keys(expected) as (keyof Patch)[]) {
      if (expected[field] !== current[field] && patch[field] !== current[field]) throw new EventConflict()
    }
    const {title,startMin,endMin,notes} = current
    const {completed=current.completed,...changes}=patch
    if(typeof completed!=='boolean') throw TypeError()
    const e = eventDraft.parse({title,startMin,endMin,notes,...changes})
    if (e.title === title && e.startMin === startMin && e.endMin === endMin &&
        completed === current.completed && e.notes === notes) return current
    this.change(`UPDATE events SET title=?,start_min=?,end_min=?,completed=?,notes=?,updated_at_ms=? WHERE id=?`,
      e.title,e.startMin,e.endMin,Number(completed),e.notes,Date.now(),key)
    return this.get(key)
  }
  delete(key:string,seed:OrdinaryEvent) {
    if (!isDeepStrictEqual(this.get(key),seed)) throw new EventConflict()
    this.change('DELETE FROM events WHERE id=?',id.parse(key))
  }
}
