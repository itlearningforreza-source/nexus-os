-- Additive release-hardening columns and tables.
-- Safe to apply after 001_initial_schema.sql. No destructive rewrites.

ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_backup_hashes TEXT DEFAULT '[]';

ALTER TABLE emails ADD COLUMN IF NOT EXISTS delivery_status TEXT DEFAULT 'draft';
ALTER TABLE emails ADD COLUMN IF NOT EXISTS provider_message_id TEXT;
ALTER TABLE emails ADD COLUMN IF NOT EXISTS failure_reason TEXT;

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'succeeded', 'failed', 'dead')),
  payload TEXT NOT NULL,
  attempts INTEGER DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER DEFAULT 5 CHECK (max_attempts >= 1),
  run_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  timeout_ms INTEGER DEFAULT 30000 CHECK (timeout_ms > 0),
  idempotency_key TEXT,
  last_error TEXT,
  logs TEXT DEFAULT '[]',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobs_due ON jobs(status, run_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_idempotency ON jobs(organization_id, type, idempotency_key);

CREATE TABLE IF NOT EXISTS invoice_corrections (
  id TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
