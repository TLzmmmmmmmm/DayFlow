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

const extra = `
CREATE TABLE series (
  id TEXT PRIMARY KEY NOT NULL,
  first INTEGER NOT NULL,
  duration INTEGER NOT NULL CHECK(duration>0),
  days TEXT NOT NULL,
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  colorKey INTEGER NOT NULL CHECK(colorKey BETWEEN 0 AND 11),
  createdAtMs INTEGER NOT NULL,
  stop INTEGER,
  revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE occurrence_state (
  series_id TEXT NOT NULL REFERENCES series(id),
  start INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('excluded','done','open')),
  stamp INTEGER NOT NULL,
  PRIMARY KEY(series_id,start)
);
`

const four = `
CREATE TABLE event_rules (
 series_id TEXT NOT NULL REFERENCES series(id), since INTEGER NOT NULL,
 first INTEGER NOT NULL, duration INTEGER NOT NULL CHECK(duration>0),
 days TEXT NOT NULL, title TEXT NOT NULL, notes TEXT NOT NULL,
 PRIMARY KEY(series_id,since)
);
CREATE TABLE event_pins (
 series_id TEXT NOT NULL, start INTEGER NOT NULL, duration INTEGER NOT NULL,
 days TEXT NOT NULL, title TEXT NOT NULL, notes TEXT NOT NULL,
 PRIMARY KEY(series_id,start),
 FOREIGN KEY(series_id,start) REFERENCES occurrence_state(series_id,start)
);
CREATE TABLE task_series (
 id TEXT PRIMARY KEY NOT NULL, first INTEGER NOT NULL, original TEXT NOT NULL,
 stop INTEGER, revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE task_rules (
 series_id TEXT NOT NULL REFERENCES task_series(id), since INTEGER NOT NULL,
 days TEXT NOT NULL, title TEXT NOT NULL, PRIMARY KEY(series_id,since)
);
CREATE TABLE task_state (
 series_id TEXT NOT NULL REFERENCES task_series(id), start INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('excluded','done','open')),
 title TEXT, days TEXT, PRIMARY KEY(series_id,start)
);
CREATE TABLE task_order (day TEXT PRIMARY KEY NOT NULL, keys_json TEXT NOT NULL);
`

const origins=`
CREATE TABLE event_origins (
 event_id TEXT PRIMARY KEY NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 series_id TEXT NOT NULL, start INTEGER NOT NULL,
 FOREIGN KEY(series_id,start) REFERENCES occurrence_state(series_id,start)
);
CREATE INDEX idx_event_origins_series ON event_origins(series_id);
`
const v4=schema+extra+four
// SQLite preserves the existing DDL and appends the column before the closing parenthesis.
const v5=v4.replaceAll('revision INTEGER NOT NULL DEFAULT 0\n)', 'revision INTEGER NOT NULL DEFAULT 0\n, deleted_on TEXT)')+origins

const v6=v5.replaceAll(', deleted_on TEXT)',', deleted_on TEXT, cleared_before INTEGER)')

export function migrate(db:Database.Database) {
  db.transaction(()=>{
    const version=db.pragma('user_version',{simple:true})
    if(version===0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()){
      db.exec(schema)
    }else if(version===2){
      validate(db,schema)
    }else if(version===3){
      validate(db,schema+extra)
    }else if(version===4){
      validate(db,v4)
    }else if(version===5){
      validate(db,v5)
    }else if(version===6){
      validate(db,v6)
      return
    }else throw Error('Unexpected database')
    if(version<4){
      if(version!==3)db.exec(extra)
      db.exec(four)
    }
    if(version<5){
      db.exec('ALTER TABLE series ADD COLUMN deleted_on TEXT; ALTER TABLE task_series ADD COLUMN deleted_on TEXT;')
      db.exec(origins)
    }
    db.exec('ALTER TABLE series ADD COLUMN cleared_before INTEGER; ALTER TABLE task_series ADD COLUMN cleared_before INTEGER;')
    validate(db,v6)
    db.pragma('user_version = 6')
  }).immediate()
}

function validate(db:Database.Database,sql:string) {
  const definitions = new Set(db.prepare('SELECT sql FROM sqlite_schema').pluck().all())
  for(const statement of sql.split(';')){
    if(statement.trim() && !definitions.has(statement.trim()))throw Error('Incompatible schema')
  }
  if(db.pragma('integrity_check',{simple:true})!=='ok'||db.prepare('PRAGMA foreign_key_check').get())
    throw Error('Database integrity check failed')
}
