import { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { subscribe } from "@/lib/stomp";

const PERIODS = [
  { label: "This week", value: "week" },
  { label: "This month", value: "month" },
  { label: "All time", value: "all" },
];

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676", "#15163b"];
const colorFor = (id) => COLORS[(Number(id) || 0) % COLORS.length];
const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

const mapEntry = (e) => ({
  rank: e.rank,
  userId: e.userId,
  name: e.name,
  avatarUrl: e.avatarUrl,
  initials: initialsOf(e.name),
  level: e.level || 1,
  xp: e.xp || 0,
  interviews: e.totalSessions || 0,
  streak: e.streakDays || 0,
  domain: e.domain || "—",
  color: colorFor(e.userId),
  self: e.self,
});

// Badge icons are stored server-side as identifiers ("rocket") — map them to
// glyphs; rendering the raw identifier looked like placeholder text.
const BADGE_ICONS = { rocket: "🚀", fire: "🔥", gem: "💎", mic: "🎤", star: "⭐", trophy: "🏆", crown: "👑", medal: "🥇" };

export const Leaderboard = () => {
  const [period, setPeriod] = useState("all");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [BADGES, setBadgesState] = useState([]);
  const [badgeReloadKey, setBadgeReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const params = new URLSearchParams({ limit: "100" });
        if (period !== "all") params.set("period", period);
        const res = await api.get(`/api/leaderboard?${params}`);
        if (cancelled) return;
        const top = (res.top || []).map(mapEntry);
        setRows(top);
        // The viewer's row: from the ranked list itself, or (all-time only)
        // the separately-returned entry. res.me carries the LIFETIME rank, so
        // showing it in week/month view would be false data for that window.
        setMe(top.find((r) => r.self) || (period === "all" && res.me ? mapEntry(res.me) : null));
        setError(null);
      } catch (e) {
        if (!cancelled) { setRows([]); setMe(null); setError(e.message || "Couldn't load the leaderboard."); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [period, reloadKey]);

  // Real-time: XP awards (interview/GD completed) and badge unlocks broadcast
  // to /topic/leaderboard (see XpService/BadgeService). A short debounce
  // coalesces bursts — e.g. one award that also unlocks a badge — into a
  // single refresh instead of two back-to-back refetches.
  useEffect(() => {
    let unsub;
    let debounceTimer;
    (async () => {
      unsub = await subscribe("/topic/leaderboard", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          setReloadKey((k) => k + 1);
          setBadgeReloadKey((k) => k + 1);
        }, 300);
      });
    })();
    return () => { clearTimeout(debounceTimer); unsub?.(); };
  }, []);

  // Name search filters the loaded rows client-side (the API already returns
  // the full ranked window). While searching we hide the podium and show every
  // match — with its real rank — in a single flat list.
  const q = search.trim().toLowerCase();
  const searching = q.length > 0;
  const matches = searching ? rows.filter((r) => (r.name || "").toLowerCase().includes(q)) : rows;

  // Show the podium as a highlight once there are at least 2 ranked users. With
  // exactly 2 the third spot renders as an "open" placeholder so the layout
  // still reads as a podium. Hidden while searching so the filter drives the view.
  const hasPodium = !searching && rows.length >= 2;
  const top3 = hasPodium ? rows.slice(0, 3) : [];
  // The table always lists EVERY ranked user from rank 1 — the podium above is
  // just a visual highlight, so the list is never empty while users are ranked.
  const rest = matches;

  // Real badges from /api/me/badges
  useEffect(() => {
    let cancelled = false;
    api.get("/api/me/badges")
      .then((b) => { if (!cancelled) setBadgesState(b || []); })
      .catch(() => { if (!cancelled) setBadgesState([]); });
    return () => { cancelled = true; };
  }, [badgeReloadKey]);

  return (
    <AppShell title="Leaderboard" subtitle="Honest rankings. No pay-to-rank.">
      {/* Period filter */}
      <div className="mb-6 flex flex-wrap items-center justify-end gap-4">
        <div className="flex items-center gap-1">
          {PERIODS.map((p) => (
            <button key={p.value} onClick={() => setPeriod(p.value)} className={cn("eyebrow rounded-full px-3 py-1.5 transition-colors", period === p.value ? "bg-bg-tinted text-ink" : "text-ink-3 hover:text-ink")}>{p.label}</button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="mb-8">
        <div className="flex h-10 items-center gap-2.5 rounded-xl border border-line bg-bg-elevated px-3.5 focus-within:border-line-strong transition-colors">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className="text-ink-4 shrink-0"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leaderboard by name…"
            className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink-4 focus:outline-none"
            aria-label="Search leaderboard"
          />
          {search && (
            <button onClick={() => setSearch("")} className="text-ink-4 hover:text-ink transition-colors shrink-0" aria-label="Clear search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
            </button>
          )}
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <ul className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex animate-pulse items-center gap-4 rounded-2xl border border-line bg-bg-elevated p-5">
              <div className="h-8 w-8 rounded-full bg-bg-tinted" />
              <div className="h-4 w-1/3 rounded bg-bg-tinted" />
              <div className="ml-auto h-4 w-16 rounded bg-bg-tinted" />
            </li>
          ))}
        </ul>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center">
          <p className="text-[15px] font-medium text-ink">Couldn&rsquo;t load the leaderboard</p>
          <p className="mt-1 text-[13px] text-ink-3">{error}</p>
          <Button size="sm" className="mt-5" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line p-12 text-center">
          <p className="text-[15px] font-medium text-ink">No ranked users yet.</p>
          <p className="mt-1 text-[13px] text-ink-3">
            {period === "all"
              ? "Only users who have earned XP from real sessions are ranked."
              : `No XP has been earned ${period === "week" ? "this week" : "this month"} yet — complete a session to claim the top spot.`}
          </p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          {/* Podium */}
          {top3.length >= 2 && (
            <section className="relative mb-10 overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-bg-tinted/50 to-bg-elevated px-3 pt-8 pb-0 sm:px-6 lg:px-10">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-emerald/40 to-transparent" />
              <div className="grid grid-cols-3 items-end gap-2 sm:gap-4 lg:gap-6">
                <PodiumCard rank={2} row={top3[1]} height={132} />
                <PodiumCard rank={1} row={top3[0]} height={184} featured />
                <PodiumCard rank={3} row={top3[2]} height={104} />
              </div>
            </section>
          )}

          {/* My standing — hidden while searching so the filter visibly drives the view */}
          {me && !searching && (
            <div className="mb-6 rounded-2xl border border-ink/20 bg-ink/[0.03] p-5">
              <div className="flex items-center gap-5">
                <div className="display text-[32px] tabular-nums text-ink w-14">#{me.rank}</div>
                <Avatar initials={me.initials} src={me.avatarUrl} color={me.color} size="md" />
                <div className="flex-1">
                  <p className="text-[14px] font-medium text-ink">{me.name} <span className="eyebrow text-success ml-1">YOU</span></p>
                  <p className="eyebrow text-ink-3">Lv {me.level} · {me.xp.toLocaleString()} XP · {me.interviews} sessions</p>
                </div>
                <div className="hidden lg:block text-right">
                  <p className="display text-[24px] text-ink tabular-nums">{me.streak}</p>
                  <p className="eyebrow text-ink-3">day streak</p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
            {/* Table */}
            <section>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg-elevated">
                <li className="grid grid-cols-[40px_1fr_60px_60px] items-center gap-4 px-5 py-3 lg:grid-cols-[40px_1fr_80px_80px_80px]">
                  <span className="eyebrow text-ink-3">#</span>
                  <span className="eyebrow text-ink-3">User</span>
                  <span className="eyebrow text-ink-3 hidden lg:block">Sessions</span>
                  <span className="eyebrow text-ink-3">XP</span>
                  <span className="eyebrow text-ink-3">Streak</span>
                </li>
                {rest.length === 0 && searching && (
                  <li className="px-5 py-10 text-center text-[13px] text-ink-3">
                    No ranked users match “{search}”.
                  </li>
                )}
                {rest.map((r) => (
                  <li key={r.userId} className={cn(
                    "group grid grid-cols-[40px_1fr_60px_60px] items-center gap-4 px-5 py-4 transition-all duration-220 hover:bg-bg-tinted/40 lg:grid-cols-[40px_1fr_80px_80px_80px] relative",
                    r.self && "bg-brand-emerald/[0.05]"
                  )}>
                    <span className={cn("absolute left-0 top-1/2 -translate-y-1/2 h-6 w-0.5 rounded-r transition-all duration-220", r.self ? "bg-brand-emerald" : "bg-transparent group-hover:bg-ink/40")} />
                    <span className="display text-[18px] text-ink-3 tabular-nums">{r.rank}</span>
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar initials={r.initials} src={r.avatarUrl} color={r.color} size="sm" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-[13.5px] text-ink">
                          {r.name}
                          {r.self && <span className="eyebrow text-success ml-1">YOU</span>}
                        </p>
                        <p className="truncate eyebrow text-ink-4">Lv {r.level} · {r.domain}</p>
                      </div>
                    </div>
                    <span className="hidden lg:block text-[13px] text-ink-2 tabular-nums">{r.interviews}</span>
                    <span className="font-mono text-[12px] text-ink-2 tabular-nums">{r.xp.toLocaleString()}</span>
                    <span className="display text-[16px] text-ink tabular-nums">{r.streak}<span className="eyebrow text-ink-4 ml-1">d</span></span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Badges */}
            <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
              <div className="rounded-2xl border border-line bg-bg-elevated p-5">
                <div className="flex items-center justify-between">
                  <p className="eyebrow text-ink-3">Your badges</p>
                  <span className="eyebrow text-ink-3">{BADGES.filter((b) => b.earned).length}/{BADGES.length}</span>
                </div>
                {BADGES.length === 0 ? (
                  <p className="mt-4 text-[12.5px] text-ink-3">Badges unlock automatically as you practice.</p>
                ) : (
                  <ul className="mt-5 grid grid-cols-3 gap-3">
                    {BADGES.map((b, i) => (
                      <li
                        key={b.slug || b.name}
                        className={cn(
                          "badge-pop group flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all duration-300 hover:-translate-y-0.5",
                          b.earned ? "border-line-strong hover:border-ink/30" : "border-line border-dashed bg-bg-tinted opacity-50"
                        )}
                        style={{ animationDelay: `${i * 60}ms`, ...(b.earned ? { background: (b.color || "#d6f33d") + "14" } : {}) }}
                        title={b.timesEarned > 1 ? `${b.description} — earned ×${b.timesEarned}` : b.description}
                      >
                        <span className="relative flex h-10 w-10 items-center justify-center rounded-full text-[20px] transition-transform duration-300 group-hover:scale-110" style={{ background: b.earned ? (b.color || "#d6f33d") + "4d" : "var(--bg-tinted)" }}>
                          {BADGE_ICONS[b.icon] || "🏅"}
                          {b.timesEarned > 1 && (
                            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ink px-1 font-mono text-[9px] font-semibold leading-none text-bg">×{b.timesEarned}</span>
                          )}
                        </span>
                        <span className="eyebrow text-ink leading-tight text-center">{b.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-line bg-bg-tinted p-5">
                <p className="eyebrow text-ink-3">How ranking works</p>
                <ul className="mt-3 space-y-2 text-[12.5px] leading-[1.55] text-ink-2">
                  <li>· XP is earned from completed AI interviews, peer mocks and GD rooms.</li>
                  <li>· All-time ranks use your lifetime XP; week/month ranks count only XP earned in that window.</li>
                  <li>· XP is awarded server-side only — it can&rsquo;t be edited from the client.</li>
                </ul>
              </div>
            </aside>
          </div>
        </>
      )}
    </AppShell>
  );
};

const PodiumCard = ({ rank, row, height, featured }) => {
  // Empty slot (e.g. only 2 ranked users yet) — keep the podium shape intact.
  if (!row) {
    return (
      <div className="flex flex-col items-center opacity-60">
        <div className="flex flex-col items-center">
          <span className="mb-1.5 text-[20px] sm:text-[24px]">🏅</span>
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-line text-ink-4">?</div>
          <p className="mt-3.5 text-center text-[12.5px] font-medium text-ink-3">Open spot</p>
          <p className="eyebrow text-ink-4 text-center">Be the next to rank</p>
        </div>
        <div
          className="mt-3.5 w-full rounded-t-2xl border-x border-t border-dashed border-line bg-bg-tinted/30"
          style={{ height: `clamp(${Math.round(height * 0.62)}px, ${height / 4}vw, ${height}px)` }}
        />
      </div>
    );
  }
  const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉";
  const delay = rank === 1 ? 240 : rank === 2 ? 80 : 380;
  const ringColor = rank === 1 ? "#d6f33d" : rank === 2 ? "#b8a3ff" : "#ffb59a";
  return (
    <div className="group flex flex-col items-center" style={{ animation: `podiumRise 760ms cubic-bezier(0.25,1,0.5,1) ${delay}ms both` }}>
      <div className="flex flex-col items-center transition-transform duration-300 group-hover:-translate-y-1">
        {/* Crown for #1, medal otherwise */}
        <span
          className={cn("mb-1.5", featured ? "text-[26px] sm:text-[30px]" : "text-[20px] sm:text-[24px]")}
          style={{ animation: `medalSpin 900ms cubic-bezier(0.25,1,0.5,1) ${delay + 200}ms both` }}
        >
          {featured ? "👑" : medal}
        </span>
        {/* Avatar with a rank-tinted ring */}
        <div
          className="relative rounded-full p-[2.5px] transition-shadow duration-300"
          style={{ background: ringColor, boxShadow: featured ? `0 0 0 4px ${ringColor}22` : "none" }}
        >
          <div className="rounded-full bg-bg p-[2px]">
            <Avatar initials={row.initials} src={row.avatarUrl} color={row.color} size={featured ? "xl" : "lg"} />
          </div>
          <span className={cn(
            "absolute -bottom-1 left-1/2 -translate-x-1/2 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-bg shadow",
            featured ? "h-7 w-7 text-[12px]" : ""
          )} style={{ background: ringColor }}>{rank}</span>
        </div>
        <p className={cn("mt-3.5 max-w-[110px] truncate text-center font-medium text-ink", featured ? "text-[14px] sm:text-[15px]" : "text-[12.5px] sm:text-[13px]")}>{row.name}</p>
        <p className="eyebrow text-ink-3 text-center">Lv {row.level} · {row.interviews} sessions</p>
      </div>
      {/* Pedestal */}
      <div className={cn(
        "mt-3.5 w-full rounded-t-2xl border-x border-t flex flex-col items-center justify-center text-center overflow-hidden relative transition-all duration-300",
        featured
          ? "border-brand-emerald/40 bg-gradient-to-b from-brand-emerald/15 to-brand-emerald/[0.03] group-hover:shadow-[0_20px_45px_-25px_var(--color-brand-emerald)]"
          : "border-line bg-gradient-to-b from-bg-tinted/60 to-bg-elevated group-hover:shadow-[0_18px_40px_-28px_rgba(0,0,0,0.4)]"
      )} style={{ height: `clamp(${Math.round(height * 0.62)}px, ${height / 4}vw, ${height}px)` }}>
        {featured && <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-emerald to-transparent" />}
        <span className={cn("display tabular-nums leading-none", featured ? "text-[40px] sm:text-[58px] text-ink" : "text-[30px] sm:text-[42px] text-ink-3")}>{rank}</span>
        <span className={cn(
          "mt-2 rounded-full px-2.5 py-0.5 font-mono tabular-nums",
          featured ? "bg-brand-emerald/20 text-[12px] text-ink" : "bg-bg-tinted text-[10.5px] text-ink-2"
        )}>{row.xp.toLocaleString()} XP</span>
      </div>
    </div>
  );
};
