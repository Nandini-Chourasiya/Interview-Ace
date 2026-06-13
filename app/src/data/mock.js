// Centralized mock data for dashboards + interviews.

export const DEV_USER = {
  name: "Arjun Mehta",
  initials: "AM",
  email: "arjun@example.com",
  role: "Developer",
  level: 7,
  xp: 1820,
  xpToNext: 2400,
  streak: 12,
  longestStreak: 18,
  totalInterviews: 142,
  avgScore: 87,
};

// PRO_USER and PROFESSIONALS mock arrays removed — the Professionals section
// renders exclusively from /api/professionals (real registered accounts).

export const UPCOMING_SESSIONS = [
  { id: "s1", with: "Priya Raman", initials: "PR", color: "#d6f33d", domain: "System Design", date: "Today · 6:00 PM", duration: 45, status: "confirmed", joinable: true },
  { id: "s2", with: "Marcus Lee", initials: "ML", color: "#ffb59a", domain: "Frontend", date: "Tomorrow · 11:00 AM", duration: 60, status: "confirmed", joinable: false },
  { id: "s3", with: "Sofia Alvarez", initials: "SA", color: "#b8a3ff", domain: "ML / NLP", date: "Fri · 4:30 PM", duration: 45, status: "confirmed", joinable: false },
];

export const INCOMING_REQUESTS = [
  { id: "r1", from: "Lina Park", initials: "LP", color: "#d6f33d", domain: "System Design", duration: 45, message: "Hi Priya, I have a Stripe loop next week. Need help with the payments-ledger style question.", time: "12 min ago" },
  { id: "r2", from: "Ravi Bhardwaj", initials: "RB", color: "#178a5a", domain: "Backend", duration: 60, message: "Looking to drill on distributed systems consistency tradeoffs. Cloudflare loop in 10 days.", time: "1h ago" },
  { id: "r3", from: "Emma Foster", initials: "EF", color: "#e9f97a", domain: "Product / PM", duration: 45, message: "Notion PM loop. I'd love a mock case interview with you.", time: "3h ago" },
  { id: "r4", from: "Joel Adeyemi", initials: "JA", color: "#ffb59a", domain: "Frontend", duration: 60, message: "Linear interview next week. Want to drill on real-world React perf.", time: "5h ago" },
];

export const RECENT_REPORTS = [
  { id: "rp1", domain: "System Design", role: "Staff SWE", date: "May 12", overall: 88, tech: 92, comm: 84, level: "Senior" },
  { id: "rp2", domain: "DSA", role: "SWE II", date: "May 10", overall: 76, tech: 82, comm: 70, level: "Mid" },
  { id: "rp3", domain: "Frontend", role: "Senior FE", date: "May 8", overall: 91, tech: 88, comm: 94, level: "Senior" },
  { id: "rp4", domain: "Behavioral", role: "EM", date: "May 6", overall: 84, tech: 78, comm: 90, level: "Senior" },
  { id: "rp5", domain: "ML", role: "ML Engineer", date: "May 3", overall: 72, tech: 76, comm: 68, level: "Mid" },
];

export const NOTIFICATIONS = [
  { id: "n1", type: "report", title: "Your AI Report is ready", body: "System Design · 88/100", time: "2m ago", unread: true },
  { id: "n2", type: "request", title: "Priya accepted your request", body: "Three slots offered for review", time: "1h ago", unread: true },
  { id: "n3", type: "badge", title: "Badge unlocked: Steady hand", body: "10 sessions in 10 days", time: "Yesterday", unread: false },
  { id: "n4", type: "leaderboard", title: "You jumped 3 ranks", body: "Now #41 on System Design weekly", time: "Yesterday", unread: false },
];

export const REVIEWS = [
  { name: "Lina P.", rating: 5, text: "Calm, structured, actually catches your gaps. Felt like a real loop.", time: "May 12" },
  { name: "Ravi B.", rating: 5, text: "The follow-ups were exactly what an interviewer would ask. Brutal in the best way.", time: "May 9" },
  { name: "Joel A.", rating: 4, text: "Strong. Pushed me on the rate-limiter design until I dropped the obvious solution.", time: "May 7" },
];

export const POSTS = [
  { id: "po1", author: "Naomi Chen", initials: "NC", role: "SWE @ Plaid", color: "#d6f33d", type: "EXPERIENCE", title: "Just got an offer from Plaid — here's exactly what they asked", excerpt: "5 rounds total: a phone screen (DSA — sliding window medium), two system design (rate limiter, then a payments ledger)…", upvotes: 412, comments: 87, time: "3h ago", tags: ["system-design", "plaid", "offer"] },
  { id: "po2", author: "Daniel Okafor", initials: "DO", role: "EM @ Datadog", color: "#178a5a", type: "ADVICE", title: "Stop optimizing for the first 5 minutes of your behavioral", excerpt: "Everyone over-rehearses the 'tell me about yourself' answer. I interview a lot…", upvotes: 287, comments: 54, time: "8h ago", tags: ["behavioral"] },
  { id: "po3", author: "Yusuf Ahmed", initials: "YA", role: "Frontend @ Linear", color: "#ffb59a", type: "QUESTION", title: "Did I bomb the system design round if I didn't draw the database choice?", excerpt: "I designed a notification system, the interviewer seemed happy, but I never said 'I'd use Postgres'…", upvotes: 64, comments: 31, time: "1d ago", tags: ["system-design"] },
  { id: "po4", author: "Priya Raman", initials: "PR", role: "Staff @ Stripe", color: "#b8a3ff", type: "CODING", title: "The one DP pattern that covers ~60% of interview DPs", excerpt: "If you can recognize when a problem reduces to 'minimum cost to reach state X from state Y'…", upvotes: 521, comments: 102, time: "2d ago", tags: ["dsa", "dp"] },
  { id: "po5", author: "Marcus Lee", initials: "ML", role: "Senior FE @ Linear", color: "#e9f97a", type: "EXPERIENCE", title: "Linear frontend interview, walked through", excerpt: "Skipped the leetcode, all live coding inside a real React app…", upvotes: 198, comments: 41, time: "3d ago", tags: ["frontend", "linear"] },
];

export const LEADERBOARD = [
  { rank: 1, name: "Arjun Sharma", initials: "AS", level: 42, xp: 28940, interviews: 312, domain: "DSA", score: 96, change: 0, color: "#ff8676" },
  { rank: 2, name: "Naomi Chen", initials: "NC", level: 39, xp: 26108, interviews: 287, domain: "System Design", score: 94, change: 1, color: "#d6f33d" },
  { rank: 3, name: "Lina Park", initials: "LP", level: 37, xp: 24010, interviews: 245, domain: "Frontend", score: 93, change: -1, color: "#b8a3ff" },
  { rank: 4, name: "Joel Adeyemi", initials: "JA", level: 35, xp: 22340, interviews: 219, domain: "Frontend", score: 92, change: 2, color: "#ffb59a" },
  { rank: 5, name: "Sarah Kim", initials: "SK", level: 33, xp: 21002, interviews: 198, domain: "ML", score: 91, change: 0, color: "#178a5a" },
  { rank: 6, name: "Ravi Bhardwaj", initials: "RB", level: 32, xp: 19890, interviews: 188, domain: "Backend", score: 90, change: -2, color: "#15163b" },
  { rank: 7, name: "Arjun Mehta", initials: "AM", level: 7, xp: 1820, interviews: 142, domain: "DSA", score: 87, change: 5, color: "#e9f97a", self: true },
  { rank: 8, name: "Emma Foster", initials: "EF", level: 28, xp: 17440, interviews: 165, domain: "Product", score: 89, change: 1, color: "#ff8676" },
  { rank: 9, name: "Tomás Vega", initials: "TV", level: 26, xp: 16030, interviews: 154, domain: "Mobile", score: 88, change: -1, color: "#178a5a" },
  { rank: 10, name: "Yusuf Ahmed", initials: "YA", level: 25, xp: 15240, interviews: 148, domain: "Security", score: 87, change: 3, color: "#b8a3ff" },
];

export const BADGES = [
  { name: "First Interview", icon: "🚀", earned: true, desc: "Complete your first AI interview", color: "#d6f33d" },
  { name: "Steady Hand", icon: "✓", earned: true, desc: "10 sessions in 10 days", color: "#178a5a" },
  { name: "Top 100", icon: "★", earned: true, desc: "Reach top 100 on any leaderboard", color: "#e9f97a" },
  { name: "Sharp Tongue", icon: "🎯", earned: true, desc: "Score 90+ on communication", color: "#ffb59a" },
  { name: "Marathoner", icon: "♾", earned: false, desc: "30-day streak", color: "#b8a3ff" },
  { name: "All Domains", icon: "◊", earned: false, desc: "Practice in 6+ domains", color: "#ff8676" },
];

export const SPARK_DATA = [42, 48, 53, 49, 61, 58, 71, 68, 78, 82, 84, 87];

export const SCORE_TREND = [
  { label: "Apr 18", score: 64, domain: "DSA" },
  { label: "Apr 22", score: 71, domain: "Behavioral" },
  { label: "Apr 25", score: 68, domain: "System Design" },
  { label: "Apr 29", score: 75, domain: "Frontend" },
  { label: "May 2", score: 79, domain: "DSA" },
  { label: "May 3", score: 72, domain: "ML" },
  { label: "May 6", score: 84, domain: "Behavioral" },
  { label: "May 8", score: 91, domain: "Frontend" },
  { label: "May 10", score: 76, domain: "DSA" },
  { label: "May 12", score: 88, domain: "System Design" },
];

export const SKILLS_RADAR = [
  { axis: "DSA", value: 0.72 },
  { axis: "System Design", value: 0.88 },
  { axis: "Communication", value: 0.84 },
  { axis: "Problem Solving", value: 0.79 },
  { axis: "Behavioral", value: 0.91 },
  { axis: "Coding", value: 0.76 },
];

export const GD_ROOMS = [
  {
    id: "gd1",
    topic: "Is AI replacing software engineers?",
    category: "General",
    members: 6,
    max: 10,
    status: "active",
    timeLeft: 18 * 60 + 32,
    xp: 80,
    participants: [
      { name: "Lina P.", initials: "LP", color: "#b8a3ff", speaking: true },
      { name: "Ravi B.", initials: "RB", color: "#178a5a", speaking: false },
      { name: "Emma F.", initials: "EF", color: "#e9f97a", speaking: false },
      { name: "Joel A.", initials: "JA", color: "#ffb59a", speaking: false },
      { name: "Naomi C.", initials: "NC", color: "#ff8676", speaking: false },
    ],
  },
  {
    id: "gd2",
    topic: "Startups vs Big Tech — which is better for your growth?",
    category: "Career",
    members: 3,
    max: 10,
    status: "waiting",
    timeLeft: null,
    xp: 80,
    participants: [
      { name: "Marcus L.", initials: "ML", color: "#d6f33d", speaking: false },
      { name: "Sofia A.", initials: "SA", color: "#b8a3ff", speaking: false },
      { name: "Yusuf A.", initials: "YA", color: "#178a5a", speaking: false },
    ],
  },
  {
    id: "gd3",
    topic: "Is a CS degree still worth it in 2025?",
    category: "Education",
    members: 9,
    max: 10,
    status: "active",
    timeLeft: 7 * 60 + 23,
    xp: 80,
    participants: [
      { name: "Priya R.", initials: "PR", color: "#d6f33d", speaking: false },
      { name: "Daniel O.", initials: "DO", color: "#178a5a", speaking: true },
    ],
  },
  {
    id: "gd4",
    topic: "Remote work vs in-office — what's truly better for engineers?",
    category: "Work Culture",
    members: 10,
    max: 10,
    status: "full",
    timeLeft: 12 * 60,
    xp: 80,
    participants: [],
  },
];

export const GD_TOPICS = [
  { id: "t1", title: "Is AI replacing software engineers?", category: "General" },
  { id: "t2", title: "Remote work vs in-office for engineers", category: "Work Culture" },
  { id: "t3", title: "Startups vs Big Tech — which is better for growth?", category: "Career" },
  { id: "t4", title: "Should engineers learn product management?", category: "Career" },
  { id: "t5", title: "Is a CS degree still worth it in 2025?", category: "Education" },
  { id: "t6", title: "Open source vs proprietary software — the future?", category: "Tech" },
  { id: "t7", title: "Should interviewing be project-based instead of LeetCode?", category: "General" },
  { id: "t8", title: "How important is communication vs technical skill for SWEs?", category: "Career" },
];

export const GD_MESSAGES = [
  { id: "gm1", from: "Lina P.", initials: "LP", color: "#b8a3ff", text: "I think AI is a powerful tool, not a replacement. Engineers who leverage it well will be 10× more productive than those who don't adapt.", time: "4m ago" },
  { id: "gm2", from: "Ravi B.", initials: "RB", color: "#178a5a", text: "Agreed on the tool angle — but junior roles are already seeing fewer openings. The entry-level pipeline is genuinely shrinking.", time: "3m ago" },
  { id: "gm3", from: "Emma F.", initials: "EF", color: "#e9f97a", text: "What about architecture and system design? Those decisions still require deep domain knowledge and human judgment that AI can't fully replicate yet.", time: "2m ago" },
  { id: "gm4", from: "Joel A.", initials: "JA", color: "#ffb59a", text: "Klarna publicly said AI replaced 700 support agents. That's not hypothetical anymore — it's happening right now in our industry.", time: "90s ago" },
  { id: "gm5", from: "Naomi C.", initials: "NC", color: "#ff8676", text: "They also reported quality issues afterward and had to re-hire. The headline doesn't tell the full story — nuance matters here.", time: "45s ago" },
];
