import type Database from 'better-sqlite3'
import { Events } from '../db/event-repository'
import { Tasks } from '../db/task-repository'
import { Goals } from '../db/goal-repository'
import type { Capture } from '../db/rows'
import { Undo } from './undo'

function repositories(db: Database.Database, capture?:Capture) {
  return {tasks:new Tasks(db,capture),events:new Events(db,capture),goals:new Goals(db,capture)}
}

export class PlanningService {
  private history: Undo
  readonly lists: {
    tasks: Pick<Tasks,'list'>
    events: Pick<Events,'list'>
    goals: Pick<Goals,'list'>
  }
  constructor(private db:Database.Database) {
    this.history = new Undo(db)
    this.lists = repositories(db)
  }
  write<T>(operation:(stores:ReturnType<typeof repositories>) => T) {
    const {data,record} = this.db.transaction(() =>
      this.history.collect(capture => operation(repositories(this.db,capture)))
    ).immediate()
    record()
    return data
  }
  undo() { this.history.undo() }
}
