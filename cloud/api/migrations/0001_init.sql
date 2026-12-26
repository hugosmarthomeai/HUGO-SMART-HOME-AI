-- HUGO SMART HOME AI — Cloud D1 Initial Schema (Multi-tenant)
-- Version: 0001_init.sql

PRAGMA foreign_keys = ON;

-- 1. Users (internal UUID independent from phone number)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  phone_e164 TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  platform_role TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user', 'technician', 'super_admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending_verify', 'active', 'suspended', 'deleted')),
  phone_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 2. User Sessions (revocable refresh/session tracking)
CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL UNIQUE,
  device_label TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);

-- 3. OTP Challenges (hashed, expiring, rate-limited)
CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  phone_e164 TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('register', 'reset_password', 'change_phone', 'mfa')),
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_otp_phone_purpose ON otp_challenges(phone_e164, purpose, created_at DESC);

-- 4. Homes (Tenant root)
CREATE TABLE IF NOT EXISTS homes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  address_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 5. Home Members & Granular Device Permissions
CREATE TABLE IF NOT EXISTS home_members (
  home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('home_owner', 'member', 'guest')),
  device_permissions_json TEXT NOT NULL DEFAULT '{}',
  expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (home_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_home_members_user ON home_members(user_id);

-- 6. Hugo Boxes (Factory clean when home_id IS NULL)
CREATE TABLE IF NOT EXISTS boxes (
  id TEXT PRIMARY KEY,
  serial TEXT NOT NULL UNIQUE,
  home_id TEXT REFERENCES homes(id) ON DELETE SET NULL,
  auth_token_hash TEXT NOT NULL,
  hardware_type TEXT NOT NULL DEFAULT 'unknown',
  os_info TEXT NOT NULL DEFAULT '',
  software_version TEXT NOT NULL DEFAULT '0.1.0',
  status TEXT NOT NULL DEFAULT 'factory' CHECK (status IN ('factory', 'provisioned', 'online', 'offline', 'revoked')),
  shadow_mode INTEGER NOT NULL DEFAULT 1,
  last_seen_at TEXT,
  telemetry_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_boxes_home ON boxes(home_id);

-- 7. Box Activation Codes (One-time, expiring)
CREATE TABLE IF NOT EXISTS box_activations (
  id TEXT PRIMARY KEY,
  box_id TEXT NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
  activation_code_hash TEXT NOT NULL UNIQUE,
  target_phone_e164 TEXT,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  used_by_user_id TEXT REFERENCES users(id),
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 8. Temporary Technician Support Sessions (Explicit owner grant + audit)
CREATE TABLE IF NOT EXISTS support_sessions (
  id TEXT PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  box_id TEXT NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
  technician_user_id TEXT NOT NULL REFERENCES users(id),
  granted_by_user_id TEXT NOT NULL REFERENCES users(id),
  scopes_json TEXT NOT NULL DEFAULT '["network.survey","device.configure"]',
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_support_sessions_home ON support_sessions(home_id, expires_at);

-- 9. Module Entitlements (Ready for free / one-time / subscription)
CREATE TABLE IF NOT EXISTS home_entitlements (
  id TEXT PRIMARY KEY,
  home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  plan_type TEXT NOT NULL DEFAULT 'free' CHECK (plan_type IN ('free', 'one_time', 'subscription')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'revoked')),
  valid_until TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (home_id, module_key)
);

-- 10. OTA Releases & Canary Rollouts
CREATE TABLE IF NOT EXISTS ota_releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL DEFAULT 'canary' CHECK (channel IN ('canary', 'staging', 'stable')),
  target_arch TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  signature_ed25519 TEXT NOT NULL,
  download_url TEXT NOT NULL,
  min_compatible_version TEXT NOT NULL DEFAULT '0.1.0',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS ota_rollouts (
  id TEXT PRIMARY KEY,
  release_id TEXT NOT NULL REFERENCES ota_releases(id),
  box_id TEXT NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'downloading', 'applied', 'verified', 'rolled_back', 'failed')),
  detail TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 11. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  home_id TEXT REFERENCES homes(id),
  box_id TEXT REFERENCES boxes(id),
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('allow', 'deny', 'error')),
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_home_time ON audit_logs(home_id, created_at DESC);

-- 12. AI Usage & Cost Guardrails
CREATE TABLE IF NOT EXISTS ai_usage_daily (
  home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
  date_utc TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (home_id, date_utc, provider, model)
);
