import type Database from 'better-sqlite3'

export class TitleConflict extends Error {
  constructor(readonly current:string) { super() }
}

export class Repository {
  constructor(protected db: Database.Database) {}

  protected change(sql: string, ...args: unknown[]) {
    if (this.db.prepare(sql).run(...args).changes !== 1) throw new Error('Missing record')
  }
}
