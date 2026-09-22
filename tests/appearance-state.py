"""Preserve only appearance settings/resources around desktop acceptance tests."""
import base64, json, os, sqlite3, sys
from pathlib import Path
root = Path(os.environ["APPDATA"]) / "com.studydesk.app"
backup = Path("test-results/appearance-state.json")
conn = sqlite3.connect(root / "study-desk.sqlite3")
conn.row_factory = sqlite3.Row
if sys.argv[1] == "backup":
    row = dict(conn.execute("SELECT * FROM app_settings WHERE id=1").fetchone())
    files = {}
    for key in ["background_image_path", "custom_font_path"]:
        if row[key]:
            path = (root / row[key]).resolve()
            if path.is_relative_to((root / "assets").resolve()) and path.is_file():
                files[row[key]] = base64.b64encode(path.read_bytes()).decode()
    backup.parent.mkdir(exist_ok=True)
    backup.write_text(json.dumps({"row":row,"files":files}), encoding="utf-8")
else:
    data = json.loads(backup.read_text(encoding="utf-8"))
    for relative, content in data["files"].items():
        path = (root / relative).resolve()
        assert path.is_relative_to((root / "assets").resolve())
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(base64.b64decode(content))
    row = data["row"]
    conn.execute("UPDATE app_settings SET " + ",".join(k+"=?" for k in row) + " WHERE id=1", list(row.values()))
    conn.commit()
conn.close()
