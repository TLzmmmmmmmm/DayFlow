import type Database from 'better-sqlite3'

// Version 1 uses positional INSERTs. Validate column order as well as names.
const layout = {
  tasks: 'id title plan_date sort_order completed',
  events: 'id title start_at_ms end_at_ms category notes created_at_ms updated_at_ms',
  goals: 'id title',
  goal_steps: 'id goal_id title sort_order completed_at_ms',
  settings: 'key value_json',
  goal_progress: 'goal_id total_steps completed_steps'
}

function validateLayout(db: Database.Database) {
  const kind = db.prepare('SELECT type FROM sqlite_schema WHERE name=?').pluck()
  const fields = db.prepare('SELECT name FROM pragma_table_info(?) ORDER BY cid').pluck()
  for (const [name,columns] of Object.entries(layout)) {
    const type = name === 'goal_progress' ? 'view' : 'table'
    if (kind.get(name) !== type || fields.all(name).join(' ') !== columns) {
      throw new Error('Incompatible version 1 schema: '+name)
    }
  }
}

export function migrate(db: Database.Database) {
  db.transaction(() => {
    const version = db.pragma('user_version', { simple: true })
    if (version === 1) return validateLayout(db)
    if (version !== 0) throw new Error('Unsupported database version')
    db.exec(`
      CREATE TABLE tasks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          plan_date TEXT NOT NULL,
          sort_order INTEGER NOT NULL,
          completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
      );
      CREATE INDEX idx_tasks_day_order ON tasks(plan_date, sort_order);
      CREATE TABLE events (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          start_at_ms INTEGER NOT NULL,
          end_at_ms INTEGER NOT NULL,
          category TEXT NOT NULL DEFAULT 'personal',
          notes TEXT NOT NULL DEFAULT '',
          created_at_ms INTEGER NOT NULL,
          updated_at_ms INTEGER NOT NULL,
          CHECK (end_at_ms > start_at_ms)
      );
      CREATE INDEX idx_events_start ON events(start_at_ms);
      CREATE TABLE goals (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0)
      );
      CREATE TABLE goal_steps (
          id TEXT PRIMARY KEY NOT NULL,
          goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          sort_order INTEGER NOT NULL,
          completed_at_ms INTEGER
      );
      CREATE INDEX idx_goal_steps_order ON goal_steps(goal_id, sort_order);
      CREATE VIEW goal_progress AS
      SELECT g.id AS goal_id, COUNT(s.id) AS total_steps,
             COUNT(s.completed_at_ms) AS completed_steps
      FROM goals AS g LEFT JOIN goal_steps AS s ON s.goal_id = g.id
      GROUP BY g.id;
      CREATE TABLE settings (
          key TEXT PRIMARY KEY NOT NULL,
          value_json TEXT NOT NULL
      );
      PRAGMA user_version = 1;
    `)
    validateLayout(db)
  }).immediate()
}
