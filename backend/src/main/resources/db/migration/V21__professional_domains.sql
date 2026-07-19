-- Focus areas the professional picked at onboarding ("Domains you'll
-- interview in"). Previously only the first one survived (professional_profile.domain);
-- the full set now persists so booking flows can offer exactly these.
CREATE TABLE professional_domain (
    user_id BIGINT NOT NULL REFERENCES professional_profile(user_id) ON DELETE CASCADE,
    domain VARCHAR(40) NOT NULL,
    PRIMARY KEY (user_id, domain)
);

-- Backfill: existing professionals keep their single primary domain as the set.
INSERT INTO professional_domain (user_id, domain)
SELECT user_id, domain FROM professional_profile
WHERE domain IS NOT NULL AND domain <> '';
