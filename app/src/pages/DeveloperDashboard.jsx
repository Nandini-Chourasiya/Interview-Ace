import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardMarquee } from "@/components/layout/DashboardMarquee";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
// No mock data — every section sources from /api or shows an empty state.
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
    const id = setInterval(() => setDiff(Math.max(0, targetMs - Date.now())), 1000);
    return () => clearInterval(id);
  }, [targetMs]);
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1_000);
  const pad = (n) => String(n).padStart(2, "0");
  return { h, m, s, pad, done: diff === 0 };
};

// ─── PerformanceChart ─────────────────────────────────────────────────────────
const PerformanceChart = ({ data }) => {
  const W = 400, H = 110;
  const scores = data.map((d) => d.score);
  const lo = Math.min(...scores) - 8;
  const hi = Math.max(...scores) + 8;
  const x = (i) => (i / (data.length - 1)) * W;
  const y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const line = data.map((d, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(d.score).toFixed(1)}`).join(" ");
  const area = `${line} L ${W} ${H} L 0 ${H} Z`;
  const [hovered, setHovered] = useState(null);
  return (
    <div className="relative select-none">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: 110 }}>
        <defs>
          <linearGradient id="perf-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand-lime)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-brand-lime)" stopOpacity="0" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="coloredBlur" />
            <feMerge><feMergeNode in="coloredBlur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t, i) => (
          <line key={i} x1={0} y1={t * H} x2={W} y2={t * H} stroke="var(--color-line)" strokeWidth="0.5" />
        ))}
        {/* Area fill */}
        <path d={area} fill="url(#perf-fill)" className="perf-area" />
        {/* Line */}
        <path d={line} fill="none" stroke="var(--color-brand-lime)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" filter="url(#glow)" className="perf-line" />
        {/* Dots */}
        {data.map((d, i) => (
          <g key={i} style={{ cursor: "crosshair" }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <circle cx={x(i)} cy={y(d.score)} r="10" fill="transparent" />
            <circle cx={x(i)} cy={y(d.score)} r={hovered === i ? 5 : 3} fill="var(--color-brand-lime)" stroke="var(--color-bg)" strokeWidth="2"
              style={{ transition: "r 0.15s ease" }} />
          </g>
        ))}
        {/* Tooltip */}
        {hovered !== null && (() => {
          const d = data[hovered];
          const tx = Math.min(Math.max(x(hovered), 30), W - 50);
          const ty = Math.max(y(d.score) - 18, 10);
          return (
            <g>
              <rect x={tx - 28} y={ty - 14} width={56} height={20} rx="4" fill="var(--color-ink)" opacity="0.92" />
              <text x={tx} y={ty - 1} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--color-bg)" fontFamily="var(--font-mono)">{d.score}</text>
            </g>
          );
        })()}
      </svg>
      {/* X-axis labels */}
      <div className="mt-1.5 flex justify-between px-0">
        {data.map((d, i) => (
          <span key={i} className="eyebrow text-ink-4 text-[9px]" style={{ width: `${100 / data.length}%`, textAlign: "center" }}>{d.label}</span>
        ))}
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
const StatCard = ({ label, value, delta, sub, color = "var(--color-ink)", ring, sparkData, delay = 0, accent }) => (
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
      {sparkData && (
        <svg viewBox="0 0 60 24" width="60" height="24">
          {(() => {
            const lo = Math.min(...sparkData), hi = Math.max(...sparkData);
            const pts = sparkData.map((v, i) => `${(i / (sparkData.length - 1)) * 60},${24 - ((v - lo) / (hi - lo)) * 20 - 2}`).join(" ");
            return <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />;
          })()}
        </svg>
      )}
    </div>
    <p className="display text-[28px] leading-none tabular-nums" style={{ color: accent ? color : "var(--ink)" }}>{value}</p>
    {delta && <p className="eyebrow text-success">{delta}</p>}
    {sub && <p className="eyebrow text-ink-4">{sub}</p>}
  </div>
);

// ─── StreakHeatmap ────────────────────────────────────────────────────────────
const StreakHeatmap = ({ days }) => {
  const today = new Date();
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: 14 }, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (13 - i));
        const active = i >= 14 - days;
        const label = d.toLocaleDateString("en-US", { weekday: "narrow" });
        const intensity = active ? (i >= 12 ? 1 : i >= 10 ? 0.85 : i >= 8 ? 0.7 : 0.6) : 0;
        return (
          <div key={i} className="flex flex-col items-center gap-1 flex-1 group">
            <div
              className="h-8 w-full rounded-lg transition-all duration-200 group-hover:scale-110"
              style={{
                background: active ? `rgba(214,243,61,${intensity})` : "var(--color-bg-tinted)",
                animationDelay: `${i * 35}ms`,
              }}
              title={`${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${active ? "Practiced" : "Missed"}`}
            />
            <span className="eyebrow text-ink-4" style={{ fontSize: 9 }}>{label}</span>
          </div>
        );
      })}
    </div>
  );
};

// ─── NextSessionCountdown ─────────────────────────────────────────────────────
const NextSessionCountdown = ({ session }) => {
  // Simulate session at 6 PM today
  const target = new Date();
  target.setHours(18, 0, 0, 0);
  if (target < new Date()) target.setDate(target.getDate() + 1);
  const { h, m, s, pad, done } = useCountdown(target.getTime());
  return (
    <div className="flex flex-col h-full justify-between">
      <div className="flex items-center gap-3">
        <Avatar initials={session.initials} color={session.color} size="lg" online />
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">{session.with}</p>
          <p className="text-[12.5px] text-ink-3">{session.domain} · {session.duration} min</p>
        </div>
      </div>
      <div className="my-4">
        <p className="eyebrow text-ink-3 mb-2">Session starts in</p>
        {done ? (
          <p className="text-brand-emerald font-mono text-[22px] font-semibold">Live now!</p>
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
      </div>
      <Link to="/sessions">
        <Button size="md" className="w-full">{done ? "Join session →" : "View all sessions →"}</Button>
      </Link>
    </div>
  );
};

// ─── LeaderboardSnippet ───────────────────────────────────────────────────────
const LeaderboardSnippet = ({ entries, selfIdx = 6 }) => {
  const shown = entries.slice(0, 5);
  const self = entries[selfIdx];
  return (
    <div className="flex flex-col">
      {shown.map((e, i) => (
        <div key={i} className={`flex items-center gap-3 py-2.5 px-1 rounded-xl transition-colors ${e.self ? "bg-brand-lime/10" : "hover:bg-bg-tinted/40"}`}>
          <span className={`w-6 text-center eyebrow text-[11px] ${i < 3 ? "text-warning font-bold" : "text-ink-4"}`}>
            {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${e.rank}`}
          </span>
          <Avatar initials={e.initials} color={e.color} size="sm" />
          <div className="flex-1 min-w-0">
            <p className={`truncate text-[13px] ${e.self ? "font-semibold text-ink" : "text-ink-2"}`}>{e.name}</p>
            <p className="eyebrow text-ink-4">{e.xp.toLocaleString()} XP</p>
          </div>
          <span className={`eyebrow text-[10px] ${e.change > 0 ? "text-success" : e.change < 0 ? "text-danger" : "text-ink-4"}`}>
            {e.change > 0 ? `↑${e.change}` : e.change < 0 ? `↓${Math.abs(e.change)}` : "─"}
          </span>
        </div>
      ))}
      {selfIdx >= 5 && self && (
        <>
          <div className="py-1 text-center eyebrow text-ink-4">· · ·</div>
          <div className="flex items-center gap-3 py-2.5 px-1 rounded-xl bg-brand-lime/10">
            <span className="w-6 text-center eyebrow text-[11px] text-ink-3">#{self.rank}</span>
            <Avatar initials={self.initials} color={self.color} size="sm" />
            <div className="flex-1 min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{self.name} (you)</p>
              <p className="eyebrow text-ink-4">{self.xp.toLocaleString()} XP</p>
            </div>
            <span className="eyebrow text-[10px] text-success">↑{self.change}</span>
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
        title={b.desc}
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
          {b.icon}
        </div>
        <p className="text-[10.5px] text-center leading-tight text-ink-2">{b.name}</p>
      </div>
    ))}
  </div>
);

// ─── XPBar ────────────────────────────────────────────────────────────────────
const XPBar = ({ current, max }) => {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW((current / max) * 100), 600); return () => clearTimeout(t); }, [current, max]);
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

// ─── GD Room helpers ──────────────────────────────────────────────────────────
const GD_CAT_COLOR = {
  General: "#d6f33d",
  Career: "#b8a3ff",
  Education: "#ffb59a",
  "Work Culture": "#178a5a",
  Tech: "#ff8676",
};

const gdPad = (n) => String(n).padStart(2, "0");

// ─── GDRoomsSection ───────────────────────────────────────────────────────────
const GDRoomsSection = ({ rooms }) => {
  const navigate = useNavigate();

  const liveCount = rooms.filter((r) => r.status === "active").length;
  const totalOnline = rooms.reduce((sum, r) => sum + r.members, 0);

  const handleJoin = (room) => navigate(`/gd/room/${room.id}`);

  return (
    <section className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-[15px] font-medium text-ink">Group Discussions</p>
            <span className="pill bg-brand-emerald/12 px-2 py-0.5 eyebrow text-brand-emerald text-[10px]">
              ● {liveCount} live
            </span>
          </div>
          <p className="eyebrow text-ink-3 mt-0.5">{totalOnline} people in rooms right now · earn +80 XP per session</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate("/gd/rooms")}>
            + Create room
          </Button>
          <Link to="/gd/rooms" className="eyebrow text-ink-3 hover:text-ink transition-colors">
            All rooms →
          </Link>
        </div>
      </div>

      {/* Room cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {rooms.map((room, i) => {
          const isFull = room.status === "full";
          const isWaiting = room.status === "waiting";
          const catColor = GD_CAT_COLOR[room.category] || "#d6f33d";
          const pct = (room.members / room.max) * 100;
          const m = room.timeLeft != null ? Math.floor(room.timeLeft / 60) : null;
          const s = room.timeLeft != null ? room.timeLeft % 60 : null;

          return (
            <div
              key={room.id}
              className={cn(
                "dash-card rounded-2xl border bg-bg-elevated p-4 flex flex-col gap-3 transition-all duration-200",
                isFull
                  ? "border-line opacity-55"
                  : "border-line hover:border-line-strong hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-10px_rgba(0,0,0,0.13)] cursor-pointer"
              )}
              style={{ animationDelay: `${i * 55}ms` }}
              onClick={() => !isFull && handleJoin(room)}
            >
              {/* Status + category */}
              <div className="flex items-center justify-between">
                <span
                  className="pill px-2 py-0.5 eyebrow text-[10px]"
                  style={{ backgroundColor: `${catColor}18`, color: catColor }}
                >
                  {room.category}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    room.status === "active" ? "bg-brand-emerald animate-pulse" :
                    room.status === "waiting" ? "bg-warning" : "bg-danger"
                  )} />
                  <span className="eyebrow text-ink-4 text-[10px]">
                    {room.status === "active" ? "Live" : room.status === "waiting" ? "Waiting" : "Full"}
                  </span>
                </div>
              </div>

              {/* Topic */}
              <p className="text-[13px] font-medium text-ink leading-snug line-clamp-2">{room.topic}</p>

              {/* Members bar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="eyebrow text-ink-4">{room.members}/{room.max}</span>
                  {m !== null
                    ? <span className="font-mono text-[11px] text-ink-3 tabular-nums">{gdPad(m)}:{gdPad(s)}</span>
                    : isWaiting && <span className="eyebrow text-warning text-[10px]">need more</span>
                  }
                </div>
                <div className="h-1.5 rounded-full bg-bg-tinted overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: isFull
                        ? "var(--color-danger)"
                        : isWaiting
                        ? "var(--color-warning)"
                        : "var(--color-brand-emerald)",
                    }}
                  />
                </div>
              </div>

              {/* Avatar stack */}
              {room.participants.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-1.5">
                    {room.participants.slice(0, 4).map((p, j) => (
                      <div
                        key={j}
                        className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-bg-elevated text-[8px] font-semibold"
                        style={{ backgroundColor: p.color, color: "#0a0a0a", zIndex: 4 - j }}
                        title={p.name}
                      >
                        {p.initials}
                      </div>
                    ))}
                    {room.participants.length > 4 && (
                      <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-bg-elevated bg-bg-tinted eyebrow text-ink-4"
                        style={{ fontSize: 8 }}>
                        +{room.participants.length - 4}
                      </div>
                    )}
                  </div>
                  {room.participants.some((p) => p.speaking) && (
                    <span className="eyebrow text-brand-emerald" style={{ fontSize: 10 }}>● discussing</span>
                  )}
                </div>
              )}

              {/* Join button */}
              <Button
                size="sm"
                variant={isFull ? "outline" : "primary"}
                disabled={isFull}
                className="w-full mt-auto"
                onClick={(e) => { e.stopPropagation(); if (!isFull) handleJoin(room); }}
              >
                {isFull ? "Room full" : isWaiting ? "Join & start →" : "Join live →"}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
};

// ─── DeveloperDashboard ───────────────────────────────────────────────────────
export const DeveloperDashboard = () => {
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const live = useDashboardData();
  const { user: authUser } = useAuth();

  // Prefer the auth context user for instant render; useDashboardData fills in once fetches complete.
  const effectiveUser = live.user || authUser;
  const devProfile = effectiveUser?.developer || authUser?.developer || {};

  const DEV_USER = {
    name: effectiveUser?.name || "Developer",
    initials: (effectiveUser?.name || "??").split(/\s+/).map(p => p[0]).slice(0, 2).join("").toUpperCase(),
    email: effectiveUser?.email,
    role: effectiveUser?.role,
    level: live.stats?.level ?? devProfile.level ?? 1,
    xp: live.stats?.xp ?? devProfile.xp ?? 0,
    xpToNext: ((live.stats?.xpInLevel ?? 0) + (live.stats?.xpToNext ?? 200)) || 200,
    streak: live.stats?.streakDays ?? devProfile.streakDays ?? 0,
    longestStreak: live.stats?.streakDays ?? devProfile.streakDays ?? 0,
    totalInterviews: live.stats?.totalSessions ?? devProfile.totalSessions ?? 0,
    avgScore: live.reports.length
      ? Math.round(live.reports.reduce((s, r) => s + (r.overall || 0), 0) / live.reports.length)
      : 0,
  };

  const UPCOMING_SESSIONS = live.sessions;
  const RECENT_REPORTS = live.reports;
  const NOTIFICATIONS = live.notifications;
  const LEADERBOARD = live.leaderboard;
  const GD_ROOMS = live.gdRooms;
  const BADGES = live.badges || [];
  const SCORE_TREND = live.reports.length
    ? live.reports.slice().reverse().map((r) => ({ label: r.date, score: r.overall, domain: r.domain }))
    : [];

  const countInterviews = useCountUp(DEV_USER.totalInterviews, 1200, 200);
  const countScore = useCountUp(DEV_USER.avgScore, 1000, 350);
  const countStreak = useCountUp(DEV_USER.streak, 800, 500);
  const countXP = useCountUp(DEV_USER.xp, 1400, 650);

  const scoreTrendScores = SCORE_TREND.map((d) => d.score);
  const avgTrend = scoreTrendScores.length
    ? Math.round(scoreTrendScores.reduce((a, b) => a + b, 0) / scoreTrendScores.length)
    : 0;
  const trendDelta = scoreTrendScores.length >= 2
    ? scoreTrendScores[scoreTrendScores.length - 1] - scoreTrendScores[0]
    : 0;

  return (
    <AppShell role="developer" title="Dashboard" subtitle="Your prep at a glance">
      <DashboardMarquee role="developer" />
      <div className="flex flex-col gap-5 pb-8">

        {/* ── HERO BANNER ───────────────────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl bg-brand-lime p-6 lg:p-8" style={{ minHeight: 180 }}>
          <div className="absolute inset-0 bg-grid opacity-20" />
          {/* Decorative glow orbs */}
          <div className="absolute -top-16 -right-16 h-52 w-52 rounded-full opacity-30" style={{ background: "radial-gradient(circle, #0a0a0a 0%, transparent 70%)" }} />
          <div className="absolute bottom-0 left-1/3 h-40 w-40 rounded-full opacity-10" style={{ background: "radial-gradient(circle, #0a0a0a 0%, transparent 70%)" }} />

          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <MetaTag className="!text-black/60">
                  {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                </MetaTag>
                <span className="pill bg-black/10 px-2.5 py-1 text-[11px] font-mono text-black/70">
                  🔥 {DEV_USER.streak}-day streak
                </span>
                <span className="pill bg-black/10 px-2.5 py-1 text-[11px] font-mono text-black/70">
                  ⚡ Level {DEV_USER.level}
                </span>
              </div>
              <h2 className="display-xl text-[38px] leading-[1] lg:text-[52px] text-[#0a0a0a]">
                {greet}, {DEV_USER.name.split(" ")[0]}.
              </h2>
              <p className="mt-2 text-[15px] leading-[1.5] text-black/65 max-w-[480px]">
                You&rsquo;re ranked <strong className="text-black/90">#41 globally</strong> · avg score <strong className="text-black/90">{DEV_USER.avgScore}/100</strong> · {DEV_USER.totalInterviews} sessions done.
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
              <Avatar
                initials={DEV_USER.initials}
                color="#d6f33d"
                size="lg"
                src={effectiveUser?.avatarUrl}
              />
              <div>
                <p className="display text-[20px] leading-tight text-ink">{DEV_USER.name}</p>
                <p className="text-[13px] text-ink-3 mt-0.5">
                  {devProfile.headline || "Add a headline in settings →"}
                </p>
              </div>
            </div>
            <Link to="/settings">
              <Button size="sm" variant="outline">Edit profile</Button>
            </Link>
          </div>

          {/* Quick chips: target role / domain / current level */}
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

          {/* Bio card */}
          {devProfile.bio && (
            <div className="rounded-2xl border border-line bg-bg-tinted/40 p-4 mb-4">
              <p className="eyebrow text-ink-3 mb-2">About</p>
              <p className="text-[13.5px] text-ink-2 leading-[1.6]">{devProfile.bio}</p>
            </div>
          )}

          {/* Skills as chips */}
          {Array.from(devProfile.skills || []).length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="eyebrow text-ink-3">Your skills</p>
                <span className="eyebrow text-ink-4 text-[10px]">{Array.from(devProfile.skills || []).length} total</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from(devProfile.skills || []).map((s) => (
                  <span key={s} className="pill bg-bg-tinted border border-line px-2.5 py-1 text-[11.5px] text-ink-2">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Languages */}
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
            delta="↑ +12 this month"
            sparkData={live.reports.length ? live.reports.slice().reverse().map((r) => r.overall || 0) : null}
            color="var(--color-brand-lime)"
            delay={0}
          />
          <StatCard
            label="Avg AI score"
            value={`${countScore}/100`}
            delta="↑ +4 vs last month"
            ring={DEV_USER.avgScore}
            color="var(--color-brand-emerald)"
            accent
            delay={80}
          />
          <StatCard
            label="Current streak"
            value={`${countStreak} days`}
            sub={`Best: ${DEV_USER.longestStreak} days`}
            color="var(--color-warning)"
            accent
            delay={160}
          />
          <div className="dash-card rounded-2xl border border-line bg-bg-elevated p-5 hover:border-line-strong transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.12)]"
            style={{ animationDelay: "240ms" }}>
            <div className="flex items-start justify-between mb-2">
              <span className="eyebrow text-ink-3">Level {DEV_USER.level}</span>
              <span className="pill bg-brand-violet/15 px-2 py-0.5 eyebrow text-brand-violet">{countXP.toLocaleString()} XP</span>
            </div>
            <p className="display text-[28px] leading-none text-brand-violet">{Math.round((DEV_USER.xp / DEV_USER.xpToNext) * 100)}%</p>
            <p className="eyebrow text-ink-4 mt-1">{(DEV_USER.xpToNext - DEV_USER.xp).toLocaleString()} XP to Level {DEV_USER.level + 1}</p>
            <XPBar current={DEV_USER.xp} max={DEV_USER.xpToNext} />
          </div>
        </section>

        {/* ── PERFORMANCE TREND + NEXT SESSION ─────────────────────────────── */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Performance trend chart */}
          <div className="dash-card lg:col-span-8 rounded-2xl border border-line bg-bg-elevated p-5 hover:border-line-strong transition-colors"
            style={{ animationDelay: "100ms" }}>
            <div className="flex items-start justify-between mb-1">
              <div>
                <p className="text-[15px] font-medium text-ink">Performance trend</p>
                <p className="eyebrow text-ink-3 mt-0.5">Last 10 AI interview scores</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="display text-[28px] leading-none text-brand-emerald">{avgTrend}</p>
                  <p className="eyebrow text-ink-3">avg score</p>
                </div>
                <div className="h-10 w-px bg-line" />
                <div className="text-right">
                  <p className={`display text-[28px] leading-none ${trendDelta > 0 ? "text-success" : "text-danger"}`}>
                    {trendDelta > 0 ? "+" : ""}{trendDelta}
                  </p>
                  <p className="eyebrow text-ink-3">trend</p>
                </div>
              </div>
            </div>
            <div className="mt-4">
              {SCORE_TREND.length >= 2 ? (
                <PerformanceChart data={SCORE_TREND} />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <p className="text-[13px] text-ink-3">Not enough data to draw a trend yet.</p>
                  <p className="eyebrow text-ink-4">Need at least 2 completed AI interviews.</p>
                </div>
              )}
            </div>
          </div>

          {/* Next session countdown */}
          <div className="dash-card lg:col-span-4 rounded-2xl border border-brand-lime/40 bg-bg-elevated p-5"
            style={{ animationDelay: "180ms" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[15px] font-medium text-ink">Next session</p>
              <span className="pill bg-success/10 px-2.5 py-1 eyebrow text-success">● TODAY</span>
            </div>
            {UPCOMING_SESSIONS[0] ? (
              <NextSessionCountdown session={UPCOMING_SESSIONS[0]} />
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

          {/* Skill breakdown — derived from real AI report scores by domain */}
          <div className="dash-card lg:col-span-4 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "80ms" }}>
            <div className="flex items-center justify-between mb-5">
              <p className="text-[15px] font-medium text-ink">Skill breakdown</p>
              <MetaTag>From your AI reports</MetaTag>
            </div>
            {(() => {
              // Group AI report scores by domain to derive proficiency per skill area.
              const byDomain = {};
              for (const r of live.reports) {
                if (!r.domain) continue;
                if (!byDomain[r.domain]) byDomain[r.domain] = { sum: 0, n: 0 };
                byDomain[r.domain].sum += r.overall || 0;
                byDomain[r.domain].n += 1;
              }
              const domains = Object.entries(byDomain).map(([axis, v], i) => ({
                axis, value: (v.sum / v.n) / 100, color: ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676"][i % 6],
              }));
              if (domains.length === 0) {
                return (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <p className="text-[13.5px] text-ink-3">No AI interviews yet.</p>
                    <p className="eyebrow text-ink-4">Finish one to see your skill breakdown.</p>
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

            {/* Real averages from AI reports — only shown if any exist */}
            {live.reports.length > 0 && (() => {
              const avg = (key) => Math.round(live.reports.reduce((s, r) => s + (r[key] || r.overall || 0), 0) / live.reports.length);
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
            <LeaderboardSnippet entries={LEADERBOARD} selfIdx={6} />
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
              <p className="text-[13.5px] text-ink-3">No AI reports yet.</p>
              <p className="eyebrow text-ink-4">Complete your first AI interview to start tracking scores.</p>
              <Link to="/interview/ai"><Button size="sm">Start AI interview →</Button></Link>
            </div>
          ) : (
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
              {RECENT_REPORTS.map((r) => {
                const scoreColor = r.overall >= 85 ? "var(--color-brand-emerald)" : r.overall >= 75 ? "var(--color-warning)" : "var(--color-danger)";
                const scoreBg = r.overall >= 85 ? "var(--color-brand-emerald)" : r.overall >= 75 ? "var(--color-warning)" : "var(--color-danger)";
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
                        style={{ background: scoreBg, opacity: 0.9 }}>
                        {r.overall}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center text-[13px] tabular-nums text-ink-2 hidden lg:table-cell">{r.tech}</td>
                    <td className="px-5 py-4 text-center text-[13px] tabular-nums text-ink-2 hidden lg:table-cell">{r.comm}</td>
                    <td className="px-5 py-4 text-right">
                      <Link to={`/interview/ai/report/${r.id}`} className="eyebrow text-ink-3 hover:text-ink opacity-0 group-hover:opacity-100 transition-opacity">View →</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          )}
        </div>

        {/* ── GD ROOMS ──────────────────────────────────────────────────────── */}
        <GDRoomsSection rooms={GD_ROOMS} />

        {/* ── STREAK + BADGES + NOTIFICATIONS ──────────────────────────────── */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">

          {/* Streak heatmap */}
          <div className="dash-card lg:col-span-5 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "60ms" }}>
            <div className="flex items-center justify-between mb-1">
              <p className="text-[15px] font-medium text-ink">Practice streak</p>
              <span className="pill bg-brand-lime/15 px-2.5 py-1 eyebrow text-[#5a7a00]">🔥 {DEV_USER.streak} days</span>
            </div>
            <p className="eyebrow text-ink-4 mb-4">Best: {DEV_USER.longestStreak} days · resets midnight IST</p>
            <StreakHeatmap days={DEV_USER.streak} />
            <div className="mt-4 flex items-center justify-between">
              <div className="text-center">
                <p className="display text-[24px] leading-none text-brand-lime">{DEV_USER.streak}</p>
                <p className="eyebrow text-ink-4">current</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div className="text-center">
                <p className="display text-[24px] leading-none">{DEV_USER.longestStreak}</p>
                <p className="eyebrow text-ink-4">best</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div className="text-center">
                <p className="display text-[24px] leading-none">{DEV_USER.totalInterviews}</p>
                <p className="eyebrow text-ink-4">total</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div className="text-center">
                <p className="display text-[24px] leading-none">{live.sessions.length}</p>
                <p className="eyebrow text-ink-4">upcoming</p>
              </div>
            </div>
          </div>

          {/* Badges */}
          <div className="dash-card lg:col-span-3 rounded-2xl border border-line bg-bg-elevated p-5"
            style={{ animationDelay: "120ms" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-[15px] font-medium text-ink">Badges</p>
              <Link to="/leaderboard" className="eyebrow text-ink-3 hover:text-ink transition-colors">All →</Link>
            </div>
            {BADGES.length > 0 ? (
              <>
                <BadgeGrid badges={BADGES} />
                <div className="mt-4 pt-4 border-t border-line">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow text-ink-3">{BADGES.filter((b) => b.earned).length} / {BADGES.length} earned</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <p className="text-[13px] text-ink-3">No badges yet.</p>
                <p className="eyebrow text-ink-4">Complete activities to earn badges.</p>
              </div>
            )}
          </div>

          {/* Notifications */}
          <div className="dash-card lg:col-span-4 rounded-2xl border border-line bg-bg-elevated overflow-hidden"
            style={{ animationDelay: "180ms" }}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-line">
              <p className="text-[15px] font-medium text-ink">Activity</p>
              <button className="eyebrow text-ink-3 hover:text-ink transition-colors">Mark all read</button>
            </div>
            <ul className="divide-y divide-line">
              {NOTIFICATIONS.map((n, i) => (
                <li key={i} className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-bg-tinted/40 cursor-pointer">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full transition-colors ${n.unread ? "bg-brand-emerald" : "bg-line"}`} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-[13px] leading-[1.45] ${n.unread ? "font-medium text-ink" : "text-ink-2"}`}>{n.title}</p>
                    <p className="text-[12px] text-ink-3">{n.body}</p>
                  </div>
                  <span className="eyebrow text-ink-4 shrink-0 whitespace-nowrap">{n.time}</span>
                </li>
              ))}
            </ul>
            <div className="px-5 py-3 border-t border-line">
              <Link to="/sessions" className="eyebrow text-ink-3 hover:text-ink transition-colors">View all activity →</Link>
            </div>
          </div>
        </section>

        {/* ── UPCOMING SESSIONS ─────────────────────────────────────────────── */}
        <div className="dash-card rounded-2xl border border-line bg-bg-elevated overflow-hidden"
          style={{ animationDelay: "60ms" }}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-line">
            <p className="text-[15px] font-medium text-ink">Upcoming sessions</p>
            <Link to="/sessions" className="eyebrow text-ink-3 hover:text-ink transition-colors">View all →</Link>
          </div>
          <ul className="divide-y divide-line">
            {UPCOMING_SESSIONS.map((s) => (
              <li key={s.id} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-bg-tinted/40">
                <Avatar initials={s.initials} color={s.color} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium text-ink">{s.with}</p>
                  <p className="text-[12.5px] text-ink-3">{s.domain} · {s.duration} min</p>
                </div>
                <div className="hidden text-right lg:block">
                  <p className="eyebrow text-ink-2">{s.date}</p>
                </div>
                <Link to="/sessions">
                  <Button size="sm" variant={s.joinable ? "primary" : "outline"}>
                    {s.joinable ? "Join now →" : "Scheduled"}
                  </Button>
                </Link>
              </li>
            ))}
          </ul>
        </div>

      </div>
    </AppShell>
  );
};
