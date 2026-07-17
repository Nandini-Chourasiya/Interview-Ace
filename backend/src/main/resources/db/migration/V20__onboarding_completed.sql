-- Professionals become visible to the admin directory only after they finish
-- the onboarding wizard. Signup (email or Google) creates an empty profile row
-- up front, so a dedicated flag is needed to tell stubs from real submissions.
ALTER TABLE professional_profile ADD COLUMN onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill: any profile that already carries onboarding data was submitted
-- through the old flow — keep those visible. Untouched stub rows stay hidden.
UPDATE professional_profile SET onboarding_completed = TRUE
 WHERE headline IS NOT NULL OR bio IS NOT NULL OR hourly_rate_paise > 0;
