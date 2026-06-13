-- ────────────────────────────────────────────────────────────────────
-- Seed an initial set of challenges so /api/challenges/today and the
-- challenges page are populated out of the box.
-- ────────────────────────────────────────────────────────────────────

INSERT INTO challenge (slug, title, description, domain, difficulty, xp_reward, challenge_type) VALUES
  ('design-twitter-notifications',
    'Design Twitter''s notification system',
    'System design · 45 min · Open-ended. Bonus XP if you justify your queue choice.',
    'System Design', 'HARD', 150, 'DAILY'),

  ('rate-limiter-basics',
    'Design a rate limiter that handles bursts',
    'Walk through algorithm choice, data structure, and failure modes.',
    'System Design', 'MEDIUM', 100, 'WEEKLY'),

  ('cycle-in-graph',
    'Find a cycle in a directed graph',
    'Use DFS with a recursion stack. Discuss edge cases for disconnected components.',
    'DSA', 'MEDIUM', 80, 'DAILY'),

  ('behavioral-conflict',
    'Behavioral: conflict at work',
    'Tell a STAR-format story about a real disagreement and how you resolved it.',
    'Behavioral', 'EASY', 60, 'WEEKLY'),

  ('react-perf-list',
    'Optimise a 10,000-item React list',
    'Walk through virtualization, memoization, and re-render triggers.',
    'Frontend', 'MEDIUM', 90, 'DAILY'),

  ('dp-pattern-mincost',
    'The min-cost DP pattern',
    'Solve three DP problems that reduce to "min cost to reach state X from state Y".',
    'DSA', 'HARD', 130, 'WEEKLY'),

  ('payments-ledger-design',
    'Design a payments ledger',
    'Pick a consistency model, justify it, and walk through reconciliation.',
    'System Design', 'HARD', 150, 'WEEKLY');
