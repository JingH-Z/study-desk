mod appearance;
mod db;
use tauri_plugin_dialog::DialogExt;
mod timetable;
use std::sync::Mutex;
use tauri::{Manager, State};
struct Store(Mutex<Result<db::Database, String>>);
fn access<T>(
    state: State<'_, Store>,
    f: impl FnOnce(&mut db::Database) -> Result<T, String>,
) -> Result<T, String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    let database = guard
        .as_mut()
        .map_err(|e| format!("数据库初始化失败：{e}"))?;
    f(database).map_err(|e| {
        eprintln!("Study Desk: {e}");
        e
    })
}
#[tauri::command]
fn snapshot(state: State<'_, Store>) -> Result<db::Snapshot, String> {
    access(state, |d| d.snapshot())
}
#[tauri::command]
fn save_course(state: State<'_, Store>, course: db::Course) -> Result<(), String> {
    access(state, |d| d.save_course(course))
}
#[tauri::command]
fn save_course_plan(
    state: State<'_, Store>,
    course: db::Course,
    rules: Vec<timetable::Entry>,
) -> Result<(), String> {
    access(state, |d| d.save_course_plan(course, rules))
}
#[tauri::command]
fn save_task(state: State<'_, Store>, task: db::Task) -> Result<(), String> {
    access(state, |d| d.save_task(task))
}
#[tauri::command]
fn save_exam(state: State<'_, Store>, exam: db::Exam) -> Result<(), String> {
    access(state, |d| d.save_exam(exam))
}
#[tauri::command]
fn complete_task(state: State<'_, Store>, id: String, completed: bool) -> Result<(), String> {
    access(state, |d| d.complete_task(&id, completed))
}
#[tauri::command]
fn set_task_pinned(state: State<'_, Store>, id: String, pinned: bool) -> Result<(), String> {
    access(state, |d| d.set_task_pinned(&id, pinned))
}
#[tauri::command]
fn delete_item(state: State<'_, Store>, kind: String, id: String) -> Result<(), String> {
    access(state, |d| d.delete(&kind, &id))
}
#[tauri::command]
fn save_entry(state: State<'_, Store>, entry: timetable::Entry) -> Result<(), String> {
    access(state, |d| d.save_entry(entry))
}
#[tauri::command]
fn set_exception(
    state: State<'_, Store>,
    entry_ids: Vec<String>,
    day: String,
    kind: String,
    segments: Vec<timetable::Segment>,
    location: Option<String>,
) -> Result<(), String> {
    access(state, |d| {
        d.set_exception_with_location(entry_ids, day, kind, segments, location)
    })
}
#[tauri::command]
fn get_appearance(state: State<'_, Store>) -> Result<appearance::Appearance, String> {
    access(state, |d| d.appearance())
}
#[tauri::command]
fn save_appearance(
    state: State<'_, Store>,
    options: appearance::AppearanceOptions,
) -> Result<appearance::Appearance, String> {
    access(state, |d| d.save_appearance(options))
}
#[tauri::command]
fn remove_appearance_asset(
    state: State<'_, Store>,
    kind: String,
) -> Result<appearance::Appearance, String> {
    access(state, |d| d.remove_appearance_asset(&kind))
}
#[tauri::command]
fn reset_appearance(state: State<'_, Store>) -> Result<appearance::Appearance, String> {
    access(state, |d| d.reset_appearance())
}
#[tauri::command]
async fn choose_appearance_asset(
    app: tauri::AppHandle,
    kind: String,
) -> Result<Option<appearance::Appearance>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (title, extensions): (&str, &[&str]) = match kind.as_str() {
            "background" => ("选择背景图片", &["jpg", "jpeg", "png", "webp"]),
            "font" => ("导入自定义字体", &["ttf", "otf", "woff", "woff2"]),
            _ => return Err("未知外观资源类型".into()),
        };
        let picker = app
            .dialog()
            .file()
            .set_title(title)
            .add_filter(title, extensions);
        let Some(file) = picker.blocking_pick_file() else {
            return Ok(None);
        };
        let path = file.into_path().map_err(db::err)?;
        access(app.state(), |d| d.import_appearance_asset(&path, &kind)).map(Some)
    })
    .await
    .map_err(db::err)?
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let result = app
                .path()
                .app_data_dir()
                .map_err(|e| e.to_string())
                .and_then(|path| db::Database::open(&path));
            if let Err(ref e) = result {
                eprintln!("Database initialization: {e}");
            }
            app.manage(Store(Mutex::new(result)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_appearance,
            save_appearance,
            choose_appearance_asset,
            remove_appearance_asset,
            reset_appearance,
            snapshot,
            save_course,
            save_course_plan,
            save_task,
            save_exam,
            complete_task,
            set_task_pinned,
            delete_item,
            save_entry,
            set_exception
        ])
        .run(tauri::generate_context!())
        .expect("无法启动 Study Desk");
}
