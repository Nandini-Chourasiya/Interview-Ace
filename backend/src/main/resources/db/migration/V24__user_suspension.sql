-- Admin account suspension. A suspended user keeps all their data but cannot
-- sign in (enforced in AuthService). Distinct from a professional's SUSPENDED
-- verification status (which only hides them from the directory) and from a
-- developer's self-service pause (paused_until) — this is an admin-imposed lock.
ALTER TABLE users ADD COLUMN suspended BOOLEAN NOT NULL DEFAULT FALSE;
