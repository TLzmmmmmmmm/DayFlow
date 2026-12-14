import Database from 'better-sqlite3'

export function openDatabase(path: string): Database.Database {
  const database = new Database(path)
  try {
    database.pragma('foreign_keys = ON')
    database.pragma('journal_mode = WAL')
    return database
  } catch (error) {
    database.close()
    throw error
  }
}
