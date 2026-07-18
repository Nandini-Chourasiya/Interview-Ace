import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676", "#15163b"];

const initials = (name) => {
  if (!name) return "??";
  const parts = name.trim().split(/\s+/);
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const colorFor = (id) => COLORS[(Number(id) || 0) % COLORS.length];

const fmtDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const tmr = new Date(now); tmr.setDate(now.getDate() + 1);
  const isTmr = d.toDateString() === tmr.toDateString();
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (sameDay) return `Today · ${time}`;
  if (isTmr) return `Tomorrow · ${time}`;
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " · " + time;
};

/**
 * Dashboard data. Every metric shown on the dashboard comes from the backend:
 * `dashboard` (/api/me/dashboard) is the authoritative source for rank, average
 * AI score, completed-interview count, XP/level, streak and the performance +
 * activity history. Nothing here is fabricated — empty arrays/nulls mean "no
 * data yet" and the UI renders an empty state.
 */
export function useDashboardData() {
  const [data, setData] = useState({
    user: null, stats: null, dashboard: null, sessions: [], upcoming: [],
    reports: [], leaderboard: [], badges: [],
    sessionCounts: { ai: 0, gd: 0, professional: 0, stranger: 0 },
    loading: true, error: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [me, stats, dashboard, sessions, aiHistory, leaderboard, badges, gdHistory] = await Promise.all([
          api.get("/api/me").catch(() => null),
          api.get("/api/me/stats").catch(() => null),
          api.get("/api/me/dashboard").catch(() => null),
          api.get("/api/sessions?page=0&size=100").catch(() => ({ content: [] })),
          api.get("/api/ai/sessions?page=0&size=10").catch(() => ({ content: [] })),
          api.get("/api/leaderboard?limit=10").catch(() => ({ top: [] })),
          api.get("/api/me/badges").catch(() => []),
          api.get("/api/gd/my-history").catch(() => []),
        ]);

        if (cancelled) return;

        const sessionList = (sessions.content || []).map((s) => ({
          id: `s${s.id}`,
          rawId: s.id,
          with: s.developerId === me?.id ? (s.professionalName || "Stranger") : (s.developerName || "Developer"),
          initials: initials(s.developerId === me?.id ? s.professionalName : s.developerName),
          color: colorFor(s.developerId === me?.id ? s.professionalId : s.developerId),
          domain: s.domain || "Mock",
          scheduledAt: s.scheduledAt || null,
          date: fmtDate(s.scheduledAt || s.startedAt),
          duration: s.durationMin || 45,
          status: (s.status || "SCHEDULED").toLowerCase(),
          roomCode: s.roomCode,
        }));

        // Genuinely upcoming sessions only: still scheduled (start time not yet
        // past) or already live. Cancelled/completed never appear.
        const upcoming = sessionList
          .filter((s) => ["scheduled", "in_progress"].includes(s.status))
          .filter((s) => s.status === "in_progress"
            || (s.scheduledAt && new Date(s.scheduledAt).getTime() >= Date.now() - 30 * 60 * 1000))
          .sort((a, b) => new Date(a.scheduledAt || 8.64e15) - new Date(b.scheduledAt || 8.64e15));

        const reportList = (aiHistory.content || []).map((r) => ({
          id: `rp${r.id}`,
          rawId: r.id,
          domain: r.domain,
          role: r.targetLevel || "—",
          date: r.endedAt ? new Date(r.endedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—",
          overall: r.overallScore ?? 0,
          tech: r.technicalScore ?? 0,
          comm: r.communicationScore ?? 0,
        }));

        // Completed-session counts by type for the dashboard pie chart. AI uses
        // the authoritative dashboard aggregate when available; the rest are
        // counted from real session / GD rows. A missing endpoint degrades to 0.
        const rawSessions = sessions.content || [];
        const doneOf = (type) => rawSessions.filter((s) => s.sessionType === type && s.status === "COMPLETED").length;
        const gdRows = Array.isArray(gdHistory) ? gdHistory : [];
        const sessionCounts = {
          ai: dashboard?.completedInterviews ?? doneOf("AI"),
          gd: gdRows.filter((g) => !g.stillIn).length,
          professional: doneOf("PROFESSIONAL"),
          stranger: doneOf("STRANGER"),
        };

        const lbList = leaderboard?.top || leaderboard?.entries || leaderboard?.content || [];
        const lbEntries = (Array.isArray(lbList) ? lbList : []).map((e) => ({
          rank: e.rank,
          userId: e.userId,
          name: e.name,
          initials: initials(e.name),
          level: e.level,
          xp: e.xp || 0,
          color: colorFor(e.userId),
          self: e.self,
        }));

        setData({
          user: me,
          stats,
          dashboard,
          sessions: sessionList,
          upcoming,
          reports: reportList,
          leaderboard: lbEntries,
          badges: badges || [],
          sessionCounts,
          loading: false,
          error: null,
        });
      } catch (e) {
        if (!cancelled) setData((d) => ({ ...d, loading: false, error: e.message || "Failed to load dashboard" }));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return data;
}
