ALTER TABLE users ADD COLUMN IF NOT EXISTS fid TEXT;
CREATE TABLE IF NOT EXISTS dose_push_deliveries (
  dose_id UUID PRIMARY KEY REFERENCES dose_records(id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  message_id TEXT,
  error_code TEXT
);
CREATE INDEX IF NOT EXISTS idx_pending_dose_push_time ON dose_records(scheduled_at) WHERE status='pending';
