CREATE TABLE IF NOT EXISTS preview_auth_limits (
  subject TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  hits INTEGER NOT NULL CHECK (hits > 0),
  PRIMARY KEY (subject,bucket)
);
