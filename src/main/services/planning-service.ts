import type Database from 'better-sqlite3'
import { Events } from '../db/event-repository'
import { Tasks } from '../db/task-repository'
import { Goals } from '../db/goal-repository'

function repositories(db: Database.Database) {
  return {tasks:new Tasks(db),events:new Events(db),goals:new Goals(db)}
}

export class PlanningService {
  readonly lists: {
    tasks: Pick<Tasks,'list'|'inclusive'>
    events: Pick<Events,'list'>
    goals: Pick<Goals,'list'>
  }
  constructor(private db:Database.Database) {
    this.lists = repositories(db)
  }
  write<T>(operation:(stores:ReturnType<typeof repositories>) => T) {
    return this.db.transaction(() => operation(repositories(this.db))).immediate()
  }
}
