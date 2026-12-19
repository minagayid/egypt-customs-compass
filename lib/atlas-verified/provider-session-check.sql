CREATE TABLE IF NOT EXISTS preview_session_provider (
 tenant TEXT NOT NULL,
 session_hash TEXT NOT NULL,
 sealed TEXT NOT NULL,
 PRIMARY KEY(tenant,session_hash),
 FOREIGN KEY(tenant,session_hash) REFERENCES preview_sessions(tenant,session_hash) ON DELETE CASCADE
);
