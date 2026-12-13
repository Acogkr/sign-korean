-- Durable upload intent survives account deletion and a worker dying after R2.put.
CREATE TABLE media_upload (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL,
 size_bytes INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX media_upload_owner ON media_upload(owner_id);
ALTER TABLE media_deletion ADD COLUMN size_bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE media_deletion ADD COLUMN not_before INTEGER NOT NULL DEFAULT 0;
