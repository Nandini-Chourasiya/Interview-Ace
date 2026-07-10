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

const fmtRelative = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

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

export function useDashboardData() {
  const [data, setData] = useState({
    user: null, stats: null, sessions: [], reports: [], notifications: [],
    leaderboard: [], gdRooms: [], badges: [], loading: true, error: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [me, stats, sessions, aiHistory, notifications, leaderboard, gdRooms, badges] = await Promise.all([
          api.get("/api/me").catch(() => null),
          api.get("/api/me/stats").catch(() => null),
          api.get("/api/sessions?page=0&size=10").catch(() => ({ content: [] })),
          api.get("/api/ai/sessions?page=0&size=10").catch(() => ({ content: [] })),
          api.get("/api/notifications?page=0&size=8").catch(() => ({ content: [] })),
          api.get("/api/leaderboard?limit=10").catch(() => ({ top: [] })),
          api.get("/api/gd/rooms?page=0&size=4").catch(() => ({ content: [] })),
          api.get("/api/me/badges").catch(() => []),
        ]);

        if (cancelled) return;

        const sessionList = (sessions.content || []).map((s) => ({
          id: `s${s.id}`,
          rawId: s.id,
          with: s.developerId === me?.id ? (s.professionalName || "Stranger") : (s.developerName || "Developer"),
          initials: initials(s.developerId === me?.id ? s.professionalName : s.developerName),
          color: colorFor(s.developerId === me?.id ? s.professionalId : s.developerId),
          domain: s.domain || "Mock",
          date: fmtDate(s.scheduledAt || s.startedAt),
          duration: s.durationMin || 45,
          status: (s.status || "SCHEDULED").toLowerCase(),
          joinable: ["IN_PROGRESS", "SCHEDULED"].includes(s.status) && s.scheduledAt && new Date(s.scheduledAt) <= new Date(Date.now() + 30 * 60 * 1000),
          roomCode: s.roomCode,
        }));

        const reportList = (aiHistory.content || []).map((r) => ({
          id: `rp${r.id}`,
          rawId: r.id,
          domain: r.domain,
          role: r.targetLevel || "—",
          date: r.endedAt ? new Date(r.endedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—",
          overall: r.overallScore ?? 0,
          tech: r.technicalScore ?? 0,
          comm: r.communicationScore ?? 0,
          level: r.targetLevel || "Mid",
        }));

        const notifList = (notifications.content || []).map((n) => ({
          id: `n${n.id}`,
          rawId: n.id,
          type: n.type ? n.type.toLowerCase() : "system",
          title: n.title,
          body: n.body,
          time: fmtRelative(n.createdAt),
          unread: n.unread,
          url: n.url,
        }));

        const gdList = (gdRooms.content || []).map((r) => ({
          // Rooms are addressed by opaque code now — numeric ids are no longer
          // exposed (they made room URLs enumerable). The code doubles as key.
          id: r.code,
          rawId: r.code,
          topic: r.topic,
          category: r.category,
          members: r.members,
          max: r.maxMembers,
          status: (r.status || "WAITING").toLowerCase(),
          timeLeft: r.endsAt ? Math.max(0, Math.round((new Date(r.endsAt) - Date.now()) / 1000)) : null,
          xp: r.xpReward,
          participants: [], // populated when joining
        }));

        // The leaderboard endpoint returns { top: [...] } — fall back to other
        // shapes but always end up with an array so .map never throws.
        const lbList = leaderboard?.top || leaderboard?.entries || leaderboard?.content || [];
        const lbEntries = (Array.isArray(lbList) ? lbList : []).map((e) => ({
          rank: e.rank,
          name: e.name,
          initials: initials(e.name),
          level: e.level,
          xp: e.xp,
          interviews: e.totalSessions || 0,
          domain: e.domain || "—",
          score: e.xp ? Math.min(99, Math.round(e.xp / 300)) : 0,
          change: 0,
          color: colorFor(e.userId),
          self: e.self,
        }));

        setData({
          user: me,
          stats,
          sessions: sessionList,
          reports: reportList,
          notifications: notifList,
          leaderboard: lbEntries,
          gdRooms: gdList,
          badges: badges || [],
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
