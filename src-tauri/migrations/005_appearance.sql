CREATE TABLE app_settings (
 id INTEGER PRIMARY KEY CHECK(id=1),
 background_image_path TEXT,
 background_image_name TEXT,
 background_visibility INTEGER NOT NULL DEFAULT 40 CHECK(background_visibility BETWEEN 0 AND 100),
 background_fit TEXT NOT NULL DEFAULT 'cover' CHECK(background_fit IN ('cover','contain','stretch','center')),
 background_position TEXT NOT NULL DEFAULT 'center',
 font_mode TEXT NOT NULL DEFAULT 'system' CHECK(font_mode IN ('system','builtin','custom')),
 font_family TEXT NOT NULL DEFAULT 'system',
 custom_font_path TEXT,
 custom_font_name TEXT
);
INSERT INTO app_settings(id) VALUES(1);
PRAGMA user_version=5;
