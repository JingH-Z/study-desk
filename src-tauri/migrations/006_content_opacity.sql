ALTER TABLE app_settings
ADD COLUMN content_opacity INTEGER NOT NULL DEFAULT 100
CHECK(content_opacity BETWEEN 20 AND 100);

PRAGMA user_version=6;
