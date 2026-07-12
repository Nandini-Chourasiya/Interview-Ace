import { useState, useEffect } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { fmtDateLong, fmtTime12 } from "@/lib/datetime";

const TABS = ["Incoming", "Accepted", "Declined"];

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676"];
const colorFor = (id) => COLORS[(Number(id) || 0) % COLORS.length];
const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};
const fmtRel = (iso) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${m}m ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / (24 * 60))}d ago`;
};
const validSlot = (iso) => iso && !isNaN(new Date(iso));

const mapReq = (r) => ({
  id: r.id,
  from: r.developerName,
  initials: initialsOf(r.developerName),
  avatarUrl: r.developerAvatarUrl,
  color: colorFor(r.developerId),
  domain: r.domain,
  duration: r.durationMin,
  message: r.message,
  time: fmtRel(r.createdAt),
  proposedSlots: r.proposedSlots || [],
  chosenSlot: r.chosenSlot,
  status: r.status === "PENDING" ? "incoming" : r.status === "ACCEPTED" ? "accepted" : "declined",
});

export const Requests = () => {
  const [tab, setTab] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [picked, setPicked] = useState({}); // requestId -> chosen ISO slot
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    const res = await api.get("/api/sessions/requests/incoming?size=50");
    setItems((res.content || []).map(mapReq));
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    load()
      .then(() => { if (!cancelled) setError(null); })
      .catch((e) => { if (!cancelled) setError(e.message || "Couldn't load requests."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    // Poll so newly-arrived requests appear without a refresh.
    const id = setInterval(() => { load().catch(() => {}); }, 10_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const incoming = items.filter((r) => r.status === "incoming");
  const accepted = items.filter((r) => r.status === "accepted");
  const declined = items.filter((r) => r.status === "declined");

  const accept = async (r) => {
    const slot = picked[r.id] || r.proposedSlots.find(validSlot);
    if (!slot) { toast.error("Pick a time slot to confirm."); return; }
    setBusyId(r.id);
    try {
      await api.put(`/api/sessions/requests/${r.id}/accept`, { chosenSlot: slot, mode: "VIDEO" });
      toast.success("Accepted — the developer will be asked to pay to confirm.");
      await load();
      setOpenId(null);
    } catch (e) {
      toast.error(`Couldn't accept: ${e.message || "try again"}`);
    } finally {
      setBusyId(null);
    }
  };

  const decline = async (r) => {
    setBusyId(r.id);
    try {
      await api.put(`/api/sessions/requests/${r.id}/reject`);
      toast.info("Request declined.");
      await load();
    } catch (e) {
      toast.error(`Couldn't decline: ${e.message || "try again"}`);
    } finally {
      setBusyId(null);
    }
  };

  const list = tab === 0 ? incoming : tab === 1 ? accepted : declined;

  return (
    <AppShell role="professional" title="Session requests" subtitle="Developers asking to book you. Respond within 24h to keep your response rate up.">
      <div className="mb-6 grid grid-cols-3 gap-3 lg:max-w-[480px]">
        <Stat label="Pending" value={incoming.length} accent="text-ink" />
        <Stat label="Accepted" value={accepted.length} accent="text-success" />
        <Stat label="Declined" value={declined.length} accent="text-ink-3" />
      </div>

      <nav className="mb-6 flex gap-1 border-b border-line">
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)} className={cn("eyebrow whitespace-nowrap px-4 py-3 transition-colors", tab === i ? "text-ink border-b-2 border-ink -mb-px" : "text-ink-3 hover:text-ink")}>
            {t} <span className="ml-1 text-ink-4">{i === 0 ? incoming.length : i === 1 ? accepted.length : declined.length}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <ul className="space-y-3">
          {[0, 1].map((i) => (
            <li key={i} className="h-28 animate-pulse rounded-2xl border border-line bg-bg-elevated" />
          ))}
        </ul>
      ) : error ? (
        <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center">
          <p className="text-[14.5px] font-medium text-ink">Couldn&rsquo;t load requests</p>
          <p className="mt-1 text-[13px] text-ink-3">{error}</p>
          <Button size="sm" className="mt-4" onClick={() => load().then(() => setError(null)).catch(() => {})}>Try again</Button>
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-[14px] text-ink-3">Nothing here yet.</p>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => {
            const open = openId === r.id;
            return (
              <li key={r.id} className="rounded-2xl border border-line bg-bg-elevated overflow-hidden">
                <div className="flex flex-wrap items-start gap-4 p-5">
                  <Avatar initials={r.initials} src={r.avatarUrl} color={r.color} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14.5px] font-medium text-ink">{r.from}</p>
                      <MetaTag>{r.domain}</MetaTag>
                      <MetaTag>{r.duration} min</MetaTag>
                      <span className="eyebrow text-ink-4">· {r.time}</span>
                    </div>
                    <p className={cn("mt-2 text-[13.5px] leading-[1.55] text-ink-2", !open && "line-clamp-2")}>&ldquo;{r.message}&rdquo;</p>
                    {r.status === "accepted" && r.chosenSlot && (
                      <p className="mt-2 text-[12.5px] text-success">
                        Confirmed for {fmtDateLong(r.chosenSlot)} · {fmtTime12(r.chosenSlot)} · awaiting developer payment
                      </p>
                    )}
                    {(r.message || "").length > 80 && (
                      <button onClick={() => setOpenId(open ? null : r.id)} className="mt-2 eyebrow text-ink-3 hover:text-ink">
                        {open ? "Show less" : "Show more"}
                      </button>
                    )}
                  </div>
                  {r.status === "incoming" && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={busyId === r.id} onClick={() => decline(r)}>Decline</Button>
                      <Button size="sm" disabled={busyId === r.id} onClick={() => setOpenId(open ? null : r.id)}>
                        {open ? "Close" : "Accept →"}
                      </Button>
                    </div>
                  )}
                  {r.status === "accepted" && <MetaTag className="text-success">ACCEPTED</MetaTag>}
                  {r.status === "declined" && <MetaTag className="text-ink-4">DECLINED</MetaTag>}
                </div>

                {/* Slot picker — the developer's real proposed times */}
                {open && r.status === "incoming" && (
                  <div className="border-t border-line bg-bg-tinted/40 p-5">
                    <p className="eyebrow text-ink-3">Pick a time the developer proposed</p>
                    {r.proposedSlots.length === 0 ? (
                      <p className="mt-2 text-[13px] text-ink-3">No times proposed — confirm to schedule and coordinate over chat.</p>
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {r.proposedSlots.map((s, idx) => {
                          const ok = validSlot(s);
                          const sel = ok && (picked[r.id] || r.proposedSlots.find(validSlot)) === s;
                          return (
                            <button
                              key={`${s}-${idx}`}
                              disabled={!ok}
                              onClick={() => setPicked((p) => ({ ...p, [r.id]: s }))}
                              className={cn("rounded-xl border px-4 py-3 transition-colors text-left",
                                !ok ? "border-line bg-bg-elevated opacity-50 cursor-not-allowed"
                                  : sel ? "border-ink bg-ink text-bg"
                                  : "border-line bg-bg-elevated text-ink-2 hover:border-line-strong")}
                            >
                              <span className="eyebrow block opacity-60">Option {idx + 1}</span>
                              {ok ? (
                                <>
                                  <span className="eyebrow mt-2 block opacity-60">Date</span>
                                  <span className="block text-[13px] font-medium leading-snug">{fmtDateLong(s)}</span>
                                  <span className="eyebrow mt-2 block opacity-60">Time</span>
                                  <span className="block text-[13px] font-medium">{fmtTime12(s)}</span>
                                </>
                              ) : (
                                <span className="mt-2 block text-[12.5px]">Invalid time — ask the developer to rebook</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="mt-4 flex justify-end">
                      <Button size="sm" disabled={busyId === r.id} onClick={() => accept(r)}>
                        {busyId === r.id ? "Confirming…" : "Confirm this time →"}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
};

const Stat = ({ label, value, accent }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-4">
    <p className={cn("display text-[28px] leading-none", accent)}>{value}</p>
    <p className="mt-1.5 eyebrow text-ink-3">{label}</p>
  </div>
);
