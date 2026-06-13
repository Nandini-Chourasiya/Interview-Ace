-- Demo/test professional accounts created during development must never show
-- in the public listing. They are deactivated (not deleted) so historical
-- sessions/reviews referencing them stay consistent.
UPDATE professional_profile
SET available = FALSE
WHERE user_id IN (
    SELECT id FROM users WHERE name IN ('Priya Raman', 'Sarah Connor')
);
