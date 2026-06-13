-- Seed badges + a couple of challenges so the platform isn't empty on first boot.

INSERT INTO badge (slug, name, description, icon, color, criteria) VALUES
    ('first-interview', 'First Interview', 'Complete your first AI interview', 'rocket', '#d6f33d', 'completed_ai_sessions>=1'),
    ('steady-hand', 'Steady Hand', '10 sessions in 10 days', 'check', '#178a5a', 'streak_days>=10'),
    ('top-100', 'Top 100', 'Reach top 100 on any leaderboard', 'star', '#e9f97a', 'leaderboard_rank<=100'),
    ('sharp-tongue', 'Sharp Tongue', 'Score 90+ on communication', 'target', '#ffb59a', 'best_communication_score>=90'),
    ('marathoner', 'Marathoner', '30-day streak', 'infinity', '#b8a3ff', 'streak_days>=30'),
    ('all-domains', 'All Domains', 'Practice in 6+ domains', 'diamond', '#ff8676', 'distinct_domains>=6');

INSERT INTO challenge (slug, title, description, domain, difficulty, xp_reward, challenge_type, expires_at) VALUES
    ('design-twitter-notifs', 'Design Twitter notification feed', 'System design · 45 min · justify your queue choice for bonus XP.', 'System Design', 'HARD', 150, 'DAILY', NULL),
    ('rate-limiter', 'Implement a token bucket rate limiter', 'Backend · Medium · TPS handling and burst tolerance.', 'Backend', 'MEDIUM', 120, 'WEEKLY', NULL),
    ('sliding-window-max', 'Sliding window maximum (with duplicates)', 'DSA · Medium · O(n) target.', 'DSA', 'MEDIUM', 110, 'WEEKLY', NULL),
    ('two-sum-sorted', 'Two Sum (sorted, with duplicates)', 'DSA · Easy', 'DSA', 'EASY', 50, 'EVERGREEN', NULL),
    ('accessible-combobox', 'Build an accessible combobox', 'Frontend · Medium · ARIA + keyboard nav.', 'Frontend', 'MEDIUM', 130, 'EVERGREEN', NULL);
