-- Admin-editable operational parameters (commission %, attendance threshold,
-- verification validity, etc.). A row here OVERRIDES the compiled-in env default
-- for that key; absent → the env default still applies. Keeps the platform
-- tunable without a redeploy while staying backward-compatible.
CREATE TABLE platform_setting (
    setting_key VARCHAR(80) PRIMARY KEY,
    setting_value VARCHAR(500) NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
