use chrono::{Local, NaiveDate, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};

type Result<T> = std::result::Result<T, String>;
pub(crate) fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
pub(crate) fn id() -> String {
    uuid::Uuid::new_v4().to_string()
}
pub(crate) fn required(value: &str, label: &str) -> Result<()> {
    if value.trim().is_empty() || value.chars().count() > 200 {
        return Err(format!("{label}不能为空，且最多 200 字"));
    }
    Ok(())
}
pub(crate) fn date(value: &str) -> Result<()> {
    if value.len() != 10 || value < "1900-01-01" || value > "9999-12-31" {
        return Err("日期需介于 1900-01-01 与 9999-12-31".into());
    }
    let parsed =
        NaiveDate::parse_from_str(value, "%Y-%m-%d").map_err(|_| "日期格式无效".to_string())?;
    if parsed.format("%Y-%m-%d").to_string() != value {
        return Err("日期格式无效".into());
    }
    Ok(())
}
#[derive(Debug, Serialize, Deserialize)]
pub struct Course {
    pub id: Option<String>,
    pub name: String,
    pub location: String,
    pub color: String,
    #[serde(default)]
    pub created_at: String,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct Task {
    #[serde(default)]
    pub pinned: bool,
    pub id: Option<String>,
    pub course_id: Option<String>,
    pub title: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub due_date: Option<String>,
    #[serde(default)]
    pub completed: bool,
    #[serde(default)]
    pub created_at: String,
    pub completed_at: Option<String>,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct Exam {
    pub id: Option<String>,
    pub course_id: String,
    pub name: String,
    pub exam_date: String,
    pub notes: String,
}
#[derive(Serialize)]
pub struct Snapshot {
    pub courses: Vec<Course>,
    pub tasks: Vec<Task>,
    pub exams: Vec<Exam>,
    pub entries: Vec<crate::timetable::Entry>,
    pub exceptions: Vec<crate::timetable::Exception>,
    pub database_path: String,
    pub backup_warning: Option<String>,
}
pub struct Database {
    pub conn: Connection,
    pub path: PathBuf,
    pub backup_warning: Option<String>,
}

pub(crate) fn write_course(conn: &Connection, c: &Course) -> Result<String> {
    required(&c.name, "课程名称")?;
    if c.location.chars().count() > 200 {
        return Err("上课地点最多 200 字".into());
    }
    if c.color.len() != 7
        || !c.color.starts_with('#')
        || !c.color[1..].bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err("课程颜色无效".into());
    }
    let course_id = c.id.clone().unwrap_or_else(id);
    if c.id.is_some() {
        let changed = conn
            .execute(
                "UPDATE courses SET name=?,location=?,color=? WHERE id=?",
                params![c.name.trim(), c.location.trim(), c.color, course_id],
            )
            .map_err(err)?;
        if changed == 0 {
            return Err("课程不存在，请刷新后重试".into());
        }
    } else {
        conn.execute(
            "INSERT INTO courses VALUES(?,?,?,?,?)",
            params![
                course_id,
                c.name.trim(),
                c.location.trim(),
                c.color,
                Utc::now().to_rfc3339()
            ],
        )
        .map_err(err)?;
    }
    Ok(course_id)
}

impl Database {
    pub fn open(dir: &Path) -> Result<Self> {
        fs::create_dir_all(dir).map_err(err)?;
        let path = dir.join("study-desk.sqlite3");
        let existed = path.exists();
        let mut conn = Connection::open(&path).map_err(err)?;
        conn.busy_timeout(Duration::from_secs(5)).map_err(err)?;
        conn.execute_batch("PRAGMA foreign_keys=ON;").map_err(err)?;
        let version: u32 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(err)?;
        if version > 8 {
            return Err("数据库由更新版本创建，请升级 Study Desk 后再打开。".into());
        }
        let backup_warning = if existed {
            backup(&conn, &dir.join("backups")).err()
        } else {
            None
        };
        if let Some(ref warning) = backup_warning {
            eprintln!("Automatic backup failed: {warning}");
        }
        if version == 0 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/001_initial.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 2 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/002_timetable.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 3 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/003_course_plans.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 4 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/004_pinned_tasks.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 5 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/005_appearance.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 6 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/006_content_opacity.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 7 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/007_card_opacity.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        if version < 8 {
            let tx = conn.transaction().map_err(err)?;
            tx.execute_batch(include_str!("../migrations/008_standalone_tasks.sql"))
                .map_err(err)?;
            tx.commit().map_err(err)?;
        }
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;")
            .map_err(err)?;
        Ok(Self {
            conn,
            path,
            backup_warning,
        })
    }
    pub fn snapshot(&self) -> Result<Snapshot> {
        let mut stmt = self
            .conn
            .prepare("SELECT id,name,location,color,created_at FROM courses ORDER BY created_at,id")
            .map_err(err)?;
        let courses = stmt
            .query_map([], |r| {
                Ok(Course {
                    id: Some(r.get(0)?),
                    name: r.get(1)?,
                    location: r.get(2)?,
                    color: r.get(3)?,
                    created_at: r.get(4)?,
                })
            })
            .map_err(err)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(err)?;
        let mut stmt = self.conn.prepare("SELECT id,course_id,title,type,due_date,completed,created_at,completed_at,pinned FROM tasks ORDER BY created_at,id").map_err(err)?;
        let tasks = stmt
            .query_map([], |r| {
                Ok(Task {
                    pinned: r.get(8)?,
                    id: Some(r.get(0)?),
                    course_id: r.get(1)?,
                    title: r.get(2)?,
                    kind: r.get(3)?,
                    due_date: r.get(4)?,
                    completed: r.get(5)?,
                    created_at: r.get(6)?,
                    completed_at: r.get(7)?,
                })
            })
            .map_err(err)?
            .collect::<rusqlite::Result<_>>()
            .map_err(err)?;
        let mut stmt = self
            .conn
            .prepare("SELECT id,course_id,name,exam_date,notes FROM exams ORDER BY exam_date,id")
            .map_err(err)?;
        let exams = stmt
            .query_map([], |r| {
                Ok(Exam {
                    id: Some(r.get(0)?),
                    course_id: r.get(1)?,
                    name: r.get(2)?,
                    exam_date: r.get(3)?,
                    notes: r.get(4)?,
                })
            })
            .map_err(err)?
            .collect::<rusqlite::Result<_>>()
            .map_err(err)?;
        Ok(Snapshot {
            courses,
            tasks,
            exams,
            entries: crate::timetable::entries(&self.conn)?,
            exceptions: crate::timetable::exceptions(&self.conn)?,
            database_path: self.path.to_string_lossy().into_owned(),
            backup_warning: self.backup_warning.clone(),
        })
    }
    pub fn save_course(&mut self, c: Course) -> Result<()> {
        let tx = self.conn.transaction().map_err(err)?;
        write_course(&tx, &c)?;
        tx.commit().map_err(err)
    }
    pub fn save_task(&self, t: Task) -> Result<()> {
        required(&t.title, "任务名称")?;
        if !["review", "homework", "exam_prep", "other"].contains(&t.kind.as_str()) {
            return Err("任务类型无效".into());
        }
        if let Some(d) = &t.due_date {
            date(d)?;
        }
        if t.course_id.is_none() {
            if t.kind != "other" {
                return Err("课程外任务类型无效".into());
            }
            if t.due_date.is_none() {
                return Err("课程外任务必须填写截止日期".into());
            }
        }
        if let Some(task_id) = t.id {
            let n = self
                .conn
                .execute(
                    "UPDATE tasks SET course_id=?,title=?,type=?,due_date=?,pinned=? WHERE id=?",
                    params![
                        t.course_id,
                        t.title.trim(),
                        t.kind,
                        t.due_date,
                        t.pinned,
                        task_id
                    ],
                )
                .map_err(err)?;
            if n == 0 {
                return Err("任务不存在".into());
            }
        } else {
            self.conn
                .execute(
                    "INSERT INTO tasks(id,course_id,title,type,due_date,completed,created_at,completed_at,pinned) VALUES(?,?,?,?,?,0,?,NULL,?)",
                    params![
                        id(),
                        t.course_id,
                        t.title.trim(),
                        t.kind,
                        t.due_date,
                        Utc::now().to_rfc3339(),
                        t.pinned
                    ],
                )
                .map_err(err)?;
        }
        Ok(())
    }
    pub fn complete_task(&self, task_id: &str, completed: bool) -> Result<()> {
        let n = self
            .conn
            .execute(
                "UPDATE tasks SET completed=?,completed_at=? WHERE id=?",
                params![
                    completed,
                    if completed {
                        Some(Utc::now().to_rfc3339())
                    } else {
                        None
                    },
                    task_id
                ],
            )
            .map_err(err)?;
        if n == 0 {
            return Err("任务不存在".into());
        }
        Ok(())
    }
    pub fn set_task_pinned(&self, task_id: &str, pinned: bool) -> Result<()> {
        let changed = self
            .conn
            .execute(
                "UPDATE tasks SET pinned=? WHERE id=?",
                params![pinned, task_id],
            )
            .map_err(err)?;
        if changed == 0 {
            return Err("任务不存在".into());
        }
        Ok(())
    }
    pub fn save_exam(&self, e: Exam) -> Result<()> {
        required(&e.name, "考试名称")?;
        date(&e.exam_date)?;
        if e.notes.chars().count() > 4000 {
            return Err("备注最多 4000 字".into());
        }
        if let Some(exam_id) = e.id {
            let n = self
                .conn
                .execute(
                    "UPDATE exams SET name=?,exam_date=?,notes=? WHERE id=? AND course_id=?",
                    params![e.name.trim(), e.exam_date, e.notes, exam_id, e.course_id],
                )
                .map_err(err)?;
            if n == 0 {
                return Err("考试不存在".into());
            }
        } else {
            self.conn
                .execute(
                    "INSERT INTO exams VALUES(?,?,?,?,?)",
                    params![id(), e.course_id, e.name.trim(), e.exam_date, e.notes],
                )
                .map_err(err)?;
        }
        Ok(())
    }
    pub fn delete(&self, kind: &str, item_id: &str) -> Result<()> {
        let sql = match kind {
            "course" => "DELETE FROM courses WHERE id=?",
            "task" => "DELETE FROM tasks WHERE id=?",
            "exam" => "DELETE FROM exams WHERE id=?",
            "entry" => "DELETE FROM schedule_entries WHERE id=?",
            _ => return Err("未知的数据类型".into()),
        };
        self.conn.execute(sql, [item_id]).map_err(err)?;
        Ok(())
    }
}

fn backup(conn: &Connection, dir: &Path) -> Result<()> {
    fs::create_dir_all(dir).map_err(err)?;
    let destination = dir.join(format!(
        "study-desk-{}.sqlite3",
        Local::now().format("%Y-%m-%d")
    ));
    if !destination.exists() {
        let temp = dir.join(format!("{}.tmp", id()));
        if let Err(e) = conn.backup(rusqlite::MAIN_DB, &temp, None) {
            let _ = fs::remove_file(&temp);
            return Err(err(e));
        }
        if let Err(e) = fs::rename(&temp, &destination) {
            let _ = fs::remove_file(&temp);
            return Err(err(e));
        }
    }
    let mut entries: Vec<_> = fs::read_dir(dir)
        .map_err(err)?
        .filter_map(|e| e.ok())
        .filter(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            name.is_ascii()
                && name.starts_with("study-desk-")
                && name.ends_with(".sqlite3")
                && name.len() == 29
                && NaiveDate::parse_from_str(&name[11..21], "%Y-%m-%d").is_ok()
                && e.file_type().map(|t| t.is_file()).unwrap_or(false)
        })
        .collect();
    entries.sort_by_key(|e| e.file_name());
    let count = entries.len().saturating_sub(7);
    for entry in entries.into_iter().take(count) {
        fs::remove_file(entry.path()).map_err(err)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn course() -> Course {
        Course {
            id: None,
            name: "线性代数".into(),
            location: "六教".into(),
            color: "#6274c7".into(),
            created_at: String::new(),
        }
    }
    #[test]
    fn persists_crud_and_cascades() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        db.save_course(course()).unwrap();
        let cid = db.snapshot().unwrap().courses[0].id.clone().unwrap();
        db.save_task(Task {
            pinned: false,
            id: None,
            course_id: Some(cid.clone()),
            title: "练习".into(),
            kind: "homework".into(),
            due_date: Some("2026-09-20".into()),
            completed: false,
            created_at: String::new(),
            completed_at: None,
        })
        .unwrap();
        db.save_exam(Exam {
            id: None,
            course_id: cid.clone(),
            name: "期中".into(),
            exam_date: "2026-10-20".into(),
            notes: "教室 A".into(),
        })
        .unwrap();
        let mut snapshot = db.snapshot().unwrap();
        let tid = snapshot.tasks[0].id.clone().unwrap();
        db.complete_task(&tid, true).unwrap();
        let mut task = snapshot.tasks.remove(0);
        task.title = "更新任务".into();
        db.save_task(task).unwrap();
        let mut exam = snapshot.exams.remove(0);
        exam.name = "更新考试".into();
        db.save_exam(exam).unwrap();
        let mut c = snapshot.courses.remove(0);
        c.name = "更新课程".into();
        db.save_course(c).unwrap();
        drop(db);
        let db = Database::open(dir.path()).unwrap();
        let s = db.snapshot().unwrap();
        assert_eq!(s.tasks[0].title, "更新任务");
        assert!(s.tasks[0].completed);
        assert!(s.tasks[0].completed_at.is_some());
        assert_eq!(s.exams[0].name, "更新考试");
        assert_eq!(fs::read_dir(dir.path().join("backups")).unwrap().count(), 1);
        db.complete_task(&tid, false).unwrap();
        assert!(db.snapshot().unwrap().tasks[0].completed_at.is_none());
        db.delete("task", &tid).unwrap();
        db.delete("exam", s.exams[0].id.as_ref().unwrap()).unwrap();
        db.save_task(Task {
            pinned: false,
            id: None,
            course_id: Some(cid.clone()),
            title: "级联删除任务".into(),
            kind: "review".into(),
            due_date: None,
            completed: false,
            created_at: String::new(),
            completed_at: None,
        })
        .unwrap();
        db.save_exam(Exam {
            id: None,
            course_id: cid.clone(),
            name: "级联测试".into(),
            exam_date: "2026-11-20".into(),
            notes: String::new(),
        })
        .unwrap();
        db.delete("course", &cid).unwrap();
        let s = db.snapshot().unwrap();
        assert!(s.courses.is_empty() && s.tasks.is_empty() && s.exams.is_empty());
        let n: i64 = db
            .conn
            .query_row("SELECT count(*) FROM schedule_entries", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 0);
    }
    #[test]
    fn migrates_existing_tasks_and_persists_pin_without_changing_completion() {
        let dir = tempfile::tempdir().unwrap();
        let conn = Connection::open(dir.path().join("study-desk.sqlite3")).unwrap();
        for migration in [
            include_str!("../migrations/001_initial.sql"),
            include_str!("../migrations/002_timetable.sql"),
            include_str!("../migrations/003_course_plans.sql"),
        ] {
            conn.execute_batch(migration).unwrap();
        }
        conn.execute(
            "INSERT INTO courses VALUES('c','Course','A101','#6976cf','now')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO tasks VALUES('t','c','Long project','review','2027-01-01',0,'now',NULL)",
            [],
        )
        .unwrap();
        drop(conn);
        let db = Database::open(dir.path()).unwrap();
        assert!(!db.snapshot().unwrap().tasks[0].pinned);
        db.set_task_pinned("t", true).unwrap();
        db.complete_task("t", true).unwrap();
        let mut task = db.snapshot().unwrap().tasks.remove(0);
        task.title = "Updated project".into();
        db.save_task(task).unwrap();
        assert!(db.set_task_pinned("missing", true).is_err());
        drop(db);
        let db = Database::open(dir.path()).unwrap();
        let t = db.snapshot().unwrap().tasks.remove(0);
        assert!(t.pinned && t.completed && t.completed_at.is_some());
        assert_eq!(t.title, "Updated project");
        assert_eq!(t.due_date.as_deref(), Some("2027-01-01"));
        db.complete_task("t", false).unwrap();
        assert!(db.snapshot().unwrap().tasks[0].pinned);
        db.set_task_pinned("t", false).unwrap();
        assert!(!db.snapshot().unwrap().tasks[0].pinned);
    }
    #[test]
    fn validation_and_transaction() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let mut c = course();
        c.name = " ".into();
        assert!(db.save_course(c).is_err());
        assert!(db.snapshot().unwrap().courses.is_empty());
        assert!(date("2026-02-30").is_err());
        assert!(date("2024-02-29").is_ok());
        assert!(db
            .save_exam(Exam {
                id: None,
                course_id: "missing".into(),
                name: "考试".into(),
                exam_date: "2026-10-20".into(),
                notes: String::new()
            })
            .is_err());
    }
    #[test]
    fn backups_are_valid_daily_and_retained() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        db.save_course(course()).unwrap();
        let backups = dir.path().join("backups");
        fs::create_dir_all(&backups).unwrap();
        for day in 1..=10 {
            fs::write(
                backups.join(format!("study-desk-2000-01-{day:02}.sqlite3")),
                b"old",
            )
            .unwrap();
        }
        fs::write(backups.join("personal.sqlite3"), b"keep").unwrap();
        backup(&db.conn, &backups).unwrap();
        backup(&db.conn, &backups).unwrap();
        assert_eq!(fs::read_dir(&backups).unwrap().count(), 8);
        assert!(db.path.exists());
        let c = Connection::open(backups.join(format!(
            "study-desk-{}.sqlite3",
            Local::now().format("%Y-%m-%d")
        )))
        .unwrap();
        let n: i64 = c
            .query_row("SELECT count(*) FROM courses", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1);
    }
    #[test]
    fn backup_failure_preserves_main_database() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        db.save_course(course()).unwrap();
        drop(db);
        // A file where the backup directory should be causes a real I/O failure.
        fs::write(dir.path().join("backups"), b"blocked directory").unwrap();
        let db = Database::open(dir.path()).unwrap();
        assert!(db.backup_warning.is_some());
        assert_eq!(db.snapshot().unwrap().courses.len(), 1);
        assert_eq!(
            db.conn
                .query_row("PRAGMA integrity_check", [], |r| r.get::<_, String>(0))
                .unwrap(),
            "ok"
        );
    }
    #[test]
    fn migrates_content_opacity_to_card_opacity_without_losing_value() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(dir.path()).unwrap();
        db.conn
            .execute_batch(
                "ALTER TABLE app_settings RENAME COLUMN card_opacity TO content_opacity;
                 UPDATE app_settings SET content_opacity=60;
                 PRAGMA user_version=6;",
            )
            .unwrap();
        drop(db);
        let db = Database::open(dir.path()).unwrap();
        assert_eq!(
            db.conn
                .query_row(
                    "SELECT card_opacity FROM app_settings WHERE id=1",
                    [],
                    |r| r.get::<_, u8>(0)
                )
                .unwrap(),
            60
        );
        assert_eq!(
            db.conn
                .query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))
                .unwrap(),
            8
        );
        assert!(db
            .conn
            .prepare("SELECT content_opacity FROM app_settings")
            .is_err());
    }
    #[test]
    fn standalone_tasks_require_a_deadline_and_survive_course_deletion() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        db.save_course(course()).unwrap();
        let cid = db.snapshot().unwrap().courses[0].id.clone().unwrap();
        db.save_task(Task {
            pinned: false,
            id: None,
            course_id: None,
            title: "办理报名".into(),
            kind: "other".into(),
            due_date: Some("2026-12-01".into()),
            completed: false,
            created_at: String::new(),
            completed_at: None,
        })
        .unwrap();
        assert!(db
            .save_task(Task {
                pinned: false,
                id: None,
                course_id: None,
                title: "无日期".into(),
                kind: "other".into(),
                due_date: None,
                completed: false,
                created_at: String::new(),
                completed_at: None,
            })
            .is_err());
        assert!(db
            .save_task(Task {
                pinned: false,
                id: None,
                course_id: None,
                title: "错误分类".into(),
                kind: "homework".into(),
                due_date: Some("2026-12-02".into()),
                completed: false,
                created_at: String::new(),
                completed_at: None,
            })
            .is_err());
        db.delete("course", &cid).unwrap();
        let tasks = db.snapshot().unwrap().tasks;
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].course_id, None);
        assert_eq!(tasks[0].title, "办理报名");
    }
    #[test]
    fn newer_schema_is_not_downgraded() {
        let dir = tempfile::tempdir().unwrap();
        let db = Database::open(dir.path()).unwrap();
        db.conn.execute_batch("PRAGMA user_version=9").unwrap();
        drop(db);
        assert!(Database::open(dir.path()).is_err());
        let conn = Connection::open(dir.path().join("study-desk.sqlite3")).unwrap();
        assert_eq!(
            conn.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))
                .unwrap(),
            9
        );
    }
}
