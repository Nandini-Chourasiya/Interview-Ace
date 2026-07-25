-- Move résumés from public to private storage (BLK-03).
--
-- Résumés were written to the PUBLIC bucket and their absolute public URL kept
-- in developer_profile.resume_url. That URL needs no authentication, never
-- expires, and cannot be revoked — for a document carrying name, phone, email,
-- employment history and often a home address.
--
-- ADDITIVE ON PURPOSE. resume_path holds the new private storage locator; the
-- legacy resume_url column is left completely untouched so a code rollback
-- restores the previous behaviour exactly, with no data to restore. The old
-- column is dropped in a later release once the new path is verified in
-- production.
--
-- Legacy rows are NOT rewritten here. They resolve at read time: the filename
-- is derived from the old URL and looked up in private storage, which works for
-- every previous backend (Supabase public, Cloudinary, local disk) once the
-- objects have been copied across as part of this blocker's operational step.

ALTER TABLE developer_profile ADD COLUMN resume_path VARCHAR(500);
