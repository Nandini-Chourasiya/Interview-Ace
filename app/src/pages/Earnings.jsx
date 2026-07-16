import { useState, useEffect, useMemo } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { Sparkline } from "@/components/ui/Sparkline";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "@/components/ui/Toast";

const PERIODS = ["This week", "This month", "Last 3 months", "All time"];

// Settlement status → short display label
const SETTLEMENT_LABEL = {
  PENDING_ADMIN_APPROVAL: "pending",
  APPROVED: "approved",
  ON_HOLD: "on hold",
  PAID: "paid",
  NOT_ELIGIBLE: "not eligible",
  FAILED: "rejected",
};

const paiseToRupees = (p) => Math.round((p || 0) / 100);

const fmtDate = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const periodStart = (period) => {
  const now = new Date();
  if (period === "This week") {
    const d = new Date(now); d.setDate(now.getDate() - 7); return d;
  }
  if (period === "This month") {
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }
  if (period === "Last 3 months") {
    const d = new Date(now); d.setMonth(now.getMonth() - 3); return d;
  }
  return new Date(0); // All time
};

export const Earnings = () => {
  const [period, setPeriod] = useState("This month");
  const { user: authUser } = useAuth();

  const [summary, setSummary] = useState(null);   // EarningsDto (settlement-derived)
  const [txns, setTxns] = useState([]);           // SettlementDto[] mapped to rows
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get("/api/payments/earnings").catch(() => null),
      api.get("/api/settlements/mine").catch(() => []),
    ]).then(([sum, settlements]) => {
      if (cancelled) return;
      setSummary(sum);
      // Settlement rows: earnings exist only after the session completed with
      // verified attendance; "paid" means the admin recorded the transfer (UTR).
      setTxns((settlements || []).map((s) => ({
        id: s.id,
        date: s.createdAt,
        developerName: s.developerName,
        domain: s.domain || "Session",
        durationMin: s.durationMin,
        grossPaise: s.grossPaise,
        commissionPaise: s.commissionPaise,
        netPaise: s.netPaise,
        status: SETTLEMENT_LABEL[s.status] || s.status.toLowerCase(),
        rawStatus: s.status,
        utr: s.utr,
        paidAt: s.paidAt,
      })));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  // Filter settlements by selected period
  const filtered = useMemo(() => {
    const start = periodStart(period);
    return txns.filter((t) => !t.date || new Date(t.date) >= start);
  }, [txns, period]);

  const EARNED = ["PENDING_ADMIN_APPROVAL", "APPROVED", "ON_HOLD", "PAID"];
  const earnedRows = filtered.filter((t) => EARNED.includes(t.rawStatus));
  const totalGross = earnedRows.reduce((s, t) => s + paiseToRupees(t.netPaise), 0); // net — after commission
  const commissionTotal = earnedRows.reduce((s, t) => s + paiseToRupees(t.commissionPaise), 0);
  const paid = filtered.filter((t) => t.rawStatus === "PAID").reduce((s, t) => s + paiseToRupees(t.netPaise), 0);
  const pending = filtered.filter((t) => ["PENDING_ADMIN_APPROVAL", "APPROVED", "ON_HOLD"].includes(t.rawStatus))
    .reduce((s, t) => s + paiseToRupees(t.netPaise), 0);
  const sessionCount = earnedRows.length;
  const avgPerSession = sessionCount ? Math.round(totalGross / sessionCount) : 0;
  const totalMinutes = filtered.reduce((s, t) => s + (t.durationMin || 0), 0);
  const hoursWorked = (totalMinutes / 60).toFixed(1);

  // Build a sparkline from the last ~12 settlements (oldest→newest cumulative net)
  const spark = useMemo(() => {
    if (earnedRows.length === 0) return [0, 0];
    const sorted = [...earnedRows].sort((a, b) => new Date(a.date) - new Date(b.date));
    let run = 0;
    return sorted.slice(-12).map((t) => (run += paiseToRupees(t.netPaise)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered]);

  const pro = authUser?.professional;
  const payoutLabel = pro?.preferredPayoutMethod === "BANK" && pro?.bankAccountNumber
    ? `Bank ••••${pro.bankAccountNumber.slice(-4)}`
    : (pro?.upiId ? `UPI · ${pro.upiId}` : "Add a payout method in Settings");

  const exportCsv = () => {
    if (filtered.length === 0) { toast.info("No settlements to export."); return; }
    const header = ["Date", "Developer", "Domain", "Duration (min)", "Gross (₹)", "Commission (₹)", "Net (₹)", "Status", "UTR", "Paid at"];
    const rows = filtered.map((t) => [
      fmtDate(t.date), t.developerName, t.domain, t.durationMin ?? "",
      paiseToRupees(t.grossPaise), paiseToRupees(t.commissionPaise), paiseToRupees(t.netPaise),
      t.status, t.utr || "", t.paidAt ? fmtDate(t.paidAt) : "",
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `interviewace-earnings-${period.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Earnings exported.");
  };

  return (
    <AppShell role="professional" title="Earnings" subtitle="Settlements are verified after each session and paid out manually.">
      {/* Period filter */}
      <div className="mb-6 flex items-center gap-1">
        {PERIODS.map((p) => (
          <button key={p} onClick={() => setPeriod(p)} className={cn("eyebrow rounded-full px-3 py-1.5 transition-colors", period === p ? "bg-bg-tinted text-ink" : "text-ink-3 hover:text-ink")}>{p}</button>
        ))}
      </div>

      {/* Stat cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="lg:col-span-2 rounded-3xl border border-line bg-ink p-7 text-bg">
          <p className="eyebrow opacity-60">Net earned · {period}</p>
          <p className="display-xl mt-3 text-[44px] leading-none tabular-nums">₹{totalGross.toLocaleString()}</p>
          {summary && summary.lastMonthPaise > 0 && (
            <p className="mt-2 eyebrow text-success">
              {summary.thisMonthPaise >= summary.lastMonthPaise ? "↑" : "↓"}{" "}
              {Math.abs(Math.round(((summary.thisMonthPaise - summary.lastMonthPaise) / summary.lastMonthPaise) * 100))}% vs last month
            </p>
          )}
          <div className="mt-5"><Sparkline data={spark} color="var(--color-brand-lime)" width={240} height={48} /></div>
        </div>
        <Stat label="Paid out" value={`₹${paid.toLocaleString()}`} accent="text-success" />
        <Stat label="Pending" value={`₹${pending.toLocaleString()}`} accent="text-warning" />
      </section>

      {/* Quick metrics */}
      <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Mini label="Sessions" value={String(sessionCount)} sub={`in ${period.toLowerCase()}`} />
        <Mini label="Avg / session" value={`₹${avgPerSession.toLocaleString()}`} sub="net per booking" />
        <Mini label="Platform commission" value={`₹${commissionTotal.toLocaleString()}`} sub={summary?.grossPaise ? `of ₹${paiseToRupees(summary.grossPaise).toLocaleString()} gross` : "deducted before payout"} />
        <Mini label="Lifetime sessions" value={summary ? String(summary.totalSessions ?? 0) : "0"} sub="all time" />
      </section>

      {/* Transactions */}
      <section className="mt-12">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="eyebrow text-ink-3">Sessions</p>
            <h3 className="display text-[22px] mt-1">Recent earnings</h3>
          </div>
          <Button variant="outline" size="sm" onClick={exportCsv}>Export CSV</Button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[14px] text-ink-3">Loading earnings…</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-10 text-center">
            <p className="text-[14px] text-ink-2">No earnings yet for {period.toLowerCase()}.</p>
            <p className="mt-1 eyebrow text-ink-4">Completed paid sessions will appear here.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg-elevated">
            <li className="grid grid-cols-[80px_1fr_80px_80px_100px] items-center gap-4 px-5 py-3">
              <span className="eyebrow text-ink-3">Date</span>
              <span className="eyebrow text-ink-3">Developer · Domain</span>
              <span className="eyebrow text-ink-3 text-right hidden lg:block">Gross</span>
              <span className="eyebrow text-ink-3 text-right">Net</span>
              <span className="eyebrow text-ink-3 text-right">Status</span>
            </li>
            {filtered.map((t) => (
              <li key={t.id} className="grid grid-cols-[80px_1fr_80px_80px_100px] items-center gap-4 px-5 py-4 hover:bg-bg-tinted/40 transition-colors">
                <span className="text-[12.5px] text-ink-3">{fmtDate(t.date)}</span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] text-ink">{t.developerName}</p>
                  <p className="truncate eyebrow text-ink-4">{t.domain}{t.durationMin ? ` · ${t.durationMin} min` : ""}</p>
                </div>
                <span className="hidden lg:block font-mono text-[12px] text-ink-3 text-right tabular-nums">₹{paiseToRupees(t.grossPaise).toLocaleString()}</span>
                <span className="font-mono text-[13px] text-ink text-right tabular-nums">₹{paiseToRupees(t.netPaise).toLocaleString()}</span>
                <div className="text-right">
                  <span className={cn("eyebrow",
                    t.rawStatus === "PAID" ? "text-success"
                    : t.rawStatus === "ON_HOLD" ? "text-danger"
                    : ["NOT_ELIGIBLE", "FAILED"].includes(t.rawStatus) ? "text-ink-4"
                    : "text-warning")}>
                    {t.status}
                  </span>
                  {t.utr && <p className="eyebrow text-ink-4 text-[9px] truncate" title={`UTR ${t.utr}`}>UTR {t.utr}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Payout method */}
      <section className="mt-12">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="eyebrow text-ink-3">Payouts</p>
            <h3 className="display text-[22px] mt-1">Settlement</h3>
          </div>
          <MetaTag>{payoutLabel}</MetaTag>
        </div>
        <div className="rounded-2xl border border-line bg-bg-elevated p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[13.5px] text-ink">Pending payout</p>
              <p className="mt-1 eyebrow text-ink-4">
                {pro?.payoutVerified
                  ? "Transferred to your verified payout method after admin approval"
                  : "Add & verify a payout method in Settings to receive transfers"}
              </p>
            </div>
            <p className="font-mono text-[16px] text-ink tabular-nums">₹{pending.toLocaleString()}</p>
            <MetaTag className={pending > 0 ? "text-warning" : "text-ink-4"}>
              {pending > 0 ? "pending settlement" : "all settled"}
            </MetaTag>
          </div>
        </div>
      </section>
    </AppShell>
  );
};

const Stat = ({ label, value, accent }) => (
  <div className="rounded-3xl border border-line bg-bg-elevated p-5">
    <p className={cn("display text-[28px] leading-none tabular-nums", accent || "text-ink")}>{value}</p>
    <p className="mt-2 eyebrow text-ink-3">{label}</p>
  </div>
);

const Mini = ({ label, value, sub }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-4">
    <p className="eyebrow text-ink-3">{label}</p>
    <p className="mt-1.5 display text-[22px] leading-none">{value}</p>
    <p className="mt-1 text-[11.5px] text-ink-4">{sub}</p>
  </div>
);
