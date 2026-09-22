use crate::db::{date, err, id, required, Database};
use chrono::{Datelike, NaiveDate, NaiveTime, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
type Result<T> = std::result::Result<T, String>;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TimeSlot {
    pub time_mode: String,
    pub period_number: Option<u32>,
    #[serde(default)]
    pub selected_subperiods: Vec<u32>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Entry {
    pub id: Option<String>,
    pub course_id: Option<String>,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub notes: String,
    pub color: String,
    pub recurrence: String,
    pub weekday: Option<u32>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub specific_date: Option<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub archived: bool,
    pub slots: Vec<TimeSlot>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Segment {
    pub start_time: String,
    pub end_time: String,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct Exception {
    pub id: String,
    pub entry_id: String,
    pub date: String,
    pub exception_type: String,
    pub group_id: String,
    pub location: Option<String>,
    pub segments: Vec<Segment>,
}
#[derive(Deserialize)]
struct Period {
    number: u32,
    subperiods: Vec<[String; 2]>,
}

fn time(value: &str) -> Result<NaiveTime> {
    let t = NaiveTime::parse_from_str(value, "%H:%M").map_err(|_| "时间格式无效")?;
    if t.format("%H:%M").to_string() != value {
        return Err("时间格式无效".into());
    }
    Ok(t)
}
pub fn validate_segments(segments: &[Segment]) -> Result<()> {
    if segments.is_empty() || segments.len() > 60 {
        return Err("请设置 1～60 个时间片".into());
    }
    for s in segments {
        if time(&s.start_time)? >= time(&s.end_time)? {
            return Err("结束时间必须晚于开始时间（同一天）".into());
        }
    }
    Ok(())
}
fn validate_slots(slots: &[TimeSlot]) -> Result<()> {
    if slots.is_empty() || slots.len() > 30 {
        return Err("请设置 1～30 个授课时段".into());
    }
    let periods: Vec<Period> =
        serde_json::from_str(include_str!("../../src/lib/timetable/periods.json")).map_err(err)?;
    for s in slots {
        if s.time_mode == "period" {
            let p = periods
                .iter()
                .find(|p| Some(p.number) == s.period_number)
                .ok_or("大节无效")?;
            if s.start_time.is_some() || s.end_time.is_some() {
                return Err("大节模式不能同时设置自定义时间".into());
            }
            let mut seen = std::collections::HashSet::new();
            for n in &s.selected_subperiods {
                if *n == 0 || *n as usize > p.subperiods.len() || !seen.insert(n) {
                    return Err("小节选择无效或重复".into());
                }
            }
        } else if s.time_mode == "custom" {
            if s.period_number.is_some() || !s.selected_subperiods.is_empty() {
                return Err("自定义时间不能同时选择大节".into());
            }
            validate_segments(&[Segment {
                start_time: s.start_time.clone().ok_or("请填写开始时间")?,
                end_time: s.end_time.clone().ok_or("请填写结束时间")?,
            }])?;
        } else {
            return Err("未知时间模式".into());
        }
    }
    Ok(())
}
fn validate_entry(e: &Entry) -> Result<()> {
    if e.course_id.is_none() {
        required(&e.title, "日程名称")?;
    }
    if e.title.chars().count() > 200
        || e.location.chars().count() > 200
        || e.notes.chars().count() > 4000
    {
        return Err("名称/地点最多 200 字，备注最多 4000 字".into());
    }
    if e.color.len() != 7
        || !e.color.starts_with('#')
        || !e.color[1..].bytes().all(|c| c.is_ascii_hexdigit())
    {
        return Err("颜色无效".into());
    }
    match e.recurrence.as_str() {
        "weekly" => {
            let start = e.start_date.as_ref().ok_or("请填写开始日期")?;
            let end = e.end_date.as_ref().ok_or("请填写结束日期")?;
            date(start)?;
            date(end)?;
            if start > end || e.weekday.is_none_or(|w| w > 6) || e.specific_date.is_some() {
                return Err("周期范围或星期无效".into());
            }
        }
        "once" => {
            date(e.specific_date.as_ref().ok_or("请填写日期")?)?;
            if e.weekday.is_some() || e.start_date.is_some() || e.end_date.is_some() {
                return Err("单日安排不能同时设置周期".into());
            }
        }
        _ => return Err("未知重复方式".into()),
    }
    validate_slots(&e.slots)
}
fn slots(conn: &Connection, entry_id: &str) -> Result<Vec<TimeSlot>> {
    let mut stmt=conn.prepare("SELECT time_mode,period_number,selected_subperiods,start_time,end_time FROM schedule_slots WHERE entry_id=? ORDER BY position").map_err(err)?;
    let rows = stmt
        .query_map([entry_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, Option<u32>>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, Option<String>>(3)?,
                r.get::<_, Option<String>>(4)?,
            ))
        })
        .map_err(err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(err)?;
    rows.into_iter()
        .map(|(time_mode, period_number, json, start_time, end_time)| {
            Ok(TimeSlot {
                time_mode,
                period_number,
                selected_subperiods: serde_json::from_str(&json).map_err(err)?,
                start_time,
                end_time,
            })
        })
        .collect()
}
pub fn entries(conn: &Connection) -> Result<Vec<Entry>> {
    let mut stmt=conn.prepare("SELECT id,course_id,title,location,notes,color,recurrence,weekday,start_date,end_date,specific_date,created_at,archived FROM schedule_entries ORDER BY created_at,id").map_err(err)?;
    let mut rows = stmt
        .query_map([], |r| {
            Ok(Entry {
                id: Some(r.get(0)?),
                course_id: r.get(1)?,
                title: r.get(2)?,
                location: r.get(3)?,
                notes: r.get(4)?,
                color: r.get(5)?,
                recurrence: r.get(6)?,
                weekday: r.get(7)?,
                start_date: r.get(8)?,
                end_date: r.get(9)?,
                specific_date: r.get(10)?,
                created_at: r.get(11)?,
                archived: r.get(12)?,
                slots: vec![],
            })
        })
        .map_err(err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(err)?;
    for e in &mut rows {
        e.slots = slots(conn, e.id.as_deref().unwrap())?;
    }
    Ok(rows)
}
pub fn exceptions(conn: &Connection) -> Result<Vec<Exception>> {
    let mut stmt=conn.prepare("SELECT id,entry_id,date,exception_type,group_id,location FROM schedule_exceptions ORDER BY date,id").map_err(err)?;
    let mut rows = stmt
        .query_map([], |r| {
            Ok(Exception {
                id: r.get(0)?,
                entry_id: r.get(1)?,
                date: r.get(2)?,
                exception_type: r.get(3)?,
                group_id: r.get(4)?,
                location: r.get(5)?,
                segments: vec![],
            })
        })
        .map_err(err)?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(err)?;
    for e in &mut rows {
        let mut stmt=conn.prepare("SELECT start_time,end_time FROM exception_slots WHERE exception_id=? ORDER BY position").map_err(err)?;
        e.segments = stmt
            .query_map([&e.id], |r| {
                Ok(Segment {
                    start_time: r.get(0)?,
                    end_time: r.get(1)?,
                })
            })
            .map_err(err)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(err)?;
    }
    Ok(rows)
}
fn write_entry(conn: &Connection, e: &Entry) -> Result<()> {
    let eid = e.id.clone().unwrap_or_else(id);
    if e.id.is_some() {
        let changed=conn.execute("UPDATE schedule_entries SET course_id=?,title=?,location=?,notes=?,color=?,recurrence=?,weekday=?,start_date=?,end_date=?,specific_date=?,archived=? WHERE id=?",params![e.course_id,e.title.trim(),e.location.trim(),e.notes,e.color,e.recurrence,e.weekday,e.start_date,e.end_date,e.specific_date,e.archived,eid]).map_err(err)?;
        if changed == 0 {
            return Err("安排不存在，请刷新后重试".into());
        }
        conn.execute("DELETE FROM schedule_slots WHERE entry_id=?", [&eid])
            .map_err(err)?;
    } else {
        conn.execute(
                "INSERT INTO schedule_entries(id,course_id,title,location,notes,color,recurrence,weekday,start_date,end_date,specific_date,created_at,archived) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                params![
                    eid,
                    e.course_id,
                    e.title.trim(),
                    e.location.trim(),
                    e.notes,
                    e.color,
                    e.recurrence,
                    e.weekday,
                    e.start_date,
                    e.end_date,
                    e.specific_date,
                    Utc::now().to_rfc3339(),
                    e.archived
                ],
            )
            .map_err(err)?;
    }
    for (i, s) in e.slots.iter().enumerate() {
        conn.execute("INSERT INTO schedule_slots(entry_id,position,time_mode,period_number,selected_subperiods,start_time,end_time) VALUES(?,?,?,?,?,?,?)",params![eid,i as u32,s.time_mode,s.period_number,serde_json::to_string(&s.selected_subperiods).map_err(err)?,s.start_time,s.end_time]).map_err(err)?;
    }
    Ok(())
}
impl Database {
    pub fn save_entry(&mut self, e: Entry) -> Result<()> {
        validate_entry(&e)?;
        let tx = self.conn.transaction().map_err(err)?;
        write_entry(&tx, &e)?;
        tx.commit().map_err(err)
    }
    pub fn save_course_plan(
        &mut self,
        course: crate::db::Course,
        mut rules: Vec<Entry>,
    ) -> Result<()> {
        if rules.is_empty() || rules.len() > 60 {
            return Err("请设置 1～60 条每周安排".into());
        }
        let tx = self.conn.transaction().map_err(err)?;
        let cid = crate::db::write_course(&tx, &course)?;
        let existing = entries(&tx)?;
        let mut retained = std::collections::HashSet::new();
        for rule in &mut rules {
            if rule.recurrence != "weekly" {
                return Err("课程长期安排必须每周重复".into());
            }
            if let Some(eid) = &rule.id {
                if !retained.insert(eid.clone())
                    || !existing.iter().any(|e| {
                        e.id.as_ref() == Some(eid)
                            && e.course_id.as_ref() == Some(&cid)
                            && e.recurrence == "weekly"
                            && !e.archived
                    })
                {
                    return Err("课程安排不存在或不属于此课程".into());
                }
            }
            rule.course_id = Some(cid.clone());
            rule.archived = false;
            validate_entry(rule)?;
            write_entry(&tx, rule)?;
        }
        for e in existing.iter().filter(|e| {
            e.course_id.as_ref() == Some(&cid) && e.recurrence == "weekly" && !e.archived
        }) {
            if !retained.contains(e.id.as_ref().unwrap()) {
                tx.execute("UPDATE schedule_entries SET archived=1 WHERE id=?", [&e.id])
                    .map_err(err)?;
            }
        }
        tx.commit().map_err(err)
    }
    #[cfg(test)]
    pub fn set_exception(
        &mut self,
        entry_ids: Vec<String>,
        day: String,
        kind: String,
        segments: Vec<Segment>,
    ) -> Result<()> {
        self.set_exception_with_location(entry_ids, day, kind, segments, None)
    }
    pub fn set_exception_with_location(
        &mut self,
        entry_ids: Vec<String>,
        day: String,
        kind: String,
        segments: Vec<Segment>,
        location: Option<String>,
    ) -> Result<()> {
        if location.as_ref().is_some_and(|s| s.chars().count() > 200) {
            return Err("当天地点最多 200 字".into());
        }
        date(&day)?;
        if entry_ids.is_empty() || entry_ids.len() > 100 {
            return Err("请选择当天课程实例".into());
        }
        if kind == "override" {
            validate_segments(&segments)?;
        } else if kind != "cancelled" && kind != "restore" {
            return Err("未知的单日调整".into());
        }
        let entries = entries(&self.conn)?;
        let selected = entry_ids
            .iter()
            .map(|id| {
                entries
                    .iter()
                    .find(|e| e.id.as_ref() == Some(id))
                    .ok_or("安排不存在".to_string())
            })
            .collect::<Result<Vec<_>>>()?;
        let old_exceptions = exceptions(&self.conn)?;
        for e in &selected {
            let has_exception = old_exceptions
                .iter()
                .any(|x| Some(&x.entry_id) == e.id.as_ref() && x.date == day);
            if e.recurrence != "weekly"
                || (!has_exception
                    && (e.archived
                        || e.start_date.as_ref().is_none_or(|d| d > &day)
                        || e.end_date.as_ref().is_none_or(|d| d < &day)
                        || Some(
                            NaiveDate::parse_from_str(&day, "%Y-%m-%d")
                                .map_err(err)?
                                .weekday()
                                .num_days_from_sunday(),
                        ) != e.weekday))
            {
                return Err("该日期不是周期规则的上课日".into());
            }
            if e.course_id != selected[0].course_id
                || (e.course_id.is_none() && entry_ids.len() > 1)
            {
                return Err("不能将不同课程或日程作为同一个实例调整".into());
            }
        }
        let tx = self.conn.transaction().map_err(err)?;
        let group = id();
        for entry_id in entry_ids {
            tx.execute(
                "DELETE FROM schedule_exceptions WHERE entry_id=? AND date=?",
                params![entry_id, day],
            )
            .map_err(err)?;
            if kind == "restore" {
                continue;
            }
            let exception_id = id();
            tx.execute(
                "INSERT INTO schedule_exceptions(id,entry_id,date,exception_type,group_id,created_at,location) VALUES(?,?,?,?,?,?,?)",
                params![
                    exception_id,
                    entry_id,
                    day,
                    kind,
                    group,
                    Utc::now().to_rfc3339(),
                    location
                ],
            )
            .map_err(err)?;
            if kind == "override" {
                for (i, s) in segments.iter().enumerate() {
                    tx.execute("INSERT INTO exception_slots(exception_id,position,start_time,end_time) VALUES(?,?,?,?)",params![exception_id,i as u32,s.start_time,s.end_time]).map_err(err)?;
                }
            }
        }
        tx.commit().map_err(err)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn course(db: &mut Database) -> String {
        db.save_course(crate::db::Course {
            id: None,
            name: "高等数学".into(),
            location: "六教6A201".into(),
            color: "#6976cf".into(),
            created_at: String::new(),
        })
        .unwrap();
        db.snapshot().unwrap().courses[0].id.clone().unwrap()
    }
    fn rule(course_id: Option<String>) -> Entry {
        Entry {
            id: None,
            course_id,
            title: "小组讨论".into(),
            location: String::new(),
            notes: String::new(),
            color: "#359480".into(),
            recurrence: "weekly".into(),
            weekday: Some(1),
            start_date: Some("2026-01-01".into()),
            end_date: Some("2026-06-07".into()),
            specific_date: None,
            created_at: String::new(),
            archived: false,
            slots: vec![TimeSlot {
                time_mode: "period".into(),
                period_number: Some(2),
                selected_subperiods: vec![1, 3],
                start_time: None,
                end_time: None,
            }],
        }
    }
    fn times() -> Vec<Segment> {
        vec![Segment {
            start_time: "18:00".into(),
            end_time: "20:00".into(),
        }]
    }
    #[test]
    fn course_plan_is_atomic_and_preserves_exceptions_and_retired_rules() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let c = || crate::db::Course {
            id: None,
            name: "Physics".into(),
            location: "A414".into(),
            color: "#6976cf".into(),
            created_at: String::new(),
        };
        let mut invalid = rule(None);
        invalid.slots.clear();
        assert!(db.save_course_plan(c(), vec![rule(None), invalid]).is_err());
        assert!(db.snapshot().unwrap().courses.is_empty());
        assert!(entries(&db.conn).unwrap().is_empty());
        db.save_course_plan(c(), vec![rule(None), rule(None)])
            .unwrap();
        let all = entries(&db.conn).unwrap();
        let original_id = all[0].id.clone().unwrap();
        let retired_id = all[1].id.clone().unwrap();
        for eid in [&original_id, &retired_id] {
            db.set_exception_with_location(
                vec![eid.clone()],
                "2026-01-05".into(),
                "override".into(),
                times(),
                Some("B101".into()),
            )
            .unwrap();
        }
        let mut updated = all[0].clone();
        updated.weekday = Some(3);
        updated.start_date = Some("2026-02-01".into());
        let mut saved_course = db.snapshot().unwrap().courses.remove(0);
        saved_course.location = "A201".into();
        db.save_course_plan(saved_course, vec![updated]).unwrap();
        assert_eq!(exceptions(&db.conn).unwrap().len(), 2);
        assert_eq!(
            entries(&db.conn)
                .unwrap()
                .iter()
                .filter(|e| !e.archived)
                .count(),
            1
        );
        assert!(
            entries(&db.conn)
                .unwrap()
                .iter()
                .find(|e| e.id.as_ref() == Some(&retired_id))
                .unwrap()
                .archived
        );
        // Old explicit dates remain editable/restorable even outside the new rule range.
        db.set_exception_with_location(
            vec![original_id],
            "2026-01-05".into(),
            "override".into(),
            times(),
            Some("C202".into()),
        )
        .unwrap();
        drop(db);
        let mut db = Database::open(dir.path()).unwrap();
        assert!(exceptions(&db.conn)
            .unwrap()
            .iter()
            .any(|e| e.location.as_deref() == Some("C202")));
        db.set_exception(
            vec![retired_id],
            "2026-01-05".into(),
            "restore".into(),
            vec![],
        )
        .unwrap();
        assert_eq!(exceptions(&db.conn).unwrap().len(), 1);
    }
    #[test]
    fn v1_migration_preserves_non_test_data_and_removes_legacy_code() {
        let dir = tempfile::tempdir().unwrap();
        let conn = Connection::open(dir.path().join("study-desk.sqlite3")).unwrap();
        conn.execute_batch(include_str!("../migrations/001_initial.sql"))
            .unwrap();
        conn.execute(
            "INSERT INTO courses VALUES('course','高等数学','MATH','#6976cf','now')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO course_schedules VALUES('legacy','course',1,'10:00',NULL)",
            [],
        )
        .unwrap();
        drop(conn);
        let db = Database::open(dir.path()).unwrap();
        let s = db.snapshot().unwrap();
        assert_eq!(s.courses[0].location, "");
        assert_eq!(s.entries[0].slots[0].start_time.as_deref(), Some("10:00"));
        assert_eq!(s.entries[0].slots[0].end_time.as_deref(), Some("11:00"));
        assert!(db.conn.prepare("SELECT code FROM courses").is_err());
        assert!(db.conn.prepare("SELECT * FROM course_schedules").is_err());
        assert_eq!(
            db.conn
                .query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))
                .unwrap(),
            7
        );
    }
    #[test]
    fn structured_slots_exceptions_persist_and_course_delete_cascades() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let cid = course(&mut db);
        db.save_entry(rule(Some(cid.clone()))).unwrap();
        let eid = entries(&db.conn).unwrap()[0].id.clone().unwrap();
        db.set_exception(
            vec![eid.clone()],
            "2026-01-05".into(),
            "cancelled".into(),
            vec![],
        )
        .unwrap();
        db.set_exception(
            vec![eid.clone()],
            "2026-01-12".into(),
            "override".into(),
            times(),
        )
        .unwrap();
        drop(db);
        let db = Database::open(dir.path()).unwrap();
        let s = db.snapshot().unwrap();
        assert_eq!(s.courses[0].location, "六教6A201");
        assert_eq!(s.entries[0].slots[0].selected_subperiods, vec![1, 3]);
        assert_eq!(s.exceptions.len(), 2);
        assert_eq!(s.exceptions[1].segments[0].start_time, "18:00");
        assert_eq!(s.entries[0].start_date.as_deref(), Some("2026-01-01"));
        db.delete("course", &cid).unwrap();
        for table in [
            "schedule_entries",
            "schedule_slots",
            "schedule_exceptions",
            "exception_slots",
        ] {
            assert_eq!(
                db.conn
                    .query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r
                        .get::<_, u32>(0))
                    .unwrap(),
                0
            );
        }
    }
    #[test]
    fn merged_instance_exception_is_atomic_shared_and_restorable() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let cid = course(&mut db);
        db.save_entry(rule(Some(cid.clone()))).unwrap();
        db.save_entry(rule(Some(cid))).unwrap();
        let ids: Vec<_> = entries(&db.conn)
            .unwrap()
            .into_iter()
            .map(|e| e.id.unwrap())
            .collect();
        db.set_exception(ids.clone(), "2026-01-05".into(), "override".into(), times())
            .unwrap();
        let ex = exceptions(&db.conn).unwrap();
        assert_eq!(ex.len(), 2);
        assert_eq!(ex[0].group_id, ex[1].group_id);
        let mut invalid = ids.clone();
        invalid.push("missing".into());
        assert!(db
            .set_exception(invalid, "2026-01-05".into(), "cancelled".into(), vec![])
            .is_err());
        assert!(exceptions(&db.conn)
            .unwrap()
            .iter()
            .all(|e| e.exception_type == "override"));
        db.set_exception(ids, "2026-01-05".into(), "restore".into(), vec![])
            .unwrap();
        assert!(exceptions(&db.conn).unwrap().is_empty());
        assert_eq!(entries(&db.conn).unwrap().len(), 2);
    }
    #[test]
    fn standalone_one_off_edit_delete_does_not_create_course() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let mut e = rule(None);
        e.recurrence = "once".into();
        e.weekday = None;
        e.start_date = None;
        e.end_date = None;
        e.specific_date = Some("2026-01-10".into());
        db.save_entry(e).unwrap();
        let mut e = entries(&db.conn).unwrap().remove(0);
        e.title = "更新讨论".into();
        e.location = "图书馆".into();
        let eid = e.id.clone().unwrap();
        db.save_entry(e).unwrap();
        assert!(db.snapshot().unwrap().courses.is_empty());
        assert_eq!(entries(&db.conn).unwrap()[0].location, "图书馆");
        assert!(db
            .set_exception(
                vec![eid.clone()],
                "2026-01-10".into(),
                "cancelled".into(),
                vec![]
            )
            .is_err());
        db.delete("entry", &eid).unwrap();
        assert!(entries(&db.conn).unwrap().is_empty());
    }
    #[test]
    fn invalid_slots_dates_and_foreign_keys_are_rejected_without_partial_changes() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let cid = course(&mut db);
        let mut e = rule(Some(cid.clone()));
        e.slots[0].selected_subperiods = vec![4];
        assert!(db.save_entry(e).is_err());
        let mut e = rule(Some(cid.clone()));
        e.start_date = Some("2026-07-01".into());
        assert!(db.save_entry(e).is_err());
        let mut e = rule(Some(cid));
        e.slots = vec![TimeSlot {
            time_mode: "custom".into(),
            period_number: None,
            selected_subperiods: vec![],
            start_time: Some("20:00".into()),
            end_time: Some("19:00".into()),
        }];
        assert!(db.save_entry(e).is_err());
        assert!(entries(&db.conn).unwrap().is_empty());
        db.save_entry(rule(None)).unwrap();
        let mut e = entries(&db.conn).unwrap().remove(0);
        let eid = e.id.clone().unwrap();
        db.set_exception(
            vec![eid.clone()],
            "2026-01-05".into(),
            "cancelled".into(),
            vec![],
        )
        .unwrap();
        e.course_id = Some("missing".into());
        assert!(db.save_entry(e).is_err());
        assert_eq!(exceptions(&db.conn).unwrap().len(), 1);
        assert!(db
            .set_exception(vec![eid], "2026-01-06".into(), "override".into(), times())
            .is_err());
    }
    #[test]
    fn editing_whole_rule_preserves_all_exceptions() {
        let dir = tempfile::tempdir().unwrap();
        let mut db = Database::open(dir.path()).unwrap();
        let cid = course(&mut db);
        db.save_entry(rule(Some(cid.clone()))).unwrap();
        db.save_entry(rule(Some(cid))).unwrap();
        let all = entries(&db.conn).unwrap();
        for e in &all {
            db.set_exception(
                vec![e.id.clone().unwrap()],
                "2026-01-05".into(),
                "cancelled".into(),
                vec![],
            )
            .unwrap();
        }
        let mut e = all[0].clone();
        e.slots[0].selected_subperiods = vec![2];
        db.save_entry(e).unwrap();
        assert_eq!(exceptions(&db.conn).unwrap().len(), 2);
        assert_eq!(
            entries(&db.conn).unwrap()[0].slots[0].selected_subperiods,
            vec![2]
        );
    }
}
