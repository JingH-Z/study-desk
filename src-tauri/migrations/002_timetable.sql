ALTER TABLE courses RENAME COLUMN code TO location;
UPDATE courses SET location = '';

CREATE TABLE schedule_entries (
 id TEXT PRIMARY KEY,
 course_id TEXT REFERENCES courses(id) ON DELETE CASCADE,
 title TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '#6976cf',
 recurrence TEXT NOT NULL CHECK(recurrence IN ('weekly','once')),
 weekday INTEGER CHECK(weekday BETWEEN 0 AND 6),
 start_date TEXT, end_date TEXT, specific_date TEXT,
 created_at TEXT NOT NULL,
 CHECK((recurrence='weekly' AND weekday IS NOT NULL AND start_date IS NOT NULL AND end_date IS NOT NULL AND start_date<=end_date AND specific_date IS NULL)
    OR (recurrence='once' AND specific_date IS NOT NULL AND weekday IS NULL AND start_date IS NULL AND end_date IS NULL)),
 CHECK(course_id IS NOT NULL OR length(trim(title))>0)
);
CREATE TABLE schedule_slots (
 id INTEGER PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES schedule_entries(id) ON DELETE CASCADE,
 position INTEGER NOT NULL, time_mode TEXT NOT NULL CHECK(time_mode IN ('period','custom')),
 period_number INTEGER CHECK(period_number BETWEEN 1 AND 6), selected_subperiods TEXT NOT NULL DEFAULT '[]',
 start_time TEXT, end_time TEXT,
 CHECK((time_mode='period' AND period_number IS NOT NULL AND start_time IS NULL AND end_time IS NULL)
    OR (time_mode='custom' AND period_number IS NULL AND start_time IS NOT NULL AND end_time IS NOT NULL AND start_time<end_time)),
 UNIQUE(entry_id,position)
);
CREATE TABLE schedule_exceptions (
 id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES schedule_entries(id) ON DELETE CASCADE,
 date TEXT NOT NULL, exception_type TEXT NOT NULL CHECK(exception_type IN ('cancelled','override')),
 group_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(entry_id,date)
);
CREATE TABLE exception_slots (
 id INTEGER PRIMARY KEY, exception_id TEXT NOT NULL REFERENCES schedule_exceptions(id) ON DELETE CASCADE,
 position INTEGER NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL CHECK(start_time<end_time),
 UNIQUE(exception_id,position)
);
CREATE INDEX entries_course ON schedule_entries(course_id);
CREATE INDEX exceptions_date ON schedule_exceptions(date);

-- Existing legacy rules become bounded custom rules. The authorized test-data reset is a
-- separate maintenance operation, never an unconditional delete in an application migration.
INSERT INTO schedule_entries(id,course_id,recurrence,weekday,start_date,end_date,created_at)
 SELECT id,course_id,'weekly',weekday,'1900-01-01','9999-12-31',strftime('%Y-%m-%dT%H:%M:%SZ','now') FROM course_schedules;
INSERT INTO schedule_slots(entry_id,position,time_mode,start_time,end_time)
 SELECT id,0,'custom',start_time,coalesce(end_time,CASE WHEN start_time<'23:00' THEN strftime('%H:%M',start_time,'+1 hour') ELSE '23:59' END) FROM course_schedules WHERE start_time<'23:59';
DELETE FROM schedule_entries WHERE NOT EXISTS(SELECT 1 FROM schedule_slots s WHERE s.entry_id=schedule_entries.id);
DROP TABLE course_schedules;
PRAGMA user_version=2;
