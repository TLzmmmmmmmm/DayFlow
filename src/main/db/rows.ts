import type Database from 'better-sqlite3'

export type Table = 'tasks' | 'events' | 'goals' | 'goal_steps'
export type Capture = (table: Table, id: string) => void

export class Repository {
  constructor(protected db: Database.Database, private capture?: Capture) {}

  protected change(table: Table, id: string, sql: string, ...args: unknown[]) {
    this.capture?.(table, id)
    if (this.db.prepare(sql).run(...args).changes !== 1) throw new Error('Missing record')
  }
}
