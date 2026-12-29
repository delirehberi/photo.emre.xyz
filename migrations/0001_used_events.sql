-- Used signed-event IDs, kept only while the event could still be accepted.
-- Written by src/lib/security/replay-store.ts (PHO-41).
CREATE TABLE IF NOT EXISTS used_events (
  event_id TEXT PRIMARY KEY NOT NULL,
  expires_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS used_events_expires_at ON used_events (expires_at);
