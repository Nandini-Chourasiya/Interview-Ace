-- Optimistic locking for entities updated concurrently: XP/streak on
-- developer profiles, rating aggregates on professional profiles, and
-- payment status transitions. Prevents silent lost updates.
ALTER TABLE developer_profile ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE professional_profile ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE payment ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
