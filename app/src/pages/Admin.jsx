import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { useAuth } from "@/lib/auth";

const TABS = [
  { id: "pending", label: "Pending approval" },
  { id: "approved", label: "Approved" },
  { id: "all", label: "All" },
];

const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

/**
 * Admin console — professional approval queue. Every professional starts
 * unverified: invisible to developers, unbookable, work pages locked. This is
 * where an admin flips the switch.
 */
export const Admin = () => {
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const [tab, setTab] = useState("pending");
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (status) => {
    setRows(null);
    try {
      setRows(await api.get(`/api/admin/professionals?status=${status}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load professionals.");
      setRows([]);
    }
  }, []);

  useEffect(() => { load(tab); }, [tab, load]);

  const act = async (row, action) => {
    setBusyId(row.id);
    try {
      await api.put(`/api/admin/professionals/${row.id}/${action}`);
      toast.success(action === "approve" ? `${row.name} approved — now live.` : `${row.name} taken off listings.`);
      await load(tab);
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  if (user && user.role !== "ADMIN") {
    nav("/", { replace: true });
    return null;
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="flex h-16 items-center justify-between border-b border-line px-6 lg:px-10">
        <div className="flex items-center gap-3">
          <span className="wordmark text-[18px]">INTERVIEWACE</span>
          <span className="pill border border-line px-2.5 py-1 eyebrow text-ink-3">Admin</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="eyebrow text-ink-3 hidden sm:inline">{user?.email}</span>
          <Button variant="ghost" size="sm" onClick={async () => { await logout(); nav("/login", { replace: true }); }}>Sign out</Button>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] px-5 py-10">
        <h1 className="display text-[30px]">Professional approvals</h1>
        <p className="mt-1.5 text-[13.5px] text-ink-3">
          Professionals stay invisible to developers — and can't accept requests — until approved here.
        </p>

        <div className="mt-8 flex gap-1.5">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn("pill px-4 py-1.5 text-[12.5px] transition-colors",
                tab === t.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-6">
          {rows === null && (
            <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
          )}
          {rows !== null && rows.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line p-10 text-center">
              <p className="text-[14px] text-ink-2">{tab === "pending" ? "No professionals waiting for approval." : "Nothing here yet."}</p>
            </div>
          )}
          {rows !== null && rows.length > 0 && (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.id} className="rounded-2xl border border-line bg-bg-elevated p-5">
                  <div className="flex flex-wrap items-center gap-4">
                    <Avatar initials={initialsOf(r.name)} src={r.avatarUrl} color="#d6f33d" size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-medium text-ink">{r.name}</p>
                        <span className={cn("pill px-2 py-0.5 eyebrow", r.verified ? "bg-brand-emerald/15 text-brand-emerald" : "bg-warning/15 text-warning")}>
                          {r.verified ? "Approved" : "Pending"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[13px] text-ink-3">
                        {[r.headline, r.company].filter(Boolean).join(" · ") || "Profile incomplete"}
                      </p>
                      <p className="mt-1 eyebrow text-ink-4">
                        {r.email} · {r.domain || "no domain"} · {r.experienceYears || 0} yrs
                        {r.hourlyRatePaise ? ` · ₹${Math.round(r.hourlyRatePaise / 100).toLocaleString()}/hr` : " · no rate set"}
                        {` · registered ${fmtDate(r.registeredAt)}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {r.linkedinUrl && (
                        <a href={r.linkedinUrl} target="_blank" rel="noopener noreferrer"
                          className="pill border border-line px-3 py-1.5 text-[12px] text-ink-2 hover:border-ink-3 hover:text-ink transition-colors">
                          LinkedIn ↗
                        </a>
                      )}
                      {r.verified ? (
                        <Button variant="outline" size="sm" disabled={busyId === r.id} onClick={() => act(r, "revoke")}>
                          {busyId === r.id ? "…" : "Revoke"}
                        </Button>
                      ) : (
                        <Button size="sm" disabled={busyId === r.id} onClick={() => act(r, "approve")}>
                          {busyId === r.id ? "…" : "Approve"}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
};
