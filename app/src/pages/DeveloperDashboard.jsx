import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardMarquee } from "@/components/layout/DashboardMarquee";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
// Every metric below comes from /api/me/dashboard (backend-authoritative) or
// another real endpoint. Nothing is hardcoded, estimated or simulated — when a
// value doesn't exist yet the UI renders an empty state instead of a number.
import { useDashboardData } from "@/hooks/useDashboardData";
import { useAuth } from "@/lib/auth";

// ─── useCountUp ───────────────────────────────────────────────────────────────
const useCountUp = (target, duration = 1400, delay = 0) => {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(ease * target));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, delay);
    return () => clearTimeout(t);
  }, [target, duration, delay]);
  return val;
};

// ─── useCountdown ─────────────────────────────────────────────────────────────
const useCountdown = (targetMs) => {
  const [diff, setDiff] = useState(() => Math.max(0, targetMs - Date.now()));
  useEffect(() => {
    setDiff(Math.max(0, targetMs - Date.now()));
    const id = setInterval(() => setDiff(Math.max(0, targetMs - Date.now())), 1000);
    return () => clearInterval(id);
  }, [targetMs]);
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1_000);
  const pad = (n) => String(n).padStart(2, "0");
  return { h, m, s, pad, done: diff === 0 };
};

const fmtDay = (isoDate) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// ─── SessionPieChart ──────────────────────────────────────────────────────────
// Completed sessions by type (AI / GD / Professional / Stranger) as a pie.
// Every category is always listed in the legend — a type with no completed
// sessions shows 0 rather than disappearing.
const SessionPieChart = ({ counts }) => {
  const slices = [
    { label: "AI interviews", value: counts?.ai || 0, color: "var(--color-brand-lime)", ink: "#0a0a0a" },
    { label: "Group discussions", value: counts?.gd || 0, color: "#b8a3ff", ink: "#0a0a0a" },
    { label: "Professional", value: counts?.professional || 0, color: "#178a5a", ink: "#ffffff" },
    { label: "Stranger", value: counts?.stranger || 0, color: "#ffb59a", ink: "#0a0a0a" },
  ];
  const total = slices.reduce((s, x) => s + x.value, 0);
  const size = 200, cx = size / 2, cy = size / 2, r = size / 2 - 4;

  let angle = -Math.PI / 2;
  const drawn = slices.filter((s) => s.value > 0).map((s) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const [x1, y1] = [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    const [x2, y2] = [cx + r * Math.cos(angle + sweep), cy + r * Math.sin(angle + sweep)];
    const mid = angle + sweep / 2;
    const seg = {
      ...s,
      pct: Math.round((s.value / total) * 100),
      d: `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`,
      lx: cx + r * 0.62 * Math.cos(mid),
      ly: cy + r * 0.62 * Math.sin(mid),
    };
    angle += sweep;
    return seg;
  });

  return (
    <div className="flex flex-wrap items-center justify-center gap-6 lg:gap-10">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        {total === 0 ? (
          <circle cx={cx} cy={cy} r={r} fill="var(--color-bg-tinted)" stroke="var(--color-line)">
            <title>No completed sessions yet</title>
          </circle>
        ) : drawn.length === 1 ? (
          // A 360° arc collapses to nothing in SVG — a full circle needs its own shape.
          <circle cx={cx} cy={cy} r={r} fill={drawn[0].color}>
            <title>{`${drawn[0].label} · ${drawn[0].value} (100%)`}</title>
          </circle>
        ) : (
          drawn.map((s) => (
            <path key={s.label} d={s.d} fill={s.color} stroke="var(--color-bg-elevated)" strokeWidth="2">
              <title>{`${s.label} · ${s.value} (${s.pct}%)`}</title>
            </path>
          ))
        )}
        {drawn.map((s) => s.pct >= 8 && (
          <text key={`${s.label}-pct`} x={s.lx} y={s.ly} textAnchor="middle" dominantBaseline="central"
            fontSize="13" fontWeight="600" fill={s.ink} style={{ pointerEvents: "none" }}>
            {s.pct}%
          </text>
        ))}
      </svg>
      <div className="flex min-w-[190px] flex-1 flex-col gap-2.5">
        {slices.map((s) => (
          <div key={s.label} className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
            <span className="flex-1 text-[13px] text-ink-2">{s.label}</span>
            <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">{s.value}</span>
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2.5 border-t border-line pt-2.5">
          <span className="h-2.5 w-2.5 shrink-0" />
          <span className="flex-1 text-[13px] font-medium text-ink">Total completed</span>
          <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">{total}</span>
        </div>
      </div>
    </div>
  );
};

// ─── ContributionCalendar ─────────────────────────────────────────────────────
// LeetCode-style contribution grid: the past 12 months, one block per calendar
// month with the month label underneath. Inside a block each column is a week
// (Sun at the top). Cells are shaded by how many XP-earning actions happened
// that day. Built only from real activity days returned by the backend; days
// without activity stay empty. Grouped by UTC day to match the streak logic
// server-side.
const ContributionCalendar = ({ activity }) => {
  const byDate = useMemo(() => {
    const m = new Map();
    for (const a of activity || []) m.set(a.date, a);
    return m;
  }, [activity]);

  const months = useMemo(() => {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const blocks = [];
    for (let i = 11; i >= 0; i--) {
      const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
      const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      const weeks = [];
      let col = new Array(first.getUTCDay()).fill(null); // pad to the weekday of the 1st
      for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), d));
        if (date.getTime() > today.getTime()) break;
        col.push(date);
        if (col.length === 7) { weeks.push(col); col = []; }
      }
      if (col.length > 0) { while (col.length < 7) col.push(null); weeks.push(col); }
      blocks.push({
        key: `${first.getUTCFullYear()}-${first.getUTCMonth()}`,
        label: first.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
        weeks,
      });
    }
    return blocks;
  }, []);

  const iso = (d) => d.toISOString().slice(0, 10);
  const shade = (n) => (n >= 4 ? 1 : n === 3 ? 0.78 : n === 2 ? 0.58 : 0.38);

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div className="flex w-max gap-2.5">
          {months.map((m) => (
            <div key={m.key} className="flex flex-col items-center gap-1.5">
              <div className="flex gap-[3px]">
                {m.weeks.map((week, wi) => (
                  <div key={wi} className="flex flex-col gap-[3px]">
                    {week.map((d, ri) => {
                      if (d == null) return <div key={ri} className="h-[10px] w-[10px]" />;
                      const a = byDate.get(iso(d));
                      const n = a?.count || 0;
                      return (
                        <div
                          key={ri}
                          className="h-[10px] w-[10px] rounded-[3px] transition-transform duration-150 hover:scale-125"
                          style={{ background: n ? `rgba(214,243,61,${shade(n)})` : "var(--color-bg-tinted)" }}
                          title={`${fmtDay(iso(d))} · ${n ? `${n} ${n === 1 ? "session" : "sessions"} · +${a.xp} XP` : "No activity"}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <span className="eyebrow text-[9px] text-ink-4">{m.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="eyebrow text-ink-4">Past 12 months</span>
        <div className="flex items-center gap-1.5">
          <span className="eyebrow text-ink-4">Less</span>
          {[0, 0.38, 0.58, 0.78, 1].map((o, i) => (
            <span key={i} className="h-2.5 w-2.5 rounded-[3px]"
              style={{ background: o ? `rgba(214,243,61,${o})` : "var(--color-bg-tinted)" }} />
          ))}
          <span className="eyebrow text-ink-4">More</span>
        </div>
      </div>
    </div>
  );
};

// ─── ScoreRing ────────────────────────────────────────────────────────────────
const ScoreRing = ({ score, size = 80, strokeW = 7, color = "var(--color-brand-emerald)", label }) => {
  const [animated, setAnimated] = useState(false);
  useEffect(() => { const t = setTimeout(() => setAnimated(true), 400); return () => clearTimeout(t); }, []);
  const r = (size - strokeW) / 2;
  const circ = 2 * Math.PI * r;
  const offset = animated ? circ - (score / 100) * circ : circ;
  return (
    <div className="flex flex-col items-center gap-1.5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={strokeW} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={strokeW}
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.22, 1, 0.36, 1) 0.4s" }}
        />
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize="16" fontWeight="600"
          fill="var(--ink)" fontFamily="var(--font-display)" style={{ transform: "rotate(90deg)", transformOrigin: "center" }}>
          {score}
        </text>
      </svg>
      {label && <span className="eyebrow text-ink-3">{label}</span>}
    </div>
  );
};

// ─── SkillBar ─────────────────────────────────────────────────────────────────
const SkillBar = ({ label, value, color, delay = 0 }) => {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(value * 100), delay + 200); return () => clearTimeout(t); }, [value, delay]);
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[13px] text-ink-2">{label}</span>
        <span className="eyebrow text-ink-3 tabular-nums">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-bg-tinted overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${w}%`, backgroundColor: color, transition: `width 0.9s cubic-bezier(0.22, 1, 0.36, 1)` }} />
      </div>
    </div>
  );
};

// ─── StatCard ─────────────────────────────────────────────────────────────────
const StatCard = ({ label, value, sub, color = "var(--color-ink)", ring, delay = 0, accent }) => (
  <div className="dash-card rounded-2xl border border-line bg-bg-elevated p-5 flex flex-col gap-2 hover:border-line-strong transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.12)]"
    style={{ animationDelay: `${delay}ms` }}>
    <div className="flex items-start justify-between gap-2">
      <span className="eyebrow text-ink-3">{label}</span>
      {ring !== undefined && (
        <svg width="28" height="28" viewBox="0 0 28 28">
          <circle cx="14" cy="14" r="11" fill="none" stroke="var(--color-line)" strokeWidth="3" />
          <circle cx="14" cy="14" r="11" fill="none" stroke={color} strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 11}
            strokeDashoffset={2 * Math.PI * 11 * (1 - ring / 100)}
            transform="rotate(-90 14 14)"
            style={{ transition: "stroke-dashoffset 1.2s ease 0.6s" }}
          />
        </svg>
      )}
    </div>
    <p className="display text-[28px] leading-none tabular-nums" style={{ color: accent ? color : "var(--ink)" }}>{value}</p>
    {sub && <p className="eyebrow text-ink-4">{sub}</p>}
  </div>
);

// ─── NextSession ──────────────────────────────────────────────────────────────
// Counts down to the session's real scheduled time. Only rendered when a genuine
// upcoming (scheduled/live) session exists.
const NextSession = ({ session }) => {
  const target = session.scheduledAt ? new Date(session.scheduledAt).getTime() : 0;
  const { h, m, s, pad, done } = useCountdown(target);
  return (
    <div className="flex flex-col h-full justify-between">
      <div className="flex items-center gap-3">
        <Avatar initials={session.initials} color={session.color} size="lg" />
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">{session.with}</p>
          <p className="text-[12.5px] text-ink-3">{session.domain} · {session.duration} min</p>
        </div>
      </div>
      <div className="my-4">
        <p className="eyebrow text-ink-3 mb-2">{done ? "Scheduled" : "Session starts in"}</p>
        {done ? (
          <p className="text-brand-emerald font-mono text-[22px] font-semibold">Starting now</p>
        ) : (
          <div className="flex items-end gap-2">
            {h > 0 && (
              <div className="flex flex-col items-center">
                <span className="font-mono text-[32px] font-semibold leading-none tabular-nums text-ink">{pad(h)}</span>
                <span className="eyebrow text-ink-4">hrs</span>
              </div>
            )}
            <div className="flex flex-col items-center">
              <span className="font-mono text-[32px] font-semibold leading-none tabular-nums text-ink">{pad(m)}</span>
              <span className="eyebrow text-ink-4">min</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="font-mono text-[32px] font-semibold leading-none tabular-nums text-ink">{pad(s)}</span>
              <span className="eyebrow text-ink-4">sec</span>
            </div>
          </div>
        )}
        {session.date && <p className="eyebrow text-ink-4 mt-2">{session.date}</p>}
      </div>
      <Link to="/sessions">
        <Button size="md" className="w-full">{done ? "Join session →" : "View all sessions →"}</Button>
      </Link>
    </div>
  );
};

// ─── LeaderboardSnippet ───────────────────────────────────────────────────────
// Top 5 real entries. If the viewer isn't in the top 5 their real row is appended
// using their actual leaderboard rank — never a guessed position.
const LeaderboardSnippet = ({ entries, meRank, meXp, meName }) => {
  const shown = entries.slice(0, 5);
  const selfInTop = shown.some((e) => e.self);
  return (
    <div className="flex flex-col">
      {shown.map((e) => (
        <div key={e.userId ?? e.rank} className={`flex items-center gap-3 py-2.5 px-1 rounded-xl transition-colors ${e.self ? "bg-brand-lime/10" : "hover:bg-bg-tinted/40"}`}>
          <span className={`w-6 text-center eyebrow text-[11px] ${e.rank <= 3 ? "text-warning font-bold" : "text-ink-4"}`}>
            {e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : e.rank === 3 ? "🥉" : `#${e.rank}`}
          </span>
          <Avatar initials={e.initials} color={e.color} size="sm" />
          <div className="flex-1 min-w-0">
            <p className={`truncate text-[13px] ${e.self ? "font-semibold text-ink" : "text-ink-2"}`}>{e.name}</p>
            <p className="eyebrow text-ink-4">{e.xp.toLocaleString()} XP</p>
          </div>
        </div>
      ))}
      {!selfInTop && meRank != null && (
        <>
          <div className="py-1 text-center eyebrow text-ink-4">· · ·</div>
          <div className="flex items-center gap-3 py-2.5 px-1 rounded-xl bg-brand-lime/10">
            <span className="w-6 text-center eyebrow text-[11px] text-ink-3">#{meRank}</span>
            <div className="flex-1 min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{meName} (you)</p>
              <p className="eyebrow text-ink-4">{(meXp || 0).toLocaleString()} XP</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

// ─── BadgeGrid ────────────────────────────────────────────────────────────────
const BadgeGrid = ({ badges }) => (
  <div className="grid grid-cols-3 gap-2">
    {badges.map((b) => (
      <div
        key={b.name}
        title={b.description}
        className={`group flex flex-col items-center gap-2 rounded-xl border p-3 transition-all duration-200 ${b.earned ? "hover:scale-105" : "border-transparent opacity-40 grayscale"}`}
        style={{
          background: b.earned ? `${b.color}2e` : "var(--color-bg-tinted)",
          borderColor: b.earned ? `${b.color}55` : "transparent",
        }}
      >
        <div
          className="flex h-10 w-10 items-center justify-center rounded-full text-[18px] transition-transform duration-200 group-hover:scale-110"
          style={{ background: b.earned ? b.color : "var(--color-line)", color: "#0a0a0a" }}
        >
          {BADGE_ICONS[b.icon] || "🏅"}
        </div>
        <p className="text-[10.5px] text-center leading-tight text-ink-2">{b.name}</p>
      </div>
    ))}
  </div>
);

// Badge icons are stored server-side as identifiers ("rocket") — map to glyphs.
const BADGE_ICONS = { rocket: "🚀", check: "✅", star: "⭐", target: "🎯", infinity: "♾️", diamond: "💎" };

// ─── XPBar ────────────────────────────────────────────────────────────────────
const XPBar = ({ current, max }) => {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setW(max > 0 ? Math.min(100, (current / max) * 100) : 0), 600);
    return () => clearTimeout(t);
  }, [current, max]);
  return (
    <div className="mt-1">
      <div className="h-1.5 w-full rounded-full bg-bg-tinted overflow-hidden">
        <div className="h-full rounded-full bg-brand-violet"
          style={{ width: `${w}%`, transition: "width 1.2s cubic-bezier(0.22, 1, 0.36, 1)" }} />
      </div>
      <div className="flex justify-between mt-1">
        <span className="eyebrow text-ink-4">{current.toLocaleString()} XP</span>
        <span className="eyebrow text-ink-4">{max.toLocaleString()} XP</span>
      </div>
    </div>
  );
};

// ─── DeveloperDashboard ───────────────────────────────────────────────────────
export const DeveloperDashboard = () => {
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const live = useDashboardData();
  const { user: authUser } = useAuth();

  const effectiveUser = live.user || authUser;
  const devProfile = effectiveUser?.developer || authUser?.developer || {};

  // ── Backend-authoritative metrics (/api/me/dashboard) ──────────────────────
  // rank/avgAiScore are null when the user has no rank / no completed AI
  // interviews — the UI shows an empty state rather than inventing a number.
  const D = live.dashboard;
  const rank = D?.rank ?? null;
  const avgAiScore = D?.avgAiScore ?? null;
  const completedInterviews = D?.completedInterviews ?? 0;
  const xp = D?.xp ?? 0;
  const level = D?.level ?? 1;
  const xpInLevel = D?.xpInLevel ?? 0;
  const xpForLevel = D?.xpForLevel ?? 0;
  const xpToNext = D?.xpToNext ?? 0;
  const streak = D?.streakDays ?? 0;
  const longestStreak = D?.longestStreak ?? 0;
  const activity = D?.activity ?? [];

  const name = effectiveUser?.name || "Developer";
  const userInitials = (effectiveUser?.name || "??").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  const RECENT_REPORTS = live.reports;
  const LEADERBOARD = live.leaderboard;
  const BADGES = live.badges || [];
  const nextSession = live.upcoming[0] || null;

  const countInterviews = useCountUp(completedInterviews, 1200, 200);
  const countScore = useCountUp(avgAiScore ?? 0, 1000, 350);
  const countStreak = useCountUp(streak, 800, 500);
  const countXP = useCountUp(xp, 1400, 650);

  const levelPct = xpForLevel > 0 ? Math.round((xpInLevel / xpForLevel) * 100) : 0;

  // LeetCode-style summary for the practice calendar — all from real activity.
  const yearSessions = activity.reduce((s, a) => s + (a.count || 0), 0);
  const activeDays = activity.length;

  return (
    <AppShell role="developer" title="Dashboard" subtitle="Your prep at a glance">
      <DashboardMarquee role="developer" />
      <div className="flex flex-col gap-5 pb-8">

        {/* ── HERO BANNER ───────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl bg-brand-lime p-6 lg:p-8" style={{ minHeight: 180 }}>
          <div className="absolute inset-0 bg-grid opacity-20" />
          <div className="absolute -top-16 -right-16 h-52 w-52 rounded-full opacity-30" style={{ background: "radial-gradient(circle, #0a0a0a 0%, transparent 70%)" }} />
          <div className="absolute bottom-0 left-1/3 h-40 w-40 rounded-full opacity-10" style={{ background: "radial-gradient(circle, #0a0a0a 0%, transparent 70%)" }} />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <MetaTag className="!text-black/60">
                  {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                </MetaTag>
                <span className="pill bg-black/10 px-2.5 py-1 text-[11px] font-mono text-black/70">
                  🔥 {streak}-day streak
                </span>
                <span className="pill bg-black/10 px-2.5 py-1 text-[11px] font-mono text-black/70">
                  ⚡ Level {level}
                </span>
              </div>
              <h2 className="display-xl text-[38px] leading-[1] lg:text-[52px] text-[#0a0a0a]">
                {greet}, {name.split(" ")[0]}.
              </h2>
              <p className="mt-2 text-[15px] leading-[1.5] text-black/65 max-w-[480px]">
                {rank != null
                  ? <>You&rsquo;re ranked <strong className="text-black/90">#{rank} globally</strong></>
                  : <strong className="text-black/90">Not ranked yet</strong>}
                {" · "}
                {avgAiScore != null
                  ? <>avg score <strong className="text-black/90">{avgAiScore}/100</strong></>
                  : <strong className="text-black/90">No interviews yet</strong>}
                {" · "}
                {completedInterviews} {completedInterviews === 1 ? "interview" : "interviews"} done
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/interview/ai">
                <Button size="md" className="!bg-black !text-[#d6f33d] hover:!opacity-80 font-medium">
                  ⚡ Start AI interview
                </Button>
              </Link>
              <Link to="/interview/stranger">
                <Button variant="outline" size="md" className="!border-black/30 !text-black hover:!bg-black/8">
                  Find a stranger
                </Button>
              </Link>
              <Link to="/professionals">
                <Button variant="outline" size="md" className="!border-black/30 !text-black hover:!bg-black/8">
                  Browse pros
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* ── PROFILE CARD (real data from onboarding) ────────────────────── */}
        <section className="dash-card rounded-3xl border border-line bg-bg-elevated p-5 lg:p-6"
          style={{ animationDelay: "20ms" }}>
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div className="flex items-center gap-4">
              <Avatar initials={userInitials} color="#d6f33d" size="lg" src={effectiveUser?.avatarUrl} />
              <div>
                <p className="display text-[20px] leading-tight text-ink">{name}</p>
                <p className="text-[13px] text-ink-3 mt-0.5">
                  {devProfile.headline || "Add a headline in settings →"}
                </p>
              </div>
            </div>
            <Link to="/settings">
              <Button size="sm" variant="outline">Edit profile</Button>
            </Link>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            {devProfile.targetRole && (
              <span className="pill bg-brand-lime/15 px-3 py-1 eyebrow text-[10px]" style={{ color: "#5a7a00" }}>
                🎯 Target: {devProfile.targetRole}
              </span>
            )}
            {devProfile.domain && (
              <span className="pill bg-brand-violet/15 px-3 py-1 eyebrow text-[10px] text-brand-violet">
                Domain · {devProfile.domain}
              </span>
            )}
            {devProfile.currentLevel && (
              <span className="pill bg-bg-tinted px-3 py-1 eyebrow text-[10px] text-ink-2">
                Experience · {devProfile.currentLevel}
              </span>
            )}
            {effectiveUser?.email && (
              <span className="pill bg-bg-tinted px-3 py-1 eyebrow text-[10px] text-ink-3">
                ✉ {effectiveUser.email}
              </span>
            )}
          </div>

          {devProfile.bio && (
            <div className="rounded-2xl border border-line bg-bg-tinted/40 p-4 mb-4">
              <p className="eyebrow text-ink-3 mb-2">About</p>
              <p className="text-[13.5px] text-ink-2 leading-[1.6]">{devProfile.bio}</p>
            </div>
          )}

          {Array.from(devProfile.skills || []).length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="eyebrow text-ink-3">Your skills</p>
                <span className="eyebrow text-ink-4 text-[10px]">{Array.from(devProfile.skills || []).length} total</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(devProfile.skills || []).map((s) => (
                  <span key={s} className="pill bg-bg-tinted border border-line px-2.5 py-1 text-[11.5px] text-ink-2">{s}</span>
                ))}
              </div>
            </div>
          )}

          {Array.from(devProfile.languages || []).length > 0 && (
            <div className="mt-4 pt-4 border-t border-line flex items-center gap-3">
              <span className="eyebrow text-ink-3">Languages</span>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(devProfile.languages || []).map((l) => (
                  <span key={l} className="text-[11.5px] text-ink-2">{l}</span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ── STAT CARDS ────────────────────────────────────────────────────── */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Total interviews"
            value={countInterviews}
            sub={completedInterviews === 0 ? "No interviews yet" : "Completed AI interviews"}
            color="var(--color-brand-lime)"
            delay={0}
          />
          <StatCard
            label="Avg AI score"
            value={avgAiScore != null ? `${countScore}/100` : "—"}
            sub={avgAiScore != null ? "Across completed AI interviews" : "No interviews yet"}
            ring={avgAiScore ?? undefined}
            color="var(--color-brand-emerald)"
            accent
            delay={80}
          />
          <StatCard
            label="Current streak"
            value={`${countStreak} ${streak === 1 ? "day" : "days"}`}
            sub={longestStreak > 0 ? `Best: ${longestStreak} ${longestStreak === 1 ? "day" : "days"}` : "Practice to start a streak"}
            color="var(--color-warning)"
            accent
            delay={160}
          />
          <div className="dash-card rounded-2xl border border-line bg-bg-elevated p-5 hover:border-line-strong transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.12)]"
            style={{ animationDelay: "240ms" }}>
            <div className="flex items-start justify-between mb-2">
              <span className="eyebrow text-ink-3">Level {level}</span>
              <span className="pill bg-brand-violet/15 px-2 py-0.5 eyebrow text-brand-violet">{countXP.toLocaleString()} XP</span>
            </div>
            <p className="display text-[28px] leading-none text-brand-violet">{levelPct}%</p>
            <p className="eyebrow text-ink-4 mt-1">{xpToNext.toLocaleString()} XP to Level {level + 1}</p>
            <XPBar current={xpInLevel} max={xpForLevel} />
          </div>
        </section>

        {/* ── SESSION BREAKDOWN + NEXT SESSION ─────────────────────────────── */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="dash-card lg:col-span-8 rounded-2xl border border-line bg-bg-elevated p-5 hover:border-line-strong transition-colors"
            style={{ animationDelay: "100ms" }}>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
              <div>
                <p className="text-[15px] font-medium text-ink">Session breakdown</p>
                <p className="eyebrow text-ink-3 mt-0.5">Completed sessions by type</p>
              </div>
            </div>
            <div className="mt-4">
              <SessionPieChart counts={live.sessionCounts} />
            </div>
          </div>

          {/* Next session — real booked session only */}
          <div className="dash-card lg:col-span-4 rounded-2xl border border-brand-lime/40 bg-bg-elevated p-5"
            style={{ animationDelay: "180ms" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[15px] font-medium text-ink">Next session</p>
            </div>
            {nextSession ? (
              <NextSession session={nextSession} />
            ) : (
              <div className="flex flex-col gap-3 py-6 text-center">
                <p className="text-[13.5px] text-ink-3">No upcoming sessions.</p>
                <Link to="/professionals">
                  <Button size="md" className="w-full">Book a professional →</Button>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* ── SKILLS + LEADERBOARD ─────────────────────────────────────────── */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Skill breakdown — averaged from real AI report scores per domain */}
          <div className="dash-card lg:col-span-4 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "80ms" }}>
            <div className="flex items-center justify-between mb-5">
              <p className="text-[15px] font-medium text-ink">Skill breakdown</p>
              <MetaTag>From your AI reports</MetaTag>
            </div>
            {(() => {
              const byDomain = {};
              for (const r of live.reports) {
                if (!r.domain) continue;
                if (!byDomain[r.domain]) byDomain[r.domain] = { sum: 0, n: 0 };
                byDomain[r.domain].sum += r.overall || 0;
                byDomain[r.domain].n += 1;
              }
              const domains = Object.entries(byDomain).map(([axis, v], i) => ({
                axis, value: (v.sum / v.n) / 100,
                color: ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676"][i % 6],
              }));
              if (domains.length === 0) {
                return (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <p className="text-[13.5px] text-ink-3">No interviews yet.</p>
                    <p className="eyebrow text-ink-4">Complete your first AI Interview to see analytics.</p>
                    <Link to="/interview/ai"><Button size="sm">Start AI interview →</Button></Link>
                  </div>
                );
              }
              return (
                <div className="flex flex-col gap-4">
                  {domains.map((d, i) => (
                    <SkillBar key={d.axis} label={d.axis} value={d.value} color={d.color} delay={i * 80} />
                  ))}
                </div>
              );
            })()}

            {live.reports.length > 0 && (() => {
              // Averages across the user's real AI reports (0 stays 0 — never
              // substituted with another score).
              const avg = (key) => Math.round(live.reports.reduce((s, r) => s + (r[key] ?? 0), 0) / live.reports.length);
              return (
                <div className="mt-5 pt-5 border-t border-line grid grid-cols-3 gap-2">
                  <ScoreRing score={avg("tech")} size={64} strokeW={6} color="var(--color-brand-lime)" label="Tech" />
                  <ScoreRing score={avg("comm")} size={64} strokeW={6} color="var(--color-brand-violet)" label="Comm" />
                  <ScoreRing score={avg("overall")} size={64} strokeW={6} color="var(--color-warning)" label="Overall" />
                </div>
              );
            })()}
          </div>

          {/* Leaderboard snippet */}
          <div className="dash-card lg:col-span-8 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "200ms" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[15px] font-medium text-ink">Leaderboard</p>
              <Link to="/leaderboard" className="eyebrow text-ink-3 hover:text-ink transition-colors">All →</Link>
            </div>
            {LEADERBOARD.length > 0 ? (
              <LeaderboardSnippet entries={LEADERBOARD} meRank={rank} meXp={xp} meName={name} />
            ) : (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <p className="text-[13px] text-ink-3">Nobody is ranked yet.</p>
                <p className="eyebrow text-ink-4">Earn XP from a session to claim a spot.</p>
              </div>
            )}
          </div>
        </section>

        {/* ── RECENT REPORTS ────────────────────────────────────────────────── */}
        <div className="dash-card rounded-2xl border border-line bg-bg-elevated overflow-hidden"
          style={{ animationDelay: "100ms" }}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-line">
            <p className="text-[15px] font-medium text-ink">Recent AI reports</p>
            <Link to="/sessions" className="eyebrow text-ink-3 hover:text-ink transition-colors">View all →</Link>
          </div>
          {RECENT_REPORTS.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <p className="text-[13.5px] text-ink-3">No interviews yet.</p>
              <p className="eyebrow text-ink-4">Complete your first AI Interview to see analytics.</p>
              <Link to="/interview/ai"><Button size="sm">Start AI interview →</Button></Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line text-left bg-bg-tinted/30">
                    <th className="px-5 py-3 eyebrow text-ink-3">Domain</th>
                    <th className="px-5 py-3 eyebrow text-ink-3 hidden md:table-cell">Role</th>
                    <th className="px-5 py-3 eyebrow text-ink-3 hidden md:table-cell">Date</th>
                    <th className="px-5 py-3 eyebrow text-ink-3 text-center">Overall</th>
                    <th className="px-5 py-3 eyebrow text-ink-3 text-center hidden lg:table-cell">Tech</th>
                    <th className="px-5 py-3 eyebrow text-ink-3 text-center hidden lg:table-cell">Comm</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {RECENT_REPORTS.slice(0, 10).map((r) => {
                    const scoreColor = r.overall >= 85 ? "var(--color-brand-emerald)" : r.overall >= 75 ? "var(--color-warning)" : "var(--color-danger)";
                    return (
                      <tr key={r.id} className="border-b border-line last:border-b-0 transition-colors hover:bg-bg-tinted/40 group">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-1.5 rounded-full" style={{ background: scoreColor }} />
                            <span className="text-[13.5px] font-medium text-ink">{r.domain}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-[13px] text-ink-3 hidden md:table-cell">{r.role}</td>
                        <td className="px-5 py-4 text-[13px] text-ink-3 hidden md:table-cell">{r.date}</td>
                        <td className="px-5 py-4 text-center">
                          <span className="inline-flex items-center justify-center h-7 w-12 rounded-full text-[12px] font-semibold tabular-nums text-white"
                            style={{ background: scoreColor, opacity: 0.9 }}>
                            {r.overall}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-center text-[13px] tabular-nums text-ink-2 hidden lg:table-cell">{r.tech}</td>
                        <td className="px-5 py-4 text-center text-[13px] tabular-nums text-ink-2 hidden lg:table-cell">{r.comm}</td>
                        <td className="px-5 py-4 text-right">
                          <Link to={`/interview/ai/report/${r.rawId}`} className="eyebrow text-ink-3 hover:text-ink opacity-0 group-hover:opacity-100 transition-opacity">View →</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── PRACTICE STREAK + BADGES ─────────────────────────────────────── */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Contribution calendar — real daily activity history */}
          <div className="dash-card lg:col-span-8 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "60ms" }}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <p className="text-[15px] font-medium text-ink">Practice streak</p>
              <span className="pill bg-brand-lime/15 px-2.5 py-1 eyebrow text-[#5a7a00]">🔥 {streak} {streak === 1 ? "day" : "days"}</span>
            </div>
            {activity.length > 0 ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="eyebrow text-ink-4">
                  {yearSessions} {yearSessions === 1 ? "session" : "sessions"} in the past one year
                </p>
                <p className="eyebrow text-ink-4">
                  Total active days: {activeDays} · Max streak: {longestStreak}
                </p>
              </div>
            ) : (
              <p className="eyebrow text-ink-4 mb-4">Complete a session to start your history</p>
            )}
            {activity.length > 0 ? (
              <ContributionCalendar activity={activity} />
            ) : (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <p className="text-[13px] text-ink-3">No activity yet.</p>
                <p className="eyebrow text-ink-4">Your practice history appears here after your first session.</p>
                <Link to="/interview/ai" className="mt-2"><Button size="sm">Start AI interview →</Button></Link>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
              <div className="text-center">
                <p className="display text-[24px] leading-none text-brand-lime">{streak}</p>
                <p className="eyebrow text-ink-4">current</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div className="text-center">
                <p className="display text-[24px] leading-none">{longestStreak}</p>
                <p className="eyebrow text-ink-4">best</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div className="text-center">
                <p className="display text-[24px] leading-none">{completedInterviews}</p>
                <p className="eyebrow text-ink-4">interviews</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div className="text-center">
                <p className="display text-[24px] leading-none">{xp.toLocaleString()}</p>
                <p className="eyebrow text-ink-4">XP</p>
              </div>
            </div>
          </div>

          {/* Badges */}
          <div className="dash-card lg:col-span-4 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "120ms" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[15px] font-medium text-ink">Badges</p>
              <Link to="/leaderboard" className="eyebrow text-ink-3 hover:text-ink transition-colors">All →</Link>
            </div>
            {BADGES.length > 0 ? (
              <>
                <BadgeGrid badges={BADGES} />
                <div className="mt-4 pt-4 border-t border-line">
                  <span className="eyebrow text-ink-3">{BADGES.filter((b) => b.earned).length} / {BADGES.length} earned</span>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <p className="text-[13px] text-ink-3">No badges yet.</p>
                <p className="eyebrow text-ink-4">Complete activities to earn badges.</p>
              </div>
            )}
          </div>
        </section>

      </div>
    </AppShell>
  );
};
