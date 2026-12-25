import { randomUUID } from 'node:crypto'
import type { Task } from '../../shared/types'
import { taskDraft, dateRange, day, id } from '../../shared/schemas'
import { Repository } from './rows'

const columns = 'SELECT id,title,original_date AS originalDate,plan_date AS planDate,sort_order AS sortOrder,completed FROM tasks'
type Draft = Pick<Task,'title'|'planDate'>
function task(row: unknown): Task {
  if (!row) throw new Error('Missing task')
  const item = row as Task
  return {...item,completed:Boolean(item.completed)}
}

export class Tasks extends Repository {
  inclusive(from:string,to:string) {
    day.parse(from)
    day.parse(to)
    if(from>to)throw Error('Invalid range')
    return this.db.prepare(columns+' WHERE plan_date>=? AND plan_date<=? ORDER BY plan_date,sort_order,id').all(from,to).map(task)
  }
  list(start:string,end:string) {
    dateRange.parse([start,end])
    return this.db.prepare(columns + ' WHERE plan_date>=? AND plan_date<? ORDER BY plan_date,sort_order,id').all(start,end).map(task)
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
  update(key:string, patch:Pick<Draft,'title'>) {
    const name=taskDraft.pick({title:true}).parse(patch)
    this.change('UPDATE tasks SET title=? WHERE id=?',name.title,id.parse(key))
    return this.get(key)
  }
  setCompleted(key:string, done:boolean) {
    if (typeof done !== 'boolean') throw new TypeError()
    this.change('UPDATE tasks SET completed=? WHERE id=?',Number(done),id.parse(key))
    return this.get(key)
  }
  delete(key:string) {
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

export class OrderConflict extends Error {}
