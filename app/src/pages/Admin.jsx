import { useState, useEffect, useCallback, Fragment } from "react";
import { useNavigate, useParams, useSearchParams, Link } from "react-router-dom";
import { Profile } from "@/pages/Profile";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell,
} from "recharts";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api, API_URL, ensureAccessToken } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { useAuth } from "@/lib/auth";
import { AdminPayments, REFUND_STATE_LABEL } from "@/components/admin/AdminPayments";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Users" },
  { id: "professionals", label: "Professionals" },
  { id: "settlements", label: "Settlements" },
  { id: "payments", label: "Payments" },
  { id: "refunds", label: "Refunds" },
  { id: "disputes", label: "Disputes" },
  { id: "finance", label: "Finance" },
  { id: "reports", label: "Reports" },
  { id: "moderation", label: "Moderation" },
  { id: "broadcast", label: "Announce" },
  { id: "audit", label: "Audit log" },
  { id: "settings", label: "Settings" },
];

// Theme-neutral chart palette — mid-saturation so it reads on light and dark.
const CHART_COLORS = ["#8b7cff", "#34d399", "#fbbf24", "#60a5fa", "#f472b6", "#f87171", "#22d3ee", "#a3e635"];
const AXIS_TICK = { fill: "#9ca3af", fontSize: 11 };
const monthLabel = (ym) => {
  const [y, m] = String(ym).split("-");
  return new Date(Number(y), Number(m) - 1, 1).toLocaleString("en-IN", { month: "short" });
};

const USER_ROLE_TABS = [
  { id: "all", label: "All" },
  { id: "DEVELOPER", label: "Developers" },
  { id: "PROFESSIONAL", label: "Professionals" },
  { id: "ADMIN", label: "Admins" },
];

const ROLE_TONE = {
  DEVELOPER: "bg-brand-violet/15 text-brand-violet",
  PROFESSIONAL: "bg-brand-emerald/15 text-brand-emerald",
  ADMIN: "bg-warning/15 text-warning",
};

const DISPUTE_TABS = [
  { id: "all", label: "All" },
  { id: "OPEN", label: "Open" },
  { id: "UNDER_REVIEW", label: "Under review" },
  { id: "RESOLVED", label: "Resolved" },
  { id: "DISMISSED", label: "Dismissed" },
];
const DISPUTE_TONE = {
  OPEN: "bg-warning/15 text-warning",
  UNDER_REVIEW: "bg-brand-violet/15 text-brand-violet",
  RESOLVED: "bg-brand-emerald/15 text-brand-emerald",
  DISMISSED: "bg-bg-tinted text-ink-3",
};
const secsToMin = (s) => (s == null ? "—" : `${Math.round(s / 60)} min`);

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
  // Section lives in the URL, not component state: the admin must be able to
  // open a user's profile, hit Back and land on the Users list again, and a
  // refresh has to restore the same view. `useState` could do neither.
  const { userId: viewingUserId } = useParams();
  const [searchParams] = useSearchParams();
  // A sentinel while a profile is open so no `section === "..."` block matches,
  // which keeps every existing section render untouched.
  const section = viewingUserId ? "user-profile" : (searchParams.get("tab") || "overview");
  const setSection = (id) => nav(id === "overview" ? "/admin" : `/admin?tab=${id}`);
  // A profile is always reached from the Users list, so keep that tab lit.
  const activeTab = viewingUserId ? "users" : section;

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

  /** Opens any private file the API serves behind auth (résumés today). */
  const viewPrivateFile = async (path, label) => {
    try {
      const url = await api.blobUrl(path);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast.error(e.message || `Couldn't open ${label}.`);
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

  // A payout method has to come from a fixed set, so this needs a real dialog
  // rather than a prompt chain.
  const [payingSettlement, setPayingSettlement] = useState(null);

  const rejectSettlement = (s) => {
    const refund = window.confirm("Also refund the developer 100%?\nOK = reject + refund · Cancel = reject only");
    const note = window.prompt("Reason (shown to the professional):") || undefined;
    settlementAction(s.id, "reject", { refund, note });
  };

  // ── Overview ───────────────────────────────────────────────────────────────
  // Composes three read-only endpoints into one platform-health snapshot:
  // user/session counts (new /overview) + finance + verification analytics.
  const [overview, setOverview] = useState(null);
  const [ovFinance, setOvFinance] = useState(null);
  const [ovVerif, setOvVerif] = useState(null);
  useEffect(() => {
    if (section !== "overview") return;
    setOverview(null); setOvFinance(null); setOvVerif(null);
    Promise.all([
      api.get("/api/admin/overview"),
      api.get("/api/admin/finance/analytics"),
      api.get("/api/admin/verification/analytics"),
    ])
      .then(([o, f, v]) => { setOverview(o); setOvFinance(f); setOvVerif(v); })
      .catch((e) => { toast.error(e.message || "Couldn't load overview."); setOverview({}); setOvFinance({}); setOvVerif({}); });
  }, [section]);

  // ── Users (developers + professionals) ──────────────────────────────────────
  const [uTab, setUTab] = useState("all");
  const [uQuery, setUQuery] = useState("");
  const [uDebounced, setUDebounced] = useState("");
  const [uRows, setURows] = useState(null);
  const [uDetail, setUDetail] = useState(null);   // expanded UserDetail
  const [uBusyId, setUBusyId] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setUDebounced(uQuery.trim()), 350);
    return () => clearTimeout(t);
  }, [uQuery]);

  const loadUsers = useCallback(async () => {
    setURows(null);
    setUDetail(null);
    try {
      const params = new URLSearchParams({ role: uTab });
      if (uDebounced) params.set("q", uDebounced);
      setURows(await api.get(`/api/admin/users?${params}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load users.");
      setURows([]);
    }
  }, [uTab, uDebounced]);

  useEffect(() => { if (section === "users") loadUsers(); }, [loadUsers, section]);

  const openUserDetail = async (id) => {
    if (uDetail?.id === id) { setUDetail(null); return; }
    try {
      setUDetail(await api.get(`/api/admin/users/${id}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load user.");
    }
  };

  const setSuspended = async (row, suspended) => {
    if (suspended && !window.confirm(`Suspend ${row.name}? They won't be able to sign in until reactivated.`)) return;
    setUBusyId(row.id);
    try {
      await api.put(`/api/admin/users/${row.id}/suspend`, { suspended });
      toast.success(suspended ? `${row.name} suspended.` : `${row.name} reactivated.`);
      await loadUsers();
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setUBusyId(null);
    }
  };

  // ── Refunds ─────────────────────────────────────────────────────────────────
  const [refunds, setRefunds] = useState(null);
  const [refundBusyId, setRefundBusyId] = useState(null);
  const loadRefunds = useCallback(async () => {
    setRefunds(null);
    try {
      setRefunds(await api.get("/api/admin/refunds"));
    } catch (e) {
      toast.error(e.message || "Couldn't load refunds.");
      setRefunds([]);
    }
  }, []);
  useEffect(() => { if (section === "refunds") loadRefunds(); }, [loadRefunds, section]);

  const markRefunded = async (row) => {
    if (!window.confirm(`Mark the ₹${Math.round((row.amountPaise || 0) / 100).toLocaleString()} refund to ${row.payerName || "the developer"} as completed?`)) return;
    setRefundBusyId(row.paymentId);
    try {
      await api.put(`/api/admin/refunds/${row.paymentId}/mark-refunded`);
      toast.success("Refund marked completed.");
      await loadRefunds();
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setRefundBusyId(null);
    }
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

  // ── Disputes ──────────────────────────────────────────────────────────────────
  const [dTab, setDTab] = useState("all");
  const [disputes, setDisputes] = useState(null);
  const [dDetail, setDDetail] = useState(null);
  const [dBusy, setDBusy] = useState(false);
  const loadDisputes = useCallback(async () => {
    setDisputes(null);
    setDDetail(null);
    try {
      const params = new URLSearchParams(dTab === "all" ? {} : { status: dTab });
      setDisputes(await api.get(`/api/admin/disputes?${params}`));
    } catch (e) {
      toast.error(e.message || "Couldn't load disputes.");
      setDisputes([]);
    }
  }, [dTab]);
  useEffect(() => { if (section === "disputes") loadDisputes(); }, [loadDisputes, section]);

  const openDispute = async (id) => {
    if (dDetail?.id === id) { setDDetail(null); return; }
    try { setDDetail(await api.get(`/api/admin/disputes/${id}`)); }
    catch (e) { toast.error(e.message || "Couldn't load dispute."); }
  };

  const decideDispute = async (id, action) => {
    let resolution;
    if (action === "RESOLVE" || action === "DISMISS") {
      resolution = window.prompt(`${action === "RESOLVE" ? "Resolution" : "Reason for dismissal"} (shown to the person who raised it):`);
      if (resolution === null) return;
    }
    setDBusy(true);
    try {
      const d = await api.put(`/api/admin/disputes/${id}/decision`, { action, resolution: resolution || undefined });
      setDDetail(d);
      toast.success(`Dispute ${action.toLowerCase()}d.`);
      await loadDisputes();
      setDDetail(d);
    } catch (e) {
      toast.error(e.message || "Action failed.");
    } finally {
      setDBusy(false);
    }
  };

  // ── Platform settings + catalogs ─────────────────────────────────────────────
  const [platformSettings, setPlatformSettings] = useState(null);
  const [settingDraft, setSettingDraft] = useState({});
  const [settingBusy, setSettingBusy] = useState(null);
  const [catSkills, setCatSkills] = useState(null);
  const [catDomains, setCatDomains] = useState(null);
  const [newSkill, setNewSkill] = useState("");
  const [newDomain, setNewDomain] = useState("");

  const loadCatalogs = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([api.get("/api/admin/catalog/skills"), api.get("/api/admin/catalog/domains")]);
      setCatSkills(s); setCatDomains(d);
    } catch (e) { toast.error(e.message || "Couldn't load catalogs."); setCatSkills([]); setCatDomains([]); }
  }, []);

  useEffect(() => {
    if (section !== "settings") return;
    setPlatformSettings(null); setCatSkills(null); setCatDomains(null);
    api.get("/api/admin/settings")
      .then((list) => { setPlatformSettings(list); setSettingDraft(Object.fromEntries(list.map((s) => [s.key, s.value]))); })
      .catch((e) => { toast.error(e.message || "Couldn't load settings."); setPlatformSettings([]); });
    loadCatalogs();
  }, [section, loadCatalogs]);

  const addCatalog = async (kind, name, reset) => {
    if (!name.trim()) return;
    try {
      await api.post(`/api/admin/catalog/${kind}`, { name: name.trim() });
      reset("");
      await loadCatalogs();
    } catch (e) { toast.error(e.message || "Couldn't add."); }
  };
  const deleteCatalog = async (kind, id) => {
    try { await api.del(`/api/admin/catalog/${kind}/${id}`); await loadCatalogs(); }
    catch (e) { toast.error(e.message || "Couldn't remove."); }
  };

  const saveSetting = async (key) => {
    setSettingBusy(key);
    try {
      const list = await api.put("/api/admin/settings", { key, value: settingDraft[key] });
      setPlatformSettings(list);
      setSettingDraft(Object.fromEntries(list.map((s) => [s.key, s.value])));
      toast.success("Setting saved.");
    } catch (e) {
      toast.error(e.message || "Couldn't save setting.");
    } finally {
      setSettingBusy(null);
    }
  };

  // ── Community moderation ─────────────────────────────────────────────────────
  const [mReports, setMReports] = useState(null);
  const [mBusyId, setMBusyId] = useState(null);
  const loadModeration = useCallback(async () => {
    setMReports(null);
    try { setMReports(await api.get("/api/admin/moderation/reports")); }
    catch (e) { toast.error(e.message || "Couldn't load reports."); setMReports([]); }
  }, []);
  useEffect(() => { if (section === "moderation") loadModeration(); }, [loadModeration, section]);

  const dismissReport = async (r) => {
    setMBusyId(r.id);
    try {
      await api.put(`/api/admin/moderation/reports/${r.id}/dismiss`);
      toast.success("Report dismissed.");
      await loadModeration();
    } catch (e) { toast.error(e.message || "Action failed."); }
    finally { setMBusyId(null); }
  };

  const removeContent = async (r) => {
    if (!window.confirm(`Remove this ${r.contentType}? This can't be undone.`)) return;
    setMBusyId(r.id);
    try {
      await api.del(`/api/admin/moderation/${r.contentType === "post" ? "posts" : "comments"}/${r.contentId}`);
      toast.success(`${r.contentType === "post" ? "Post" : "Comment"} removed.`);
      await loadModeration();
    } catch (e) { toast.error(e.message || "Action failed."); }
    finally { setMBusyId(null); }
  };

  // ── Broadcast announcement ────────────────────────────────────────────────────
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const [bRole, setBRole] = useState("ALL");
  const [bEmail, setBEmail] = useState(false);
  const [bSending, setBSending] = useState(false);
  const sendBroadcast = async () => {
    if (!bTitle.trim() || !bBody.trim()) { toast.error("Add a title and message."); return; }
    if (!window.confirm(`Send this announcement to ${bRole === "ALL" ? "all users" : bRole.toLowerCase() + "s"}${bEmail ? " (in-app + email)" : ""}?`)) return;
    setBSending(true);
    try {
      const res = await api.post("/api/admin/broadcast", { title: bTitle.trim(), body: bBody.trim(), role: bRole, email: bEmail });
      toast.success(`Sent to ${res.recipients} user${res.recipients === 1 ? "" : "s"}.`);
      setBTitle(""); setBBody(""); setBEmail(false);
    } catch (e) { toast.error(e.message || "Couldn't send announcement."); }
    finally { setBSending(false); }
  };

  // ── Audit log ────────────────────────────────────────────────────────────────
  const [audit, setAudit] = useState(null);
  useEffect(() => {
    if (section !== "audit") return;
    setAudit(null);
    api.get("/api/admin/audit?size=100")
      .then((res) => setAudit(res.content || []))
      .catch((e) => { toast.error(e.message || "Couldn't load audit log."); setAudit([]); });
  }, [section]);

  // ── Reports (charts) ─────────────────────────────────────────────────────────
  const [reports, setReports] = useState(null);
  useEffect(() => {
    if (section !== "reports") return;
    setReports(null);
    api.get("/api/admin/analytics/reports")
      .then(setReports)
      .catch((e) => { toast.error(e.message || "Couldn't load reports."); setReports({}); });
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
                activeTab === s.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
              {s.label}
            </button>
          ))}
        </div>

        {/* ── USER PROFILE (admin preview) ──────────────────────────────────
            The same Profile component end users see, rendered with no shell of
            its own so it sits inside the admin console instead of replacing it.
            This is a read-only preview — the admin's own session is untouched
            and no impersonation takes place. */}
        {viewingUserId && (
          <>
            <div className="mt-8 flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => setSection("users")}>← Back to users</Button>
              <span className="pill border border-line px-2.5 py-1 eyebrow text-ink-3">Viewing as admin</span>
            </div>
            <div className="mt-4">
              <Profile shell={Fragment} />
            </div>
          </>
        )}

        {/* ── OVERVIEW ──────────────────────────────────────────────────── */}
        {section === "overview" && (
          <>
            <h1 className="display mt-8 text-[30px]">Platform overview</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Real-time snapshot of platform health.</p>

            {(!overview || !ovFinance || !ovVerif) ? (
              <div className="mt-8 rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
            ) : (
              <div className="mt-8 space-y-8">
                <section>
                  <p className="eyebrow text-ink-3 mb-3">People</p>
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    <FinCard label="Total users" value={String(overview.totalUsers ?? 0)} />
                    <FinCard label="Developers" value={String(overview.developers ?? 0)} />
                    <FinCard label="Professionals" value={String(overview.professionals ?? 0)} sub={`${overview.verifiedProfessionals ?? 0} verified`} />
                    <FinCard label="Pending verification" value={String((ovVerif.underReview ?? 0) + (ovVerif.additionalDocs ?? 0))} sub={`${ovVerif.additionalDocs ?? 0} awaiting docs`} tone="text-warning" />
                    <FinCard label="Admins" value={String(overview.admins ?? 0)} />
                  </div>
                </section>

                <section>
                  <p className="eyebrow text-ink-3 mb-3">Sessions</p>
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    <FinCard label="Total sessions" value={String(overview.totalSessions ?? 0)} />
                    <FinCard label="Active now" value={String(overview.activeSessions ?? 0)} tone={overview.activeSessions ? "text-brand-emerald" : undefined} />
                    <FinCard label="Completed interviews" value={String(overview.completedSessions ?? 0)} />
                    <FinCard label="Scheduled" value={String(overview.scheduledSessions ?? 0)} />
                    <FinCard label="Cancelled" value={String(overview.cancelledSessions ?? 0)} />
                  </div>
                </section>

                <section>
                  <p className="eyebrow text-ink-3 mb-3">Revenue &amp; payouts</p>
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <FinCard label="Today's revenue" value={rupees(ovFinance.todayRevenuePaise)} />
                    <FinCard label="Monthly revenue" value={rupees(ovFinance.monthRevenuePaise)} />
                    <FinCard label="Platform commission" value={rupees(ovFinance.platformCommissionPaise)} sub="on paid settlements" />
                    <FinCard label="Paid out" value={rupees(ovFinance.paidOutNetPaise)} sub={`${ovFinance.paidSettlementCount ?? 0} settlements`} />
                    <FinCard label="Pending settlements" value={rupees(ovFinance.pendingSettlementNetPaise)} sub={`${ovFinance.pendingSettlementCount ?? 0} waiting`} tone="text-warning" />
                    <FinCard label="Refunds pending" value={rupees(ovFinance.refundPendingPaise)} sub={`${ovFinance.refundPendingCount ?? 0} to process`} tone="text-danger" />
                    <FinCard label="Refunded" value={rupees(ovFinance.refundedPaise)} sub={`${ovFinance.refundedCount ?? 0} completed`} />
                    <FinCard label="No-shows" value={String(ovFinance.noShowCount ?? 0)} sub="professional no-shows" />
                  </div>
                </section>
              </div>
            )}
          </>
        )}

        {/* ── USERS ─────────────────────────────────────────────────────── */}
        {section === "users" && (
          <>
            <h1 className="display mt-8 text-[30px]">Users</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Every developer, professional and admin — profiles, activity and account status.</p>

            <div className="mt-8 flex flex-wrap gap-1.5">
              {USER_ROLE_TABS.map((t) => (
                <button key={t.id} onClick={() => setUTab(t.id)}
                  className={cn("pill px-4 py-1.5 text-[12.5px] transition-colors",
                    uTab === t.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <input
                value={uQuery}
                onChange={(e) => setUQuery(e.target.value)}
                placeholder="Search by name or email…"
                className="w-full rounded-xl border border-line bg-bg-elevated px-3.5 py-2.5 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                aria-label="Search users"
              />
            </div>

            <div className="mt-6">
              {uRows === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {uRows !== null && uRows.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">{uDebounced ? `No users match “${uDebounced}”.` : "No users yet."}</p>
                </div>
              )}
              {uRows !== null && uRows.length > 0 && (
                <ul className="space-y-3">
                  {uRows.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-line bg-bg-elevated">
                      <div className="flex flex-wrap items-center gap-4 p-5">
                        <Avatar initials={initialsOf(r.name)} src={r.avatarUrl} color="#8b7cff" size="lg" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link to={`/admin/users/${r.id}`}
                              className="text-[15px] font-medium text-ink hover:underline" title="Open profile">{r.name}</Link>
                            <span className={cn("pill px-2 py-0.5 eyebrow", ROLE_TONE[r.role] || "bg-bg-tinted text-ink-3")}>{r.role.toLowerCase()}</span>
                            {r.suspended && <span className="pill bg-danger/15 px-2 py-0.5 eyebrow text-danger">suspended</span>}
                            {!r.emailVerified && <span className="pill bg-warning/15 px-2 py-0.5 eyebrow text-warning">unverified email</span>}
                          </div>
                          <p className="mt-0.5 truncate text-[13px] text-ink-3">{r.email}</p>
                          <p className="mt-1 eyebrow text-ink-4">Joined {fmtDate(r.createdAt)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button variant="outline" size="sm" onClick={() => openUserDetail(r.id)}>
                            {uDetail?.id === r.id ? "Close" : "View"}
                          </Button>
                          {r.role !== "ADMIN" && (
                            r.suspended ? (
                              <Button size="sm" disabled={uBusyId === r.id} onClick={() => setSuspended(r, false)}>
                                {uBusyId === r.id ? "…" : "Reactivate"}
                              </Button>
                            ) : (
                              <Button variant="ghost" size="sm" className="!text-danger hover:!bg-danger/10" disabled={uBusyId === r.id} onClick={() => setSuspended(r, true)}>
                                {uBusyId === r.id ? "…" : "Suspend"}
                              </Button>
                            )
                          )}
                        </div>
                      </div>

                      {uDetail?.id === r.id && (
                        <div className="border-t border-line px-5 py-4">
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Account</p>
                              <p className="text-[12.5px] text-ink-2">Email {uDetail.emailVerified ? "verified" : "unverified"}</p>
                              <p className="text-[12.5px] text-ink-2">Joined {fmtDate(uDetail.createdAt)}</p>
                              {uDetail.pausedUntil && <p className="text-[12.5px] text-warning">Paused until {fmtDate(uDetail.pausedUntil)}</p>}
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">{uDetail.role === "PROFESSIONAL" ? "Professional" : uDetail.role === "DEVELOPER" ? "Developer" : "Role"}</p>
                              {uDetail.role === "DEVELOPER" && (
                                <>
                                  <p className="text-[12.5px] text-ink-2">XP {uDetail.xp ?? 0} · streak {uDetail.streakDays ?? 0}d · {uDetail.totalSessions ?? 0} sessions</p>
                                  {uDetail.domain && <p className="text-[12.5px] text-ink-2">Focus · {uDetail.domain}</p>}
                                  {uDetail.resumeUrl && (
                                    <button type="button" onClick={() => viewPrivateFile(uDetail.resumeUrl, "resume")}
                                      className="eyebrow text-ink-3 hover:text-ink">Resume ↗</button>
                                  )}
                                </>
                              )}
                              {uDetail.role === "PROFESSIONAL" && (
                                <>
                                  <p className="text-[12.5px] text-ink-2">{[uDetail.headline, uDetail.company].filter(Boolean).join(" · ") || "Profile incomplete"}</p>
                                  <p className="text-[12.5px] text-ink-2">{VERIF_LABEL[uDetail.verificationStatus] || uDetail.verificationStatus || "—"}{uDetail.hourlyRatePaise ? ` · ₹${Math.round(uDetail.hourlyRatePaise / 100).toLocaleString()}/hr` : ""}</p>
                                  <p className="eyebrow text-ink-4">{uDetail.verified ? "Verified" : "Not verified"} · payout {uDetail.payoutVerified ? "verified" : "unverified"}</p>
                                </>
                              )}
                              {uDetail.role === "ADMIN" && <p className="text-[12.5px] text-ink-3">Administrator account.</p>}
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Recent sessions</p>
                              {(!uDetail.recentSessions || uDetail.recentSessions.length === 0) && <p className="text-[12.5px] text-ink-3">No sessions yet.</p>}
                              <div className="max-h-56 overflow-y-auto pr-1">
                                {(uDetail.recentSessions || []).map((s) => (
                                  <div key={s.id} className="mb-1.5 rounded-lg border border-line bg-bg px-2.5 py-1.5">
                                    <p className="text-[11.5px] text-ink-2">
                                      #{s.id} · {(s.type || "").toLowerCase()} · {(s.status || "").toLowerCase().replace(/_/g, " ")}
                                      {s.counterpart ? ` · ${s.counterpart}` : ""}
                                    </p>
                                    <p className="eyebrow text-ink-4">{s.domain || "—"}{s.durationMin ? ` · ${s.durationMin} min` : ""} · {fmtDate(s.scheduledAt)}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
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
                            <Link to={`/admin/users/${r.id}`}
                              className="text-[15px] font-medium text-ink hover:underline" title="Open profile">
                              {r.name}
                            </Link>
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
                          <Link to={`/admin/users/${r.id}`}
                            className="pill border border-line px-3 py-1.5 text-[12px] text-ink-2 hover:border-ink-3 hover:text-ink transition-colors">
                            View profile ↗
                          </Link>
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
                            {s.utr && (
                              <p className="eyebrow text-success">
                                {s.payoutMethod ? `${s.payoutMethod.replace(/_/g, " ")} · ` : ""}UTR {s.utr}
                              </p>
                            )}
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
                              <Button size="sm" variant="outline" disabled={detailBusy} onClick={() => setPayingSettlement(s)}>Mark as paid</Button>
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

        {/* ── REFUNDS ───────────────────────────────────────────────────── */}
        {section === "payments" && <AdminPayments />}

        {section === "refunds" && (
          <>
            <h1 className="display mt-8 text-[30px]">Refunds</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">
              Every pending and completed refund. Transfer the amount to the developer, then mark it completed.
            </p>

            <div className="mt-8">
              {refunds === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {refunds !== null && refunds.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">No refunds yet.</p>
                  <p className="mt-1 eyebrow text-ink-4">Refunds from no-shows, cancellations and rejected settlements appear here.</p>
                </div>
              )}
              {refunds !== null && refunds.length > 0 && (
                <ul className="space-y-3">
                  {refunds.map((r) => (
                    <li key={r.paymentId} className="rounded-2xl border border-line bg-bg-elevated p-5">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14.5px] font-medium text-ink">{r.payerName || "Developer"}</p>
                            <span className="eyebrow text-ink-4">refund · from</span>
                            <p className="text-[13.5px] text-ink-2">{r.payeeName || "Professional"}</p>
                            <span className={cn("pill px-2 py-0.5 eyebrow",
                              r.refundState === "COMPLETED" ? "bg-brand-emerald/15 text-brand-emerald"
                              : r.refundState === "PROCESSING" ? "bg-brand-violet/15 text-brand-violet"
                              : r.refundState === "AWAITING_CANDIDATE_DETAILS" ? "bg-danger/15 text-danger"
                              : "bg-warning/15 text-warning")}>
                              {REFUND_STATE_LABEL[r.refundState] || (r.status === "REFUNDED" ? "Completed" : "Pending")}
                            </span>
                          </div>
                          <p className="mt-1 eyebrow text-ink-4">
                            Session #{r.sessionId} · {fmtDate(r.createdAt)}
                            {r.reference ? ` · ref ${r.reference}` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-mono text-[15px] tabular-nums text-ink">{rupees(r.amountPaise)}</p>
                          {r.status === "REFUNDED"
                            ? <p className="eyebrow text-success">Completed {fmtDate(r.updatedAt)}</p>
                            : r.refundState === "PROCESSING"
                            // Recording a manual transfer now would refund twice —
                            // the provider still owns this one until it confirms.
                            ? <p className="eyebrow text-ink-4">Awaiting provider confirmation</p>
                            : (
                              <Button variant="outline" size="sm" className="mt-1" disabled={refundBusyId === r.paymentId} onClick={() => markRefunded(r)}>
                                {refundBusyId === r.paymentId ? "…" : "Mark refunded"}
                              </Button>
                            )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {/* ── DISPUTES ──────────────────────────────────────────────────── */}
        {section === "disputes" && (
          <>
            <h1 className="display mt-8 text-[30px]">Disputes</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Issues reported by developers and professionals. Review the evidence, then resolve or dismiss.</p>

            <div className="mt-8 flex flex-wrap gap-1.5">
              {DISPUTE_TABS.map((t) => (
                <button key={t.id} onClick={() => setDTab(t.id)}
                  className={cn("pill px-4 py-1.5 text-[12.5px] transition-colors",
                    dTab === t.id ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:text-ink")}>
                  {t.label}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {disputes === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {disputes !== null && disputes.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">No disputes here.</p>
                </div>
              )}
              {disputes !== null && disputes.length > 0 && (
                <ul className="space-y-3">
                  {disputes.map((d) => (
                    <li key={d.id} className="rounded-2xl border border-line bg-bg-elevated">
                      <div className="flex flex-wrap items-start gap-3 p-5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14.5px] font-medium text-ink">{d.raisedByName || "User"}</p>
                            {d.againstName && <><span className="eyebrow text-ink-4">vs</span><p className="text-[13.5px] text-ink-2">{d.againstName}</p></>}
                            <span className={cn("pill px-2 py-0.5 eyebrow", DISPUTE_TONE[d.status] || "bg-bg-tinted text-ink-3")}>{(d.status || "").toLowerCase().replace(/_/g, " ")}</span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[13px] text-ink-2">{d.reason}</p>
                          <p className="mt-1 eyebrow text-ink-4">{d.sessionId ? `Session #${d.sessionId} · ` : ""}{fmtDate(d.createdAt)}</p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => openDispute(d.id)}>
                          {dDetail?.id === d.id ? "Close" : "Review"}
                        </Button>
                      </div>

                      {dDetail?.id === d.id && (
                        <div className="border-t border-line px-5 py-4">
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Complaint</p>
                              <p className="text-[12.5px] text-ink-2">{dDetail.reason}</p>
                              <p className="mt-2 eyebrow text-ink-4">Raised by {dDetail.raisedByName}{dDetail.raisedByRole ? ` (${dDetail.raisedByRole.toLowerCase()})` : ""}</p>
                              {dDetail.resolution && <p className="mt-2 text-[12px] text-ink-2">Resolution: {dDetail.resolution}</p>}
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Session</p>
                              <p className="text-[12.5px] text-ink-2">{dDetail.sessionDomain || "—"} · {(dDetail.sessionStatus || "—").toLowerCase()}{dDetail.durationMin ? ` · ${dDetail.durationMin} min` : ""}</p>
                              <p className="text-[12.5px] text-ink-2">Scheduled {fmtDate(dDetail.scheduledAt)} {fmtTime(dDetail.scheduledAt)}</p>
                              <p className="mt-1 eyebrow text-ink-4">Payment: {dDetail.paymentStatus || "—"}</p>
                            </div>
                            <div>
                              <p className="eyebrow text-ink-3 mb-2">Attendance</p>
                              <p className="text-[12.5px] text-ink-2">Developer · {secsToMin(dDetail.devAttendanceSec)}</p>
                              <p className="text-[12.5px] text-ink-2">Professional · {secsToMin(dDetail.proAttendanceSec)}</p>
                            </div>
                          </div>
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                            {dDetail.status !== "UNDER_REVIEW" && dDetail.status !== "RESOLVED" && dDetail.status !== "DISMISSED" && (
                              <Button size="sm" variant="outline" disabled={dBusy} onClick={() => decideDispute(d.id, "REVIEW")}>Mark under review</Button>
                            )}
                            {dDetail.status !== "RESOLVED" && dDetail.status !== "DISMISSED" && (
                              <>
                                <Button size="sm" disabled={dBusy} onClick={() => decideDispute(d.id, "RESOLVE")}>Resolve</Button>
                                <Button size="sm" variant="ghost" className="!text-danger hover:!bg-danger/10" disabled={dBusy} onClick={() => decideDispute(d.id, "DISMISS")}>Dismiss</Button>
                              </>
                            )}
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

        {/* ── REPORTS (charts) ──────────────────────────────────────────── */}
        {section === "reports" && (
          <>
            <h1 className="display mt-8 text-[30px]">Reports</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">User growth, revenue, popular domains and session mix.</p>

            {reports === null ? (
              <div className="mt-8 rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <ChartCard title="User growth" sub="New signups per month">
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={(reports.userGrowth || []).map((p) => ({ label: monthLabel(p.label), value: p.value }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#9ca3af22" />
                      <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={28} />
                      <Tooltip />
                      <Line type="monotone" dataKey="value" name="Signups" stroke={CHART_COLORS[0]} strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Revenue" sub="Captured revenue per month (₹)">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={(reports.revenueByMonth || []).map((p) => ({ label: monthLabel(p.label), rupees: Math.round((p.value || 0) / 100) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#9ca3af22" />
                      <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                      <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} />
                      <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString()}`, "Revenue"]} />
                      <Bar dataKey="rupees" name="Revenue" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Top domains" sub="Most-booked session domains">
                  {(reports.topDomains || []).length === 0 ? (
                    <EmptyChart />
                  ) : (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart layout="vertical" data={(reports.topDomains || []).map((p) => ({ label: p.label, value: p.value }))} margin={{ left: 24 }}>
                        <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                        <YAxis type="category" dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} width={90} />
                        <Tooltip />
                        <Bar dataKey="value" name="Sessions" fill={CHART_COLORS[3]} radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </ChartCard>

                <ChartCard title="Session mix" sub="By type and status">
                  {((reports.sessionsByType || []).length + (reports.sessionsByStatus || []).length) === 0 ? (
                    <EmptyChart />
                  ) : (
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart>
                        <Tooltip />
                        <Pie data={(reports.sessionsByType || []).map((p) => ({ name: p.label, value: p.value }))} dataKey="value" nameKey="name" cx="30%" cy="50%" outerRadius={70} label>
                          {(reports.sessionsByType || []).map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                        </Pie>
                        <Pie data={(reports.sessionsByStatus || []).map((p) => ({ name: p.label, value: p.value }))} dataKey="value" nameKey="name" cx="72%" cy="50%" innerRadius={40} outerRadius={70} label>
                          {(reports.sessionsByStatus || []).map((_, i) => <Cell key={i} fill={CHART_COLORS[(i + 3) % CHART_COLORS.length]} />)}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </ChartCard>
              </div>
            )}
          </>
        )}
        {/* ── MODERATION ────────────────────────────────────────────────── */}
        {section === "moderation" && (
          <>
            <h1 className="display mt-8 text-[30px]">Moderation</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Reported posts and comments. Dismiss the report or remove the content.</p>

            <div className="mt-8">
              {mReports === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {mReports !== null && mReports.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">Nothing reported.</p>
                </div>
              )}
              {mReports !== null && mReports.length > 0 && (
                <ul className="space-y-3">
                  {mReports.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-line bg-bg-elevated p-5">
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="pill bg-bg-tinted px-2 py-0.5 eyebrow text-ink-2">{r.contentType}</span>
                            <span className={cn("pill px-2 py-0.5 eyebrow",
                              r.status === "OPEN" ? "bg-warning/15 text-warning"
                              : r.status === "ACTIONED" ? "bg-danger/15 text-danger" : "bg-bg-tinted text-ink-3")}>
                              {r.status.toLowerCase()}
                            </span>
                            {r.authorName && <span className="eyebrow text-ink-4">by {r.authorName}</span>}
                          </div>
                          <p className="mt-1 text-[13px] text-ink">{r.preview || "—"}</p>
                          <p className="mt-1 eyebrow text-ink-4">Reported by {r.reporterName || "a user"} · {fmtDate(r.createdAt)}</p>
                          <p className="mt-0.5 text-[12.5px] text-ink-2">“{r.reason}”</p>
                        </div>
                        {r.status === "OPEN" && (
                          <div className="flex shrink-0 items-center gap-2">
                            <Button variant="ghost" size="sm" disabled={mBusyId === r.id} onClick={() => dismissReport(r)}>Dismiss</Button>
                            <Button variant="ghost" size="sm" className="!text-danger hover:!bg-danger/10" disabled={mBusyId === r.id} onClick={() => removeContent(r)}>
                              {mBusyId === r.id ? "…" : `Remove ${r.contentType}`}
                            </Button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {/* ── ANNOUNCE (broadcast) ──────────────────────────────────────── */}
        {section === "broadcast" && (
          <>
            <h1 className="display mt-8 text-[30px]">Announce</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Send a platform-wide notification. Reaches every recipient's in-app inbox, and their email if you choose.</p>

            <div className="mt-8 max-w-[640px] space-y-4 rounded-2xl border border-line bg-bg-elevated p-6">
              <div>
                <label className="eyebrow text-ink-3">Title</label>
                <input value={bTitle} onChange={(e) => setBTitle(e.target.value)} maxLength={120}
                  placeholder="Scheduled maintenance tonight"
                  className="mt-1 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none" />
              </div>
              <div>
                <label className="eyebrow text-ink-3">Message</label>
                <textarea value={bBody} onChange={(e) => setBBody(e.target.value)} rows={5} maxLength={2000}
                  placeholder="We'll be down for ~15 minutes at 2am IST for an upgrade…"
                  className="mt-1 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none" />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="eyebrow text-ink-3">Audience</span>
                  <select value={bRole} onChange={(e) => setBRole(e.target.value)}
                    className="rounded-xl border border-line bg-bg px-3 py-2 text-[12.5px] text-ink focus:outline-none">
                    <option value="ALL">Everyone</option>
                    <option value="DEVELOPER">Developers</option>
                    <option value="PROFESSIONAL">Professionals</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-[13px] text-ink-2">
                  <input type="checkbox" checked={bEmail} onChange={(e) => setBEmail(e.target.checked)} className="h-4 w-4 accent-[var(--ink)]" />
                  Also send email
                </label>
              </div>
              <Button size="sm" disabled={bSending} onClick={sendBroadcast}>{bSending ? "Sending…" : "Send announcement"}</Button>
            </div>
          </>
        )}

        {/* ── AUDIT LOG ─────────────────────────────────────────────────── */}
        {section === "audit" && (
          <>
            <h1 className="display mt-8 text-[30px]">Audit log</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">Every critical admin action — approvals, settlements, refunds, suspensions. Append-only.</p>

            <div className="mt-8">
              {audit === null && (
                <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
              )}
              {audit !== null && audit.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                  <p className="text-[14px] text-ink-2">No admin actions recorded yet.</p>
                </div>
              )}
              {audit !== null && audit.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-line bg-bg-elevated">
                  <ul className="divide-y divide-line">
                    {audit.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                        <span className="pill bg-bg-tinted px-2 py-0.5 font-mono text-[11px] text-ink-2">{a.action}</span>
                        <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                          {a.targetType ? `${a.targetType}${a.targetId != null ? ` #${a.targetId}` : ""}` : "—"}
                          {a.detail ? <span className="text-ink-3"> · {a.detail}</span> : null}
                        </span>
                        <span className="eyebrow text-ink-4">{a.actorEmail || "system"}</span>
                        <span className="eyebrow text-ink-4">{fmtDate(a.createdAt)} {fmtTime(a.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </>
        )}

        {/* ── PLATFORM SETTINGS ─────────────────────────────────────────── */}
        {section === "settings" && (
          <>
            <h1 className="display mt-8 text-[30px]">Platform settings</h1>
            <p className="mt-1.5 text-[13.5px] text-ink-3">
              Operational parameters. A saved value overrides the built-in default and takes effect immediately — no redeploy.
            </p>

            {platformSettings === null ? (
              <div className="mt-8 rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[13.5px] text-ink-3">Loading…</div>
            ) : (
              <div className="mt-8 space-y-3">
                {platformSettings.map((s) => (
                  <div key={s.key} className="rounded-2xl border border-line bg-bg-elevated p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-[14px] font-medium text-ink">{s.label}</p>
                          {s.overridden && <span className="pill bg-brand-violet/15 px-2 py-0.5 eyebrow text-brand-violet">custom</span>}
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-ink-3">{s.description}</p>
                        <p className="mt-0.5 eyebrow text-ink-4">Default: {s.defaultValue}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          value={settingDraft[s.key] ?? ""}
                          onChange={(e) => setSettingDraft((d) => ({ ...d, [s.key]: e.target.value }))}
                          inputMode={s.type === "int" || s.type === "decimal" ? "decimal" : "text"}
                          className="w-56 rounded-xl border border-line bg-bg px-3 py-2 text-[13px] text-ink focus:border-line-strong focus:outline-none"
                          aria-label={s.label}
                        />
                        <Button size="sm" disabled={settingBusy === s.key || settingDraft[s.key] === s.value} onClick={() => saveSetting(s.key)}>
                          {settingBusy === s.key ? "…" : "Save"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <CatalogManager
                title="Skills"
                sub="Suggestion chips shown during onboarding."
                items={catSkills}
                value={newSkill}
                onChange={setNewSkill}
                onAdd={() => addCatalog("skills", newSkill, setNewSkill)}
                onDelete={(id) => deleteCatalog("skills", id)}
              />
              <CatalogManager
                title="Interview domains"
                sub="Bookable focus areas / interview categories."
                items={catDomains}
                value={newDomain}
                onChange={setNewDomain}
                onAdd={() => addCatalog("domains", newDomain, setNewDomain)}
                onDelete={(id) => deleteCatalog("domains", id)}
              />
            </div>
          </>
        )}
      </main>

      {payingSettlement && (
        <MarkPaidDialog
          settlement={payingSettlement}
          busy={detailBusy}
          onClose={() => setPayingSettlement(null)}
          onConfirm={async (body) => {
            await settlementAction(payingSettlement.id, "mark-paid", body);
            setPayingSettlement(null);
          }}
        />
      )}
    </div>
  );
};

/**
 * Records a payout the admin already transferred by hand. Both the reference and
 * the rail are required — a UTR with no method can't be reconciled against a
 * statement, and this is the only place either gets captured.
 */
const MarkPaidDialog = ({ settlement: s, busy, onClose, onConfirm }) => {
  const [methods, setMethods] = useState([]);
  const [payoutMethod, setPayoutMethod] = useState("");
  const [utr, setUtr] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    api.get("/api/admin/settlements/payout-methods")
      .then((m) => { setMethods(m); setPayoutMethod((v) => v || m[0]?.code || ""); })
      .catch(() => setMethods([]));
  }, []);

  const canConfirm = utr.trim() && payoutMethod;

  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <div className="w-full max-w-[460px] rounded-2xl border border-line bg-bg-elevated p-5" onClick={(e) => e.stopPropagation()}>
        <p className="display text-[18px]">Mark payout as paid</p>
        <p className="mt-2 text-[13px] text-ink-3">
          Confirm you have already transferred this amount. This is recorded against the
          settlement and audited.
        </p>

        <div className="mt-4 rounded-lg border border-line bg-bg-tinted/50 p-3 text-[13px]">
          <div className="flex items-center justify-between gap-4 border-b border-line/50 py-1.5">
            <span className="text-ink-3">Professional</span><span className="text-ink">{s.professionalName || "—"}</span>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-line/50 py-1.5">
            <span className="text-ink-3">Net payout</span><span className="font-mono text-ink">{rupees(s.netPaise)}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-1.5">
            <span className="text-ink-3">Session</span><span className="text-ink">#{s.sessionId}</span>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="eyebrow text-ink-4">Payment method</label>
            <select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-line bg-bg px-2 text-[13px] focus:border-line-strong">
              {methods.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <label className="eyebrow text-ink-4">Transaction reference / UTR</label>
            <input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="e.g. 401234567890"
              className="mt-1 h-9 w-full rounded-lg border border-line bg-bg px-3 text-[13px] focus:border-line-strong" />
          </div>
        </div>
        <div className="mt-3">
          <label className="eyebrow text-ink-4">Notes (optional)</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-[13px] focus:border-line-strong" />
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={busy || !canConfirm}
            onClick={() => onConfirm({ utr: utr.trim(), payoutMethod, note: note.trim() || undefined })}>
            {busy ? "Saving…" : "Mark as paid"}
          </Button>
        </div>
      </div>
    </div>
  );
};

const CatalogManager = ({ title, sub, items, value, onChange, onAdd, onDelete }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-5">
    <p className="text-[14px] font-medium text-ink">{title}</p>
    {sub && <p className="mt-0.5 eyebrow text-ink-4">{sub}</p>}
    <div className="mt-3 flex items-center gap-2">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onAdd(); } }}
        placeholder={`Add a ${title.toLowerCase().replace(/s$/, "")}…`}
        className="flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
      />
      <Button size="sm" onClick={onAdd} disabled={!value.trim()}>Add</Button>
    </div>
    <div className="mt-3 flex max-h-64 flex-wrap gap-2 overflow-y-auto">
      {items === null && <p className="text-[12.5px] text-ink-3">Loading…</p>}
      {items !== null && items.length === 0 && <p className="text-[12.5px] text-ink-3">Nothing yet.</p>}
      {(items || []).map((it) => (
        <span key={it.id} className="pill inline-flex items-center gap-1.5 border border-line bg-bg px-2.5 py-1 text-[12px] text-ink-2">
          {it.name}
          <button onClick={() => onDelete(it.id)} className="text-ink-4 hover:text-danger" aria-label={`Remove ${it.name}`}>✕</button>
        </span>
      ))}
    </div>
  </div>
);

const ChartCard = ({ title, sub, children }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-4">
    <p className="text-[14px] font-medium text-ink">{title}</p>
    {sub && <p className="mt-0.5 eyebrow text-ink-4">{sub}</p>}
    <div className="mt-3">{children}</div>
  </div>
);

const EmptyChart = () => (
  <div className="flex h-[240px] items-center justify-center text-[13px] text-ink-3">No data yet.</div>
);

const FinCard = ({ label, value, sub, tone }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-4">
    <p className="eyebrow text-ink-3">{label}</p>
    <p className={cn("mt-1.5 display text-[22px] leading-none tabular-nums", tone || "text-ink")}>{value}</p>
    {sub && <p className="mt-1 text-[11.5px] text-ink-4">{sub}</p>}
  </div>
);
