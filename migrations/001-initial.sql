CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  rollover INTEGER NOT NULL DEFAULT 2 CHECK (rollover BETWEEN 0 AND 23),
  availability TEXT NOT NULL DEFAULT '[90,90,90,90,90,150,0]' CHECK (json_valid(availability)),
  weekly_target INTEGER NOT NULL DEFAULT 3 CHECK (weekly_target BETWEEN 1 AND 56)
);
INSERT INTO settings (id) VALUES (1);

CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE modules (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('trilha','roadmap')),
  position INTEGER NOT NULL
);

CREATE TABLE objectives (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES modules(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  url TEXT,
  verified_at TEXT,
  minutes INTEGER NOT NULL CHECK (minutes > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','started','done','known')),
  confidence INTEGER CHECK (confidence BETWEEN 1 AND 3),
  finished_day TEXT
);

CREATE TABLE dependencies (
  objective_id TEXT NOT NULL REFERENCES objectives(id),
  requires_id TEXT NOT NULL REFERENCES objectives(id),
  PRIMARY KEY (objective_id, requires_id),
  CHECK (objective_id <> requires_id)
);

CREATE TABLE resources (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  format TEXT NOT NULL,
  language TEXT NOT NULL,
  signal TEXT NOT NULL,
  note TEXT NOT NULL,
  cost TEXT NOT NULL,
  verified_at TEXT
);

CREATE TABLE objective_resources (
  objective_id TEXT NOT NULL REFERENCES objectives(id),
  resource_id TEXT NOT NULL REFERENCES resources(id),
  PRIMARY KEY (objective_id, resource_id)
);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  objective_id TEXT REFERENCES objectives(id),
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('study','practice','project','review')),
  origin TEXT NOT NULL CHECK (origin IN ('trilha','roadmap','estágio','pessoal')),
  bucket TEXT NOT NULL CHECK (bucket IN ('backlog','week','today','focus','done')),
  position INTEGER NOT NULL CHECK (position >= 0),
  planned_day TEXT,
  minutes INTEGER NOT NULL CHECK (minutes BETWEEN 5 AND 1440),
  deferrals INTEGER NOT NULL DEFAULT 0 CHECK (deferrals >= 0),
  checklist TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(checklist)),
  completed_at TEXT,
  completed_day TEXT,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1))
);
CREATE INDEX tasks_board ON tasks (bucket, archived, position);

CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('objectives','module','delivery')),
  module_id TEXT REFERENCES modules(id),
  target INTEGER NOT NULL CHECK (target > 0),
  created_day TEXT NOT NULL,
  due_day TEXT NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0 CHECK (delivered IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  occurred_at TEXT NOT NULL,
  civil_day TEXT NOT NULL
);
CREATE INDEX events_day ON events (civil_day, type);
