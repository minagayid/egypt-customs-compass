CREATE TABLE IF NOT EXISTS preview_accounts (
  tenant TEXT NOT NULL,
  account_key TEXT NOT NULL,
  PRIMARY KEY (tenant, account_key)
);
CREATE TABLE IF NOT EXISTS preview_sessions (
  tenant TEXT NOT NULL,
  session_hash TEXT NOT NULL,
  account_key TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (tenant, session_hash),
  FOREIGN KEY (tenant, account_key) REFERENCES preview_accounts(tenant, account_key)
);
