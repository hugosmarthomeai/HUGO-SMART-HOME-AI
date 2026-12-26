-- HUGO SMART HOME AI — Cloud D1 Integrations & External API Keys
-- Version: 0002_integrations.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS home_integrations (
  id TEXT PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('ai_llm', 'alert_telegram', 'alert_webhook', 'alert_zalo')),
  provider TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  endpoint_url TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL DEFAULT '',
  secret_enc TEXT NOT NULL DEFAULT '',
  secret_hint TEXT NOT NULL DEFAULT '',
  extra_json TEXT NOT NULL DEFAULT '{}',
  enabled INTEGER NOT NULL DEFAULT 1,
  last_tested_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'untested',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (home_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_home_integrations_home ON home_integrations(home_id);

CREATE TABLE IF NOT EXISTS home_api_keys (
  id TEXT PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes_json TEXT NOT NULL DEFAULT '["status.read","alerts.trigger"]',
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_home_api_keys_home ON home_api_keys(home_id);
