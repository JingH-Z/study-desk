CREATE TABLE courses (
 id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(trim(name)) > 0), code TEXT NOT NULL DEFAULT '',
 color TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE course_schedules (
 id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), start_time TEXT NOT NULL, end_time TEXT
);
CREATE TABLE tasks (
 id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(trim(title)) > 0), type TEXT NOT NULL CHECK(type IN ('review','homework','exam_prep','other')),
 due_date TEXT, completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)), created_at TEXT NOT NULL, completed_at TEXT
);
CREATE TABLE exams (
 id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(trim(name)) > 0), exam_date TEXT NOT NULL, notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX tasks_course ON tasks(course_id);
CREATE INDEX exams_course_date ON exams(course_id, exam_date);
CREATE INDEX schedules_course ON course_schedules(course_id);
PRAGMA user_version = 1;
