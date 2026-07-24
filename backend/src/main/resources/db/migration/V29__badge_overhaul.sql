-- Overhaul the badge system: repeatable badges + a new badge set.
--
-- Repeatable badges are tracked with a per-user earned count (times_earned).
-- Streak badges additionally track how many cycles have been credited toward
-- the CURRENT streak run (streak_run) so that a streak which is broken and
-- rebuilt earns the badge AGAIN (LeetCode-style), rather than only counting the
-- single longest run. One-time badges simply keep times_earned = 1.

ALTER TABLE badge ADD COLUMN is_repeatable BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE earned_badge ADD COLUMN times_earned INT NOT NULL DEFAULT 1;
ALTER TABLE earned_badge ADD COLUMN streak_run INT NOT NULL DEFAULT 0;

-- The badge set is being replaced. Drop the old earned records and definitions;
-- users automatically re-earn the applicable new badges from their current
-- stats on the next badge check (any XP event, or viewing the badge panel).
DELETE FROM earned_badge;
DELETE FROM badge;

INSERT INTO badge (slug, name, description, icon, color, criteria, is_repeatable) VALUES
    ('first-interview', 'First Interview', 'Complete your first interview',        'rocket', '#d6f33d', 'interviews>=1',                 FALSE),
    ('streak-30',       '30-Day Streak',   'Complete a 30-day practice streak',    'fire',   '#ff8676', 'each completed 30-day streak',  TRUE),
    ('streak-100',      '100-Day Streak',  'Complete a 100-day practice streak',   'gem',    '#b8a3ff', 'each completed 100-day streak', TRUE),
    ('interviews-100',  '100 Interviews',  'Complete 100 interviews',              'mic',    '#e9f97a', 'interviews>=100',               FALSE),
    ('score-90',        '90%+ Score',      'Score 90%+ overall on an interview',   'star',   '#178a5a', 'each interview scored 90%+',    TRUE),
    ('top-100',         'Top 100',         'Reach the top 100 on the leaderboard', 'trophy', '#e9f97a', 'leaderboard rank <= 100',       FALSE),
    ('top-10',          'Top 10',          'Reach the top 10 on the leaderboard',  'crown',  '#ffb59a', 'leaderboard rank <= 10',        FALSE),
    ('rank-1',          'Rank #1',         'Reach rank #1 on the leaderboard',     'medal',  '#d6f33d', 'leaderboard rank = 1',          FALSE);
