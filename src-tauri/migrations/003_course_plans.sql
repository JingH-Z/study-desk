-- Retired weekly rules retain their explicit dated exceptions.
ALTER TABLE schedule_entries ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1));
ALTER TABLE schedule_exceptions ADD COLUMN location TEXT;
PRAGMA user_version=3;
