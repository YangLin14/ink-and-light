CREATE TABLE IF NOT EXISTS photo_likes (
  photo_id TEXT NOT NULL,
  visitor TEXT NOT NULL,
  PRIMARY KEY (photo_id, visitor)
) WITHOUT ROWID;
