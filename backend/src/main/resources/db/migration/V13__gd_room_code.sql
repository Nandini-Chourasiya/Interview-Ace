-- GD rooms get an opaque, unguessable public identifier (like the "rm-" codes
-- stranger-match sessions already use). Room ids are sequential integers, and
-- the join/detail endpoints used to take them directly — so every room was
-- enumerable by iterating /gd/room/1, /gd/room/2, ... The numeric id stays as
-- the internal PK/FK; all externally visible URLs and API paths switch to the
-- room_code.
--
-- Legacy rows are backfilled with a deterministic 'gd-legacy-{id}' code (plain
-- SQL has no portable secure-random). That IS guessable, but harmless: GD rooms
-- live ~20 minutes and the join path now 404s any room that isn't WAITING or
-- ACTIVE, so by the time this migration ships the legacy rooms are ENDED and
-- unjoinable. All rooms created after this migration get secure random codes.
ALTER TABLE gd_room ADD COLUMN room_code VARCHAR(40);
UPDATE gd_room SET room_code = 'gd-legacy-' || id;
ALTER TABLE gd_room ALTER COLUMN room_code SET NOT NULL;
CREATE UNIQUE INDEX idx_gd_room_code ON gd_room(room_code);
