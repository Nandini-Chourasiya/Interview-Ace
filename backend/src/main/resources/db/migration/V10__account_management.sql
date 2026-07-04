-- Profile pausing: while paused_until is in the future the user is hidden
-- from professional search. Expires on its own — no scheduler needed.
ALTER TABLE users ADD COLUMN paused_until TIMESTAMP;
