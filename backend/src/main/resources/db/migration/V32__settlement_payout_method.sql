-- Record HOW a professional payout was transferred, alongside the UTR.
--
-- Professional payouts stay deliberately manual (no Payout API): an admin moves
-- the money and records it here. Until now only the reference was captured, so
-- reconciling a UTR against a bank statement meant guessing the rail. Every new
-- payout must name its method.
--
-- Nullable because settlements paid before this migration have no method we
-- could honestly infer — those rows keep NULL and render as "—" rather than
-- being backfilled with a guess.

ALTER TABLE settlement ADD COLUMN payout_method VARCHAR(20);
