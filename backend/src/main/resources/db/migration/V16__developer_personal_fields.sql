-- Persist onboarding personal fields on the developer profile so they become
-- part of the user's stored profile (previously collected but discarded).
-- Backend is the source of truth; validation lives in UserService.
ALTER TABLE developer_profile ADD COLUMN date_of_birth DATE;
ALTER TABLE developer_profile ADD COLUMN phone VARCHAR(10);
ALTER TABLE developer_profile ADD COLUMN graduation_year INT;
ALTER TABLE developer_profile ADD COLUMN cgpa VARCHAR(10);
