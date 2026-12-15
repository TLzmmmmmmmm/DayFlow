import type Database from 'better-sqlite3'
import { isDeepStrictEqual } from 'node:util'
import type { Table, Capture } from '../db/rows'

type Row = Record<string, string | number | null>
type Change = { table: Table, id: string, before?: Row, after?: Row }

export class Undo {
  private stack: Change[][] = []
  constructor(private db: Database.Database) {}

  private read(table: Table, id:string) {
    return this.db.prepare('SELECT * FROM '+table+' WHERE id=?').get(id) as Row | undefined
  }

  write<T>(operation:(capture:Capture) => T): T {
    const changes = new Map<string,Change>()
    const result = this.db.transaction(() => {
      const data = operation((table,id) => {
        const key = table + ':' + id
        if (!changes.has(key)) changes.set(key,{table,id,before:this.read(table,id)})
      })
      for (const change of changes.values()) change.after = this.read(change.table,change.id)
      return data
    }).immediate()
    const changed = [...changes.values()].filter(c => !isDeepStrictEqual(c.before,c.after))
    if (changed.length) this.stack.push(changed)
    return result
  }

  undo() {
    const changes = this.stack.at(-1)
    if (!changes) throw new Error('Nothing to undo')
    this.db.transaction(() => {
      for (const {table,id,before,after} of [...changes].reverse()) {
        if (!isDeepStrictEqual(this.read(table,id),after)) throw new Error('Record changed')
        if (!before) {
          // A different session may have added steps without modifying the parent row.
          if (table === 'goals' && this.db.prepare('SELECT 1 FROM goal_steps WHERE goal_id=?').get(id)) {
            throw new Error('Goal steps changed')
          }
          this.db.prepare('DELETE FROM '+table+' WHERE id=?').run(id)
        } else {
          // Only column names from SQLite and fixed repository table names enter the SQL.
          const columns = Object.keys(before).map(key => '"' + key.replaceAll('"','""') + '"')
          const sql = after
            ? 'UPDATE '+table+' SET '+columns.map(c => c+'=?').join(',')+' WHERE id=?'
            : 'INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(() => '?').join(',')+')'
          this.db.prepare(sql).run(...Object.values(before), ...after ? [id] : [])
        }
        if (!isDeepStrictEqual(this.read(table,id),before)) throw new Error('Restore failed')
      }
    }).immediate()
    this.stack.pop()
  }
}
