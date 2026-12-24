import type Database from 'better-sqlite3'

// Only a genuinely empty database may be initialized. Never upgrade a V1 file.
const schema = `

      CREATE TABLE tasks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          original_date TEXT NOT NULL CHECK(date(original_date,'+0 days') IS original_date),
          plan_date TEXT NOT NULL CHECK(date(plan_date,'+0 days') IS plan_date),
          sort_order INTEGER NOT NULL,
          completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
      );
      CREATE INDEX idx_tasks_day_order ON tasks(plan_date, sort_order);
      CREATE TABLE events (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL CHECK (length(trim(title)) > 0),
          start_min INTEGER NOT NULL CHECK(typeof(start_min)='integer' AND start_min>=-1035593280),
          end_min INTEGER NOT NULL CHECK(typeof(end_min)='integer' AND end_min<4223371680),
          color_key INTEGER NOT NULL CHECK(typeof(color_key)='integer' AND color_key BETWEEN 0 AND 11),
          completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
          notes TEXT NOT NULL DEFAULT '',
          created_at_ms INTEGER NOT NULL,
          updated_at_ms INTEGER NOT NULL,
          CHECK (end_min > start_min)
      );
      CREATE INDEX idx_events_start ON events(start_min,id);
      CREATE INDEX idx_events_end ON events(end_min);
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
`

export function migrate(db:Database.Database) {
  const version = () => db.pragma('user_version',{simple:true})
  const empty = () => !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()
  if (version()===0 && empty()) {
    db.transaction(()=>{
      if(version()===2)return
      if(version()!==0 || !empty()) throw Error('Unexpected database')
      db.exec(schema)
      db.pragma('user_version = 2')
      validate(db)
    }).immediate()
    return
  }
  if(version()!==2) throw Error('Expected a V2 database')
  validate(db)
}

function validate(db:Database.Database) {
  const definitions = new Set(db.prepare('SELECT sql FROM sqlite_schema').pluck().all())
  for(const statement of schema.split(';')){
    if(statement.trim() && !definitions.has(statement.trim()))throw Error('Incompatible V2 schema')
  }
  if(db.pragma('integrity_check',{simple:true})!=='ok'||db.prepare('PRAGMA foreign_key_check').get())
    throw Error('Database integrity check failed')
}
