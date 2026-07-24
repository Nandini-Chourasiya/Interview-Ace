import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { useConfirm } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";

// Rooms are addressed by their opaque `code` — the backend no longer exposes
// the sequential numeric id (it made every room URL enumerable).
const mapRoom = (r) => ({
  id: r.code,
  rawId: r.code,
  topic: r.topic,
  category: r.category,
  members: r.members,
  max: r.maxMembers,
  status: (r.status || "WAITING").toLowerCase(),
  timeLeft: r.endsAt ? Math.max(0, Math.round((new Date(r.endsAt) - Date.now()) / 1000)) : null,
  xp: r.xpReward,
  participants: [],
});

const CAT_COLOR = {
  General: "#d6f33d",
  Career: "#b8a3ff",
  Education: "#ffb59a",
  "Work Culture": "#178a5a",
  Tech: "#ff8676",
};

const pad = (n) => String(n).padStart(2, "0");

const RoomCard = ({ room, onJoin }) => {
  const isFull = room.status === "full";
  const isWaiting = room.status === "waiting";
  const catColor = CAT_COLOR[room.category] || "#d6f33d";
  const pct = (room.members / room.max) * 100;
  const m = room.timeLeft != null ? Math.floor(room.timeLeft / 60) : null;
  const s = room.timeLeft != null ? room.timeLeft % 60 : null;

  return (
    <div
      className={cn(
        "dash-card rounded-2xl border bg-bg-elevated p-5 flex flex-col gap-4 transition-all duration-200",
        isFull
          ? "border-line opacity-60"
          : "border-line hover:border-line-strong hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.14)] cursor-pointer"
      )}
      onClick={() => !isFull && onJoin(room)}
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <span
          className="pill px-2.5 py-1 eyebrow text-[10px] shrink-0"
          style={{ backgroundColor: `${catColor}18`, color: catColor }}
        >
          {room.category}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={cn(
            "h-2 w-2 rounded-full",
            room.status === "active" ? "bg-brand-emerald animate-pulse" :
            room.status === "waiting" ? "bg-warning" : "bg-danger"
          )} />
          <span className="eyebrow text-ink-4 text-[11px]">
            {room.status === "active" ? "Live now" : room.status === "waiting" ? "Waiting" : "Full"}
          </span>
        </div>
      </div>

      {/* Topic */}
      <p className="text-[15px] font-semibold text-ink leading-snug">{room.topic}</p>

      {/* Member bar */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="eyebrow text-ink-3">{room.members} / {room.max} joined</span>
          {m !== null ? (
            <span className="font-mono text-[12px] text-ink-3 tabular-nums">{pad(m)}:{pad(s)} left</span>
          ) : isWaiting ? (
            <span className="eyebrow text-warning">Need {2} more to start</span>
          ) : null}
        </div>
        <div className="h-2 rounded-full bg-bg-tinted overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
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
          <div className="flex -space-x-2">
            {room.participants.slice(0, 5).map((p, j) => (
              <div
                key={j}
                className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg-elevated text-[9px] font-semibold"
                style={{ backgroundColor: p.color, color: "#0a0a0a", zIndex: 5 - j }}
                title={p.name}
              >
                {p.initials}
              </div>
            ))}
            {room.participants.length > 5 && (
              <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg-elevated bg-bg-tinted eyebrow text-ink-3"
                style={{ fontSize: 9 }}>
                +{room.participants.length - 5}
              </div>
            )}
          </div>
          {room.participants.some((p) => p.speaking) && (
            <span className="eyebrow text-brand-emerald text-[10px]">● live discussion</span>
          )}
        </div>
      )}

      {/* XP chip */}
      <div className="flex items-center justify-between">
        <span className="pill bg-brand-lime/12 px-2.5 py-1 eyebrow text-[10px]" style={{ color: "#5a7a00" }}>
          ⚡ +{room.xp} XP
        </span>
        <Button
          size="sm"
          variant={isFull ? "outline" : "primary"}
          disabled={isFull}
          onClick={(e) => { e.stopPropagation(); if (!isFull) onJoin(room); }}
        >
          {isFull ? "Full" : isWaiting ? "Join & start →" : "Join live →"}
        </Button>
      </div>
    </div>
  );
};

const FILTERS = ["All", "General", "Career", "Education", "Work Culture", "Tech"];

export const GDRooms = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [filter, setFilter] = useState("All");
  const [showTopics, setShowTopics] = useState(false);
  const [GD_ROOMS, setGdRooms] = useState([]);
  const [GD_TOPICS, setGdTopics] = useState([]);

  const reload = async () => {
    try {
      const [rooms, topics] = await Promise.all([
        api.get("/api/gd/rooms?size=50"),
        api.get("/api/gd/topics"),
      ]);
      setGdRooms((rooms.content || []).map(mapRoom));
      setGdTopics(topics || []);
    } catch {
      setGdRooms([]); setGdTopics([]);
    }
  };

  // Initial load + poll every 4s so rooms created by other users appear live,
  // and member counts / live status stay current without a manual refresh.
  useEffect(() => {
    let cancelled = false;
    const tick = async () => { if (!cancelled) await reload(); };
    tick();
    const id = setInterval(tick, 4000);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const filtered = filter === "All"
    ? GD_ROOMS
    : GD_ROOMS.filter((r) => r.category === filter);

  const liveCount = GD_ROOMS.filter((r) => r.status === "active").length;
  const waitingCount = GD_ROOMS.filter((r) => r.status === "waiting").length;
  const totalUsers = GD_ROOMS.reduce((sum, r) => sum + r.members, 0);

  const handleJoin = (room) => navigate(`/gd/room/${room.id || room.rawId}`);

  // Create-room modal: the host writes their own topic (or leaves it blank
  // for a random one) instead of always being handed a random topic.
  const [showCreate, setShowCreate] = useState(false);
  const [newTopic, setNewTopic] = useState("");
  const [newCategory, setNewCategory] = useState("General");
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await api.post("/api/gd/rooms", {
        topic: newTopic.trim() || null,
        category: newCategory,
      });
      setShowCreate(false);
      navigate(`/gd/room/${res.code}`);
    } catch (e) {
      toast.error(e.message || "Could not create room");
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppShell role="developer" title="GD Rooms" subtitle="Live group discussions · practice your communication">
      <div className="flex flex-col gap-6 pb-8">

        {/* ── HERO ── */}
        <section className="relative overflow-hidden rounded-3xl border border-line bg-bg-elevated p-6 lg:p-8">
          <div className="absolute inset-0 opacity-5 pointer-events-none"
            style={{ background: "radial-gradient(ellipse at 80% 50%, var(--color-brand-violet) 0%, transparent 60%)" }} />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="pill bg-brand-emerald/15 px-3 py-1 eyebrow text-brand-emerald">
                  ● {liveCount} rooms live
                </span>
                <MetaTag>{totalUsers} people online</MetaTag>
              </div>
              <h2 className="display text-[28px] lg:text-[36px] leading-tight text-ink">
                Group Discussion Rooms
              </h2>
              <p className="mt-2 text-[14px] text-ink-3 max-w-[500px] leading-relaxed">
                Join a live room, share your perspective on real-world topics, and practice
                structured communication — just like real GD rounds.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="md" onClick={() => setShowCreate(true)}>
                + Create room
              </Button>
              <Button variant="outline" size="md" onClick={() => setShowTopics((v) => !v)}>
                Browse topics
              </Button>
            </div>
          </div>

          {/* Stats row */}
          <div className="relative mt-6 grid grid-cols-3 gap-4 max-w-[480px]">
            {[
              { label: "Live rooms", value: liveCount, color: "var(--color-brand-emerald)" },
              { label: "Waiting", value: waitingCount, color: "var(--color-warning)" },
              { label: "Online now", value: totalUsers, color: "var(--color-brand-lime)" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-bg-tinted/50 px-4 py-3 text-center">
                <p className="display text-[24px] leading-none" style={{ color: stat.color }}>{stat.value}</p>
                <p className="eyebrow text-ink-4 mt-1">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── TOPICS DRAWER ── */}
        {showTopics && (
          <section className="rounded-2xl border border-line bg-bg-elevated p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="text-[15px] font-medium text-ink">All Topics</p>
              <button
                onClick={() => setShowTopics(false)}
                className="eyebrow text-ink-3 hover:text-ink transition-colors"
              >
                Close ×
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(
                GD_TOPICS.reduce((acc, t) => {
                  if (!acc[t.category]) acc[t.category] = [];
                  acc[t.category].push(t);
                  return acc;
                }, {})
              ).map(([cat, topics]) => (
                <div key={cat} className="rounded-xl bg-bg-tinted/40 p-3">
                  <span
                    className="eyebrow text-[10px] mb-2 block"
                    style={{ color: CAT_COLOR[cat] || "#d6f33d" }}
                  >
                    {cat}
                  </span>
                  {topics.map((t) => (
                    <p key={t.id} className="text-[12.5px] text-ink-2 py-1 border-b border-line last:border-b-0">
                      {t.title}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── FILTER CHIPS ── */}
        <div className="flex items-center gap-2 flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "pill px-3.5 py-1.5 text-[12.5px] transition-all duration-150 border",
                filter === f
                  ? "bg-ink text-bg border-ink"
                  : "bg-bg-elevated border-line text-ink-2 hover:border-line-strong hover:text-ink"
              )}
            >
              {f}
              {f !== "All" && (
                <span className="ml-1.5 opacity-60">
                  {GD_ROOMS.filter((r) => r.category === f).length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── ROOMS GRID ── */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((room, i) => (
            <div key={room.id} style={{ animationDelay: `${i * 60}ms` }}>
              <RoomCard room={room} onJoin={handleJoin} />
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-4 py-12 text-center">
              <p className="text-[14px] text-ink-3">No rooms in this category.</p>
              <button
                onClick={handleCreate}
                className="mt-3 eyebrow text-brand-lime hover:underline"
              >
                Create the first one →
              </button>
            </div>
          )}
        </section>

        {/* ── HOW IT WORKS ── */}
        <section className="rounded-2xl border border-line bg-bg-elevated p-5">
          <p className="text-[15px] font-medium text-ink mb-4">How GD rooms work</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { step: "01", title: "Join or create a room", desc: "Pick an open room or start a new one on any topic. Up to 10 people per room." },
              { step: "02", title: "Discuss for 20 minutes", desc: "Share opinions, respond to others, and make your points clearly — like a real GD round." },
              { step: "03", title: "Earn XP", desc: "Stay to the end to earn +50 XP (+25 if you leave early). Future versions will include AI scoring on your communication." },
            ].map((item) => (
              <div key={item.step} className="flex gap-4 rounded-xl bg-bg-tinted/40 p-4">
                <span className="font-mono text-[20px] font-bold text-line shrink-0">{item.step}</span>
                <div>
                  <p className="text-[13.5px] font-medium text-ink">{item.title}</p>
                  <p className="mt-1 text-[12.5px] text-ink-3 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

      </div>

      {/* ── Create room modal ── */}
      {showCreate && (
        <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 p-4" onClick={() => !creating && setShowCreate(false)}>
          <div className="w-full max-w-[480px] rounded-3xl border border-line bg-bg-elevated p-6 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]" onClick={(e) => e.stopPropagation()}>
            <h3 className="display text-[22px] text-ink">Create a GD room</h3>
            <p className="mt-1 text-[13px] text-ink-3">Write your own topic, or leave it blank and we'll pick one for you.</p>

            <label className="eyebrow mt-5 block text-ink-3">Topic</label>
            <textarea
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder="e.g. Should startups still hire junior developers in the AI era?"
              className="mt-1.5 w-full resize-none rounded-xl border border-line bg-bg p-3 text-[14px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
            />
            <p className="mt-1 text-right text-[11px] text-ink-4">{newTopic.length}/300 · blank = random topic</p>

            <label className="eyebrow mt-3 block text-ink-3">Category</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {["General", "Career", "Education", "Work Culture", "Tech"].map((c) => (
                <button
                  key={c}
                  onClick={() => setNewCategory(c)}
                  className={cn(
                    "pill border px-3 py-1.5 text-[12.5px] transition-colors",
                    newCategory === c ? "border-ink bg-ink text-bg" : "border-line text-ink-2 hover:border-line-strong"
                  )}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => setShowCreate(false)} disabled={creating}>Cancel</Button>
              <Button size="md" onClick={handleCreate} disabled={creating}>
                {creating ? "Creating…" : "Create room"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
