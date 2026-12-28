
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
PRAGMA user_version=4;
