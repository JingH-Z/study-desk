CREATE TABLE tasks_v8 (
  id TEXT PRIMARY KEY,
  course_id TEXT REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('review','homework','exam_prep','other')),
  due_date TEXT,
  completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
  created_at TEXT NOT NULL,
  completed_at TEXT,
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
  CHECK(course_id IS NOT NULL OR due_date IS NOT NULL),
  CHECK(course_id IS NOT NULL OR type = 'other')
);

INSERT INTO tasks_v8(id,course_id,title,type,due_date,completed,created_at,completed_at,pinned)
SELECT id,course_id,title,type,due_date,completed,created_at,completed_at,pinned FROM tasks;

DROP TABLE tasks;
ALTER TABLE tasks_v8 RENAME TO tasks;
CREATE INDEX tasks_course ON tasks(course_id);
CREATE INDEX tasks_due ON tasks(completed,due_date,created_at);
PRAGMA user_version=8;
