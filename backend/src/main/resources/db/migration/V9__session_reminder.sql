-- Track whether a "starting soon" reminder was already sent for a scheduled
-- session, so the reminder job never emails twice.
ALTER TABLE mock_session ADD COLUMN reminder_sent BOOLEAN NOT NULL DEFAULT FALSE;
