-- Professional links collected during onboarding had nowhere to live.
ALTER TABLE developer_profile ADD COLUMN linkedin_url VARCHAR(300);
ALTER TABLE developer_profile ADD COLUMN github_url VARCHAR(300);
ALTER TABLE developer_profile ADD COLUMN portfolio_url VARCHAR(300);
ALTER TABLE professional_profile ADD COLUMN linkedin_url VARCHAR(300);
ALTER TABLE professional_profile ADD COLUMN github_url VARCHAR(300);
ALTER TABLE professional_profile ADD COLUMN portfolio_url VARCHAR(300);
