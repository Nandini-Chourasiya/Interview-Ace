import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api, API_URL, ensureAccessToken } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { useAuth } from "@/lib/auth";

const SECTIONS = [
  { id: "professionals", label: "Professionals" },
  { id: "settlements", label: "Settlements" },
  { id: "finance", label: "Finance" },
];

const TABS = [
  { id: "pending", label: "Pending" },
  { id: "verified", label: "Verified" },
  { id: "docs", label: "Additional docs" },
  { id: "rejected", label: "Rejected" },
  { id: "suspended", label: "Suspended" },
  { id: "expired", label: "Expired" },
  { id: "all", label: "All" },
];

const VERIF_TONE = {
  PENDING: "bg-warning/15 text-warning",
  UNDER_REVIEW: "bg-brand-violet/15 text-brand-violet",
  ADDITIONAL_DOCUMENT_REQUIRED: "bg-danger/15 text-danger",
  VERIFIED: "bg-brand-emerald/15 text-brand-emerald",
  REJECTED: "bg-danger/15 text-danger",
  SUSPENDED: "bg-danger/15 text-danger",
  EXPIRED: "bg-warning/15 text-warning",
};
// Document types that satisfy the "at least one employment proof" rule.
const EMPLOYMENT_PROOFS = new Set([
  "COMPANY_ID", "OFFER_LETTER", "EXPERIENCE_LETTER", "RELIEVING_LETTER", "SALARY_SLIP", "OFFICIAL_EMAIL",
]);

const VERIF_LABEL = {
  PENDING: "Not submitted",
  UNDER_REVIEW: "Under review",
  ADDITIONAL_DOCUMENT_REQUIRED: "Docs needed",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
  EXPIRED: "Expired",
};

const SETTLEMENT_TABS = [
  { id: "pending", label: "Pending" },
  { id: "hold", label: "On hold" },
  { id: "paid", label: "Paid" },
  { id: "rejected", label: "Rejected" },
  { id: "refund", label: "Refunds" },
  { id: "all", label: "All" },
];

const SORTS = [
  { id: "created:desc", label: "Newest first" },
  { id: "created:asc", label: "Oldest first" },
  { id: "amount:desc", label: "Amount ↓" },
  { id: "amount:asc", label: "Amount ↑" },
  { id: "paid:desc", label: "Recently paid" },
];

const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtTime = (iso) => iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—";
const rupees = (paise) => `₹${Math.round((paise || 0) / 100).toLocaleString()}`;

const STATUS_TONE = {
  PENDING_ADMIN_APPROVAL: "bg-warning/15 text-warning",
  APPROVED: "bg-brand-emerald/15 text-brand-emerald",
  ON_HOLD: "bg-danger/15 text-danger",
  PAID: "bg-brand-emerald/15 text-brand-emerald",
  NOT_ELIGIBLE: "bg-bg-tinted text-ink-3",
  FAILED: "bg-bg-tinted text-ink-3",
};
const STATUS_LABEL = {
  PENDING_ADMIN_APPROVAL: "Pending",
  APPROVED: "Approved",
  ON_HOLD: "On hold",
  PAID: "Paid",
  NOT_ELIGIBLE: "Not eligible",
  FAILED: "Rejected",
};

/**
 * Admin console — professional approval queue, the settlement payout queue
 * (review attendance → approve → transfer manually → record UTR), and finance
 * analytics. This is the only UI that ever shows a professional's payout
 * details to anyone but that professional.
 */
export const Admin = () => {
  const nav = useNavigate();
  const { user, logout } = useAuth();
  const [section, setSection] = useState("professionals");

  // ── Professionals ──────────────────────────────────────────────────────────
  const [tab, setTab] = useState("pending");
  const [pQuery, setPQuery] = useState("");
  const [pDebounced, setPDebounced] = useState("");
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [verifDetail, setVerifDetail] = useState(null); // AdminDetailDto for expanded row

  useEffect(() => {
    const t = setTimeout(() => setPDebounced(pQuery.trim()), 350);
    return () => clearTimeout(t);
  }, [pQuery]);

  const load = useCallback(async () => {
    setRows(null);
    setSelected(new Set());
    setVerifDetail(null);
    try {
      const params = new URLSearchParams({ status: tab });
      if (pDebounced) params.set("q", pDebounced);
      setRows(await api.get(`/api/admin/professionals?${params}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load professionals.");
      setRows([]);
    }
  }, [tab, pDebounced]);

  useEffect(() => { if (section === "professionals") load(); }, [load, section]);

  // Verification analytics strip (counts + average review time).
  const [vStats, setVStats] = useState(null);
  useEffect(() => {
    if (section !== "professionals") return;
    api.get("/api/admin/verification/analytics").then(setVStats).catch(() => {});
  }, [section, rows]);

  const act = async (row, action) => {
    setBusyId(row.id);
    try {
      await api.put(`/api/admin/professionals/${row.id}/${action}`);
      toast.success(action === "approve" ? `${row.name} approved — now live.` : `${row.name} suspended.`);
      await load();
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const verifyPayout = async (row, verified) => {
    setBusyId(row.id);
    try {
      await api.put(`/api/admin/professionals/${row.id}/verify-payout`, { verified });
      toast.success(verified ? "Payout details verified." : "Payout verification revoked.");
      await load();
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  // Full verification review for one professional (history, docs, timeline).
  const openVerifDetail = async (id) => {
    if (verifDetail?.professionalId === id) { setVerifDetail(null); return; }
    try {
      setVerifDetail(await api.get(`/api/admin/verification/professionals/${id}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load verification detail.");
    }
  };

  // Decision with the two-note model: reason (professional sees it) + internal.
  const decide = async (id, action) => {
    let reason, internalNote;
    if (action !== "APPROVE") {
      reason = window.prompt("Reason (VISIBLE to the professional):");
      if (reason === null) return;
      internalNote = window.prompt("Internal note (admins only, optional):") || undefined;
    }
    setBusyId(id);
    try {
      const d = await api.put(`/api/admin/verification/professionals/${id}/decision`,
        { action, reason: reason || undefined, internalNote });
      setVerifDetail(d);
      toast.success(`Decision applied: ${action.toLowerCase().replace("_", " ")}.`);
      const params = new URLSearchParams({ status: tab });
      if (pDebounced) params.set("q", pDebounced);
      setRows(await api.get(`/api/admin/professionals?${params}`));
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const reviewDoc = async (docId, status) => {
    const note = status === "REJECTED" ? (window.prompt("Why is this document rejected?") || undefined) : undefined;
    try {
      await api.put(`/api/admin/verification/documents/${docId}/status`, { status, note });
      toast.success(`Document ${status.toLowerCase()}.`);
      if (verifDetail) setVerifDetail(await api.get(`/api/admin/verification/professionals/${verifDetail.professionalId}`));
    } catch (e) {
      toast.error(e.message || "Action failed.");
    }
  };

  const viewDoc = async (docId, name) => {
    try {
      const token = await ensureAccessToken();
      const res = await fetch(`${API_URL}/api/verification/documents/${docId}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Couldn't open document (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast.error(e.message || "Couldn't open document.");
    }
  };

  const toggleSelect = (id) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const bulk = async (action) => {
    if (selected.size === 0) return;
    let reason, internalNote;
    if (action === "REJECT") {
      reason = window.prompt(`Reject ${selected.size} professionals — reason (VISIBLE to them):`);
      if (reason === null) return;
      internalNote = window.prompt("Internal note (admins only, optional):") || undefined;
    } else if (!window.confirm(`Approve ${selected.size} selected professionals?`)) {
      return;
    }
    try {
      const res = await api.post("/api/admin/verification/bulk",
        { ids: [...selected], action, reason: reason || undefined, internalNote });
      toast.success(`${res.succeeded.length} ${action.toLowerCase()}d${res.failed.length ? ` · ${res.failed.length} failed` : ""}.`);
      await load();
    } catch (e) {
      toast.error(e.message || "Bulk action failed.");
    }
  };

  // ── Settlements ────────────────────────────────────────────────────────────
  const [sTab, setSTab] = useState("pending");
  const [sQuery, setSQuery] = useState("");
  const [sDebounced, setSDebounced] = useState("");
  const [sFrom, setSFrom] = useState("");
  const [sTo, setSTo] = useState("");
  const [sMin, setSMin] = useState("");   // ₹ (converted to paise for the API)
  const [sMax, setSMax] = useState("");
  const [sSort, setSSort] = useState("created:desc");
  const [sPage, setSPage] = useState(0);
  const [sMeta, setSMeta] = useState({ totalElements: 0, totalPages: 0 });
  const [settlements, setSettlements] = useState(null);
  const [detail, setDetail] = useState(null);       // expanded SettlementDetailDto
  const [detailBusy, setDetailBusy] = useState(false);

  // Debounce the free-text search so we don't query per keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setSDebounced(sQuery.trim()); setSPage(0); }, 350);
    return () => clearTimeout(t);
  }, [sQuery]);

  const settlementParams = useCallback((extra = {}) => {
    const [sort, dir] = sSort.split(":");
    const p = new URLSearchParams({ status: sTab, sort, dir, page: String(sPage), size: "20", ...extra });
    if (sDebounced) p.set("q", sDebounced);
    if (sFrom) p.set("from", new Date(sFrom + "T00:00:00").toISOString());
    if (sTo) p.set("to", new Date(sTo + "T23:59:59").toISOString());
    if (sMin !== "" && !Number.isNaN(Number(sMin))) p.set("minNet", String(Math.round(Number(sMin) * 100)));
    if (sMax !== "" && !Number.isNaN(Number(sMax))) p.set("maxNet", String(Math.round(Number(sMax) * 100)));
    return p;
  }, [sTab, sDebounced, sFrom, sTo, sMin, sMax, sSort, sPage]);

  const loadSettlements = useCallback(async () => {
    setSettlements(null);
    setDetail(null);
    try {
      const res = await api.get(`/api/admin/settlements?${settlementParams()}`);
      setSettlements(res.content || []);
      setSMeta({ totalElements: res.totalElements ?? 0, totalPages: res.totalPages ?? 0 });
    } catch (e) {
      toast.error(e.message || "Couldn't load settlements.");
      setSettlements([]);
    }
  }, [settlementParams]);

  useEffect(() => { if (section === "settlements") loadSettlements(); }, [loadSettlements, section]);

  // Export the CURRENT filter (all matching rows, not just this page).
  const exportSettlements = async (format) => {
    try {
      const token = await ensureAccessToken();
      const params = settlementParams({ format });
      params.delete("page"); params.delete("size");
      const res = await fetch(`${API_URL}/api/admin/settlements/export?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `settlements-${new Date().toISOString().slice(0, 10)}.${format === "xlsx" ? "xlsx" : "csv"}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(format === "xlsx" ? "Excel export downloaded." : "CSV export downloaded.");
    } catch (e) {
      toast.error(e.message || "Export failed.");
    }
  };

  const openDetail = async (id) => {
    if (detail?.settlement?.id === id) { setDetail(null); return; }
    try {
      setDetail(await api.get(`/api/admin/settlements/${id}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load settlement detail.");
    }
  };

  const settlementAction = async (id, action, body) => {
    setDetailBusy(true);
    try {
      await api.put(`/api/admin/settlements/${id}/${action}`, body || {});
      toast.success(
        action === "approve" ? "Settlement approved — transfer the net amount, then mark it paid."
        : action === "hold" ? "Settlement put on hold."
        : action === "mark-paid" ? "Settlement marked paid."
        : "Settlement rejected.");
      await loadSettlements();
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setDetailBusy(false);
    }
  };

  const markPaid = (s) => {
    const utr = window.prompt(`You transferred ${rupees(s.netPaise)} to ${s.professionalName}?\nEnter the transaction reference / UTR:`);
    if (utr === null) return;
    if (!utr.trim()) { toast.error("A UTR is required."); return; }
    const note = window.prompt("Notes (optional):") || undefined;
    settlementAction(s.id, "mark-paid", { utr: utr.trim(), note });
  };

  const rejectSettlement = (s) => {
    const refund = window.confirm("Also refund the developer 100%?\nOK = reject + refund · Cancel = reject only");
    const note = window.prompt("Reason (shown to the professional):") || undefined;
    settlementAction(s.id, "reject", { refund, note });
  };

  // ── Finance analytics ──────────────────────────────────────────────────────
  const [finance, setFinance] = useState(null);
  useEffect(() => {
    if (section !== "finance") return;
    setFinance(null);
    api.get("/api/admin/finance/analytics")
      .then(setFinance)
      .catch((e) => { toast.error(e.message || "Couldn't load analytics."); setFinance({}); });
  }, [section]);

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

      <main className="mx-auto max-w-[980px] px-5 py-10">
        <div className="flex gap-1.5">
          {SECTIONS.map((s) => (
            <button key={s.id} onClick={() => setSection(s.id)}
              className={cn("pill px-4 py-1.5 text-[12.5px] transition-colors",
                section === s.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
              {s.label}
            </button>
          ))}
        </div>

        {/* ── PROFESSIONALS ─────────────────────────────────────────────── */}
        {section === "professionals" && (
          <>
            <h1 className="display mt-8 text-[30px]">Professional approvals</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">
              Professionals stay invisible to developers — and can't accept requests — until approved here.
            </p>

            {vStats && (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                <FinCard label="In review" value={String(vStats.underReview + vStats.additionalDocs)} sub={`${vStats.additionalDocs} awaiting docs`} tone="text-warning" />
                <FinCard label="Verified" value={String(vStats.verified)} />
                <FinCard label="Rejected" value={String(vStats.rejected)} />
                <FinCard label="Suspended · Expired" value={`${vStats.suspended} · ${vStats.expired}`} />
                <FinCard label="Avg review time" value={vStats.avgReviewDays > 0 ? `${vStats.avgReviewDays}d` : "—"} sub="last 200 decisions" />
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-1.5">
              {TABS.map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  className={cn("pill px-4 py-1.5 text-[12.5px] transition-colors",
                    tab === t.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search + bulk actions */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <input
                value={pQuery}
                onChange={(e) => setPQuery(e.target.value)}
                placeholder="Search by name, company, email or LinkedIn…"
                className="min-w-[260px] flex-1 rounded-xl border border-line bg-bg-elevated px-3.5 py-2.5 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                aria-label="Search professionals"
              />
              {selected.size > 0 && (
                <div className="flex items-center gap-2">
                  <span className="eyebrow text-ink-3">{selected.size} selected</span>
                  <Button size="sm" onClick={() => bulk("APPROVE")}>Approve selected</Button>
                  <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" onClick={() => bulk("REJECT")}>Reject selected</Button>
                </div>
              )}
            </div>

            <div className="mt-6">
              {rows === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {rows !== null && rows.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">{pDebounced ? `No professionals match “${pDebounced}”.` : "Nothing here yet."}</p>
                </div>
              )}
              {rows !== null && rows.length > 0 && (
                <ul className="space-y-3">
                  {rows.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-line bg-bg-elevated">
                      <div className="flex flex-wrap items-center gap-4 p-5">
                        <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleSelect(r.id)}
                          className="h-4 w-4 shrink-0 accent-[var(--ink)]" aria-label={`Select ${r.name}`} />
                        <Avatar initials={initialsOf(r.name)} src={r.avatarUrl} color="#d6f33d" size="lg" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <a href={`/profile/${r.id}`} target="_blank" rel="noopener noreferrer"
                              className="text-[15px] font-medium text-ink hover:underline" title="Open profile">
                              {r.name}
                            </a>
                            <span className={cn("pill px-2 py-0.5 eyebrow", VERIF_TONE[r.verificationStatus] || "bg-warning/15 text-warning")}>
                              {VERIF_LABEL[r.verificationStatus] || r.verificationStatus}
                            </span>
                            {(r.upiId || r.bankAccountNumber) && (
                              <span className={cn("pill px-2 py-0.5 eyebrow", r.payoutVerified ? "bg-brand-emerald/15 text-brand-emerald" : "bg-warning/15 text-warning")}>
                                {r.payoutVerified ? "Payout verified" : "Payout unverified"}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[13px] text-ink-3">
                            {[r.headline, r.company].filter(Boolean).join(" · ") || "Profile incomplete"}
                          </p>
                          <p className="mt-1 eyebrow text-ink-4">
                            {r.email} · {r.domain || "no domain"} · {r.experienceYears || 0} yrs
                            {r.hourlyRatePaise ? ` · ₹${Math.round(r.hourlyRatePaise / 100).toLocaleString()}/hr` : " · no rate set"}
                            {` · registered ${fmtDate(r.registeredAt)}`}
                          </p>
                          {(r.upiId || r.bankAccountNumber) && (
                            <p className="mt-1 eyebrow text-ink-4">
                              Payout: {r.preferredPayoutMethod === "BANK" && r.bankAccountNumber
                                ? `Bank · ${r.accountHolderName || "—"} · ${r.bankAccountNumber} · ${r.bankIfsc}`
                                : `UPI · ${r.upiId || "—"}`}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <a href={`/profile/${r.id}`} target="_blank" rel="noopener noreferrer"
                            className="pill border border-line px-3 py-1.5 text-[12px] text-ink-2 hover:border-ink-3 hover:text-ink transition-colors">
                            View profile ↗
                          </a>
                          {r.linkedinUrl && (
                            <a href={r.linkedinUrl} target="_blank" rel="noopener noreferrer"
                              className="pill border border-line px-3 py-1.5 text-[12px] text-ink-2 hover:border-ink-3 hover:text-ink transition-colors">
                              LinkedIn ↗
                            </a>
                          )}
                          {(r.upiId || r.bankAccountNumber) && !r.payoutVerified && (
                            <Button variant="outline" size="sm" disabled={busyId === r.id} onClick={() => verifyPayout(r, true)}>
                              {busyId === r.id ? "…" : "Verify payout"}
                            </Button>
                          )}
                          <Button variant="outline" size="sm" onClick={() => openVerifDetail(r.id)}>
                            {verifDetail?.professionalId === r.id ? "Close" : "Review"}
                          </Button>
                          {r.verified ? (
                            <Button variant="outline" size="sm" disabled={busyId === r.id} onClick={() => act(r, "revoke")}>
                              {busyId === r.id ? "…" : "Suspend"}
                            </Button>
                          ) : (
                            <Button size="sm" disabled={busyId === r.id} onClick={() => act(r, "approve")}>
                              {busyId === r.id ? "…" : "Approve"}
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* ── Verification review panel ── */}
                      {verifDetail?.professionalId === r.id && (
                        <div className="border-t border-line px-5 py-4">
                          {verifDetail.duplicateLinkedIn && (
                            <p className="mb-3 rounded-xl border border-danger/40 bg-danger/8 px-3 py-2 text-[12.5px] text-danger">
                              ⚠ This LinkedIn URL is already registered on another account.
                            </p>
                          )}
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Documents</p>
                              {verifDetail.documents.length === 0 && <p className="text-[12.5px] text-ink-3">None uploaded.</p>}
                              {verifDetail.documents.map((d) => (
                                <div key={d.id} className="mb-2 rounded-xl border border-line bg-bg p-2.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {EMPLOYMENT_PROOFS.has(d.type) && (
                                      <span className="pill bg-brand-violet/15 px-1.5 py-0.5 eyebrow text-[9px] text-brand-violet">Employment proof</span>
                                    )}
                                    <span className="text-[12px] font-medium text-ink">{d.type.replaceAll("_", " ")}</span>
                                    <span className={cn("pill px-1.5 py-0.5 eyebrow text-[9px]",
                                      d.status === "VERIFIED" ? "bg-brand-emerald/15 text-brand-emerald"
                                      : d.status === "REJECTED" ? "bg-danger/15 text-danger" : "bg-warning/15 text-warning")}>
                                      {d.status.toLowerCase()}
                                    </span>
                                    {d.duplicate && <span className="pill bg-danger/15 px-1.5 py-0.5 eyebrow text-[9px] text-danger">duplicate file</span>}
                                  </div>
                                  <p className="mt-0.5 truncate eyebrow text-ink-4">{d.originalName}</p>
                                  <div className="mt-1.5 flex gap-2">
                                    <button onClick={() => viewDoc(d.id, d.originalName)} className="eyebrow text-ink-3 hover:text-ink">View</button>
                                    {d.status !== "VERIFIED" && <button onClick={() => reviewDoc(d.id, "VERIFIED")} className="eyebrow text-brand-emerald hover:underline">Verify</button>}
                                    {d.status !== "REJECTED" && <button onClick={() => reviewDoc(d.id, "REJECTED")} className="eyebrow text-danger hover:underline">Reject</button>}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Request history</p>
                              {verifDetail.requests.length === 0 && <p className="text-[12.5px] text-ink-3">Never submitted.</p>}
                              {verifDetail.requests.map((q, i) => (
                                <div key={q.id} className="mb-2 rounded-xl border border-line bg-bg p-2.5">
                                  <p className="text-[12px] text-ink">
                                    #{verifDetail.requests.length - i} · {VERIF_LABEL[q.status] || q.status}
                                    {q.company ? ` · ${q.company}` : ""}
                                  </p>
                                  <p className="eyebrow text-ink-4">{fmtDate(q.submittedAt)} → {q.decidedAt ? fmtDate(q.decidedAt) : "open"}</p>
                                  {q.reason && <p className="mt-1 text-[11.5px] text-ink-2">Reason: {q.reason}</p>}
                                  {q.internalNote && <p className="mt-0.5 text-[11.5px] text-warning">Internal: {q.internalNote}</p>}
                                </div>
                              ))}
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Timeline</p>
                              <div className="max-h-56 overflow-y-auto pr-1">
                                {verifDetail.timeline.map((e, i) => (
                                  <p key={i} className="mb-1 text-[11.5px] text-ink-2">
                                    <span className="eyebrow text-ink-4">{fmtDate(e.at)} · {e.actor.toLowerCase()}</span>{" "}
                                    {e.type.replace(/_/g, " ").toLowerCase()}{e.detail ? ` — ${e.detail}` : ""}
                                  </p>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                            <Button size="sm" disabled={busyId === r.id} onClick={() => decide(r.id, "APPROVE")}>Approve</Button>
                            <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => decide(r.id, "REQUEST_DOCUMENTS")}>Request documents</Button>
                            <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" disabled={busyId === r.id} onClick={() => decide(r.id, "REJECT")}>Reject</Button>
                            <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" disabled={busyId === r.id} onClick={() => decide(r.id, "SUSPEND")}>Suspend</Button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {/* ── SETTLEMENTS ───────────────────────────────────────────────── */}
        {section === "settlements" && (
          <>
            <h1 className="display mt-8 text-[30px]">Settlements</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">
              Review attendance, approve, transfer the net amount manually, then record the UTR.
            </p>

            <div className="mt-8 flex flex-wrap gap-1.5">
              {SETTLEMENT_TABS.map((t) => (
                <button key={t.id} onClick={() => { setSTab(t.id); setSPage(0); }}
                  className={cn("pill px-4 py-1.5 text-[12.5px] transition-colors",
                    sTab === t.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search · filters · sort · export */}
            <div className="mt-4 rounded-2xl border border-line bg-bg-elevated p-4">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto]">
                <input
                  value={sQuery}
                  onChange={(e) => setSQuery(e.target.value)}
                  placeholder="Search by professional, developer, session ID or UTR…"
                  className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                  aria-label="Search settlements"
                />
                <div className="flex items-center gap-2">
                  <select value={sSort} onChange={(e) => { setSSort(e.target.value); setSPage(0); }}
                    className="rounded-xl border border-line bg-bg px-3 py-2.5 text-[12.5px] text-ink focus:outline-none"
                    aria-label="Sort settlements">
                    {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                  <Button variant="outline" size="sm" onClick={() => exportSettlements("csv")}>CSV</Button>
                  <Button variant="outline" size="sm" onClick={() => exportSettlements("xlsx")}>Excel</Button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1">
                  <span className="eyebrow text-ink-4">From</span>
                  <input type="date" value={sFrom} onChange={(e) => { setSFrom(e.target.value); setSPage(0); }}
                    className="rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink focus:outline-none" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="eyebrow text-ink-4">To</span>
                  <input type="date" value={sTo} onChange={(e) => { setSTo(e.target.value); setSPage(0); }}
                    className="rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink focus:outline-none" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="eyebrow text-ink-4">Min net (₹)</span>
                  <input type="number" min="0" value={sMin} onChange={(e) => { setSMin(e.target.value); setSPage(0); }}
                    className="w-28 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink focus:outline-none" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="eyebrow text-ink-4">Max net (₹)</span>
                  <input type="number" min="0" value={sMax} onChange={(e) => { setSMax(e.target.value); setSPage(0); }}
                    className="w-28 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-[12.5px] text-ink focus:outline-none" />
                </label>
                {(sQuery || sFrom || sTo || sMin || sMax) && (
                  <button onClick={() => { setSQuery(""); setSFrom(""); setSTo(""); setSMin(""); setSMax(""); setSPage(0); }}
                    className="eyebrow text-danger hover:underline pb-1.5">Clear filters</button>
                )}
              </div>
            </div>

            <div className="mt-6">
              {settlements === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {settlements !== null && settlements.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">No settlements here yet.</p>
                  <p className="mt-1 eyebrow text-ink-4">Completed, paid professional sessions appear automatically.</p>
                </div>
              )}
              {settlements !== null && settlements.length > 0 && (
                <ul className="space-y-3">
                  {settlements.map((s) => (
                    <li key={s.id} className="rounded-2xl border border-line bg-bg-elevated">
                      <button className="w-full p-5 text-left" onClick={() => openDetail(s.id)}>
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[14.5px] font-medium text-ink">{s.professionalName}</p>
                              <span className="eyebrow text-ink-4">←</span>
                              <p className="text-[13.5px] text-ink-2">{s.developerName}</p>
                              <span className={cn("pill px-2 py-0.5 eyebrow", STATUS_TONE[s.status])}>{STATUS_LABEL[s.status] || s.status}</span>
                            </div>
                            <p className="mt-1 eyebrow text-ink-4">
                              Session #{s.sessionId} · {s.domain || "—"} · {s.durationMin || "—"} min
                              · attendance dev {s.devAttendancePct}% / pro {s.proAttendancePct}%
                              · {fmtDate(s.createdAt)}
                            </p>
                            {s.note && <p className="mt-1 eyebrow text-warning">{s.note}</p>}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-[15px] tabular-nums text-ink">{rupees(s.netPaise)} <span className="eyebrow text-ink-4">net</span></p>
                            <p className="eyebrow text-ink-4">
                              {rupees(s.grossPaise)} gross − {rupees(s.commissionPaise)} fee ({s.commissionPct}%)
                            </p>
                            {s.utr && <p className="eyebrow text-success">UTR {s.utr}</p>}
                          </div>
                        </div>
                      </button>

                      {detail?.settlement?.id === s.id && (
                        <div className="border-t border-line px-5 py-4">
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Session</p>
                              <p className="text-[12.5px] text-ink-2">Scheduled {fmtDate(detail.scheduledAt)} {fmtTime(detail.scheduledAt)}</p>
                              <p className="text-[12.5px] text-ink-2">Started {fmtTime(detail.startedAt)} · Ended {fmtTime(detail.endedAt)}</p>
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Attendance</p>
                              <p className="text-[12.5px] text-ink-2">
                                Developer · {Math.round(detail.devAttendanceSec / 60)} min ({detail.settlement.devAttendancePct}%)
                              </p>
                              {detail.devIntervals.map((iv, i) => (
                                <p key={`d${i}`} className="eyebrow text-ink-4">{fmtTime(iv.joinedAt)} → {iv.leftAt ? fmtTime(iv.leftAt) : "…"}</p>
                              ))}
                              <p className="mt-2 text-[12.5px] text-ink-2">
                                Professional · {Math.round(detail.proAttendanceSec / 60)} min ({detail.settlement.proAttendancePct}%)
                              </p>
                              {detail.proIntervals.map((iv, i) => (
                                <p key={`p${i}`} className="eyebrow text-ink-4">{fmtTime(iv.joinedAt)} → {iv.leftAt ? fmtTime(iv.leftAt) : "…"}</p>
                              ))}
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Payout details</p>
                              {detail.payout ? (
                                <>
                                  <p className="text-[12.5px] text-ink-2">
                                    {detail.payout.preferredMethod === "BANK" && detail.payout.bankAccountNumber
                                      ? `Bank · ${detail.payout.accountHolderName || "—"} · ${detail.payout.bankAccountNumber} · ${detail.payout.bankIfsc}`
                                      : `UPI · ${detail.payout.upiId || "not set"}`}
                                  </p>
                                  <span className={cn("mt-1 inline-block pill px-2 py-0.5 eyebrow",
                                    detail.payout.payoutVerified ? "bg-brand-emerald/15 text-brand-emerald" : "bg-warning/15 text-warning")}>
                                    {detail.payout.payoutVerified ? "Verified" : "Unverified — verify before paying"}
                                  </span>
                                </>
                              ) : (
                                <p className="text-[12.5px] text-ink-3">No payout details on file.</p>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                            {["PENDING_ADMIN_APPROVAL", "ON_HOLD"].includes(s.status) && (
                              <Button size="sm" disabled={detailBusy} onClick={() => settlementAction(s.id, "approve")}>Approve</Button>
                            )}
                            {["PENDING_ADMIN_APPROVAL", "APPROVED"].includes(s.status) && (
                              <Button size="sm" variant="outline" disabled={detailBusy} onClick={() => markPaid(s)}>Mark as paid (UTR)</Button>
                            )}
                            {["PENDING_ADMIN_APPROVAL", "APPROVED"].includes(s.status) && (
                              <Button size="sm" variant="ghost" disabled={detailBusy} onClick={() => settlementAction(s.id, "hold", { note: window.prompt("Hold reason (optional):") || undefined })}>Hold</Button>
                            )}
                            {s.status !== "PAID" && (
                              <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" disabled={detailBusy} onClick={() => rejectSettlement(s)}>Reject / Refund</Button>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {/* Pagination */}
              {settlements !== null && sMeta.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between">
                  <span className="eyebrow text-ink-3">
                    Page {sPage + 1} of {sMeta.totalPages} · {sMeta.totalElements} settlements
                  </span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={sPage === 0} onClick={() => setSPage((p) => p - 1)}>← Prev</Button>
                    <Button variant="outline" size="sm" disabled={sPage + 1 >= sMeta.totalPages} onClick={() => setSPage((p) => p + 1)}>Next →</Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ── FINANCE ───────────────────────────────────────────────────── */}
        {section === "finance" && (
          <>
            <h1 className="display mt-8 text-[30px]">Finance</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Revenue, settlements, refunds and commission — all from real payment rows.</p>
            {finance === null ? (
              <div className="mt-8 rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
            ) : (
              <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <FinCard label="Today's revenue" value={rupees(finance.todayRevenuePaise)} />
                <FinCard label="Monthly revenue" value={rupees(finance.monthRevenuePaise)} />
                <FinCard label="Platform commission" value={rupees(finance.platformCommissionPaise)} sub="on paid settlements" />
                <FinCard label="Paid out" value={rupees(finance.paidOutNetPaise)} sub={`${finance.paidSettlementCount ?? 0} settlements`} />
                <FinCard label="Pending settlements" value={rupees(finance.pendingSettlementNetPaise)} sub={`${finance.pendingSettlementCount ?? 0} waiting`} tone="text-warning" />
                <FinCard label="Refunds pending" value={rupees(finance.refundPendingPaise)} sub={`${finance.refundPendingCount ?? 0} to process`} tone="text-danger" />
                <FinCard label="Refunded" value={rupees(finance.refundedPaise)} sub={`${finance.refundedCount ?? 0} completed`} />
                <FinCard label="No-shows" value={String(finance.noShowCount ?? 0)} sub="professional no-shows" />
                <FinCard label="Completed sessions" value={String(finance.completedProSessions ?? 0)} sub="professional 1:1s" />
                <FinCard label="Cancelled sessions" value={String(finance.cancelledProSessions ?? 0)} sub="professional 1:1s" />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

const FinCard = ({ label, value, sub, tone }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-4">
    <p className="eyebrow text-ink-3">{label}</p>
    <p className={cn("mt-1.5 display text-[22px] leading-none tabular-nums", tone || "text-ink")}>{value}</p>
    {sub && <p className="mt-1 text-[11.5px] text-ink-4">{sub}</p>}
  </div>
);
