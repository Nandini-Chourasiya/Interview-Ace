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

  const [summary, setSummary] = useState(null);   // EarningsDto
  const [txns, setTxns] = useState([]);           // EarningTxnDto[]
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      api.get("/api/payments/earnings").catch(() => null),
      api.get("/api/payments/earnings/transactions?size=100").catch(() => ({ content: [] })),
    ]).then(([sum, tx]) => {
      if (cancelled) return;
      setSummary(sum);
      setTxns(tx?.content || []);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  // Filter transactions by selected period
  const filtered = useMemo(() => {
    const start = periodStart(period);
    return txns.filter((t) => !t.date || new Date(t.date) >= start);
  }, [txns, period]);

  const totalGross = filtered.reduce((s, t) => s + paiseToRupees(t.amountPaise), 0);
  const paid = filtered.filter((t) => t.status === "paid").reduce((s, t) => s + paiseToRupees(t.amountPaise), 0);
  const pending = filtered.filter((t) => t.status === "pending").reduce((s, t) => s + paiseToRupees(t.amountPaise), 0);
  const sessionCount = filtered.length;
  const avgPerSession = sessionCount ? Math.round(totalGross / sessionCount) : 0;
  const totalMinutes = filtered.reduce((s, t) => s + (t.durationMin || 0), 0);
  const hoursWorked = (totalMinutes / 60).toFixed(1);

  // Build a sparkline from the last ~12 transactions (oldest→newest cumulative)
  const spark = useMemo(() => {
    if (filtered.length === 0) return [0, 0];
    const sorted = [...filtered].sort((a, b) => new Date(a.date) - new Date(b.date));
    let run = 0;
    return sorted.slice(-12).map((t) => (run += paiseToRupees(t.amountPaise)));
  }, [filtered]);

  const upi = authUser?.professional?.upiId || authUser?.professional?.razorpayAccountId || "Add a payout method in Settings";

  const exportCsv = () => {
    if (filtered.length === 0) { toast.info("No transactions to export."); return; }
    const header = ["Date", "Developer", "Domain", "Duration (min)", "Amount (₹)", "Status"];
    const rows = filtered.map((t) => [
      fmtDate(t.date), t.developerName, t.domain, t.durationMin ?? "",
      paiseToRupees(t.amountPaise), t.status,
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
    <AppShell role="professional" title="Earnings" subtitle="Razorpay handles payouts. We don't take a cut.">
      {/* Period filter */}
      <div className="mb-6 flex items-center gap-1">
        {PERIODS.map((p) => (
          <button key={p} onClick={() => setPeriod(p)} className={cn("eyebrow rounded-full px-3 py-1.5 transition-colors", period === p ? "bg-bg-tinted text-ink" : "text-ink-3 hover:text-ink")}>{p}</button>
        ))}
      </div>

      {/* Stat cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="lg:col-span-2 rounded-3xl border border-line bg-ink p-7 text-bg">
          <p className="eyebrow opacity-60">Total earned · {period}</p>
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
        <Mini label="Avg / session" value={`₹${avgPerSession.toLocaleString()}`} sub="gross per booking" />
        <Mini label="Hours worked" value={hoursWorked} sub={`${sessionCount} sessions`} />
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
            <li className="grid grid-cols-[80px_1fr_120px_80px_80px] items-center gap-4 px-5 py-3">
              <span className="eyebrow text-ink-3">Date</span>
              <span className="eyebrow text-ink-3">Developer · Domain</span>
              <span className="eyebrow text-ink-3 hidden lg:block">Duration</span>
              <span className="eyebrow text-ink-3 text-right">Amount</span>
              <span className="eyebrow text-ink-3 text-right">Status</span>
            </li>
            {filtered.map((t) => (
              <li key={t.paymentId} className="grid grid-cols-[80px_1fr_120px_80px_80px] items-center gap-4 px-5 py-4 hover:bg-bg-tinted/40 transition-colors">
                <span className="text-[12.5px] text-ink-3">{fmtDate(t.date)}</span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] text-ink">{t.developerName}</p>
                  <p className="truncate eyebrow text-ink-4">{t.domain}</p>
                </div>
                <span className="hidden lg:block text-[12.5px] text-ink-2">{t.durationMin ? `${t.durationMin} min` : "—"}</span>
                <span className="font-mono text-[13px] text-ink text-right tabular-nums">₹{paiseToRupees(t.amountPaise).toLocaleString()}</span>
                <span className={cn("text-right eyebrow", t.status === "paid" ? "text-success" : "text-warning")}>
                  {t.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Payout method */}
      <section className="mt-12">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="eyebrow text-ink-3">Razorpay payouts</p>
            <h3 className="display text-[22px] mt-1">Settlement</h3>
          </div>
          <MetaTag>UPI · {upi}</MetaTag>
        </div>
        <div className="rounded-2xl border border-line bg-bg-elevated p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[13.5px] text-ink">Next payout</p>
              <p className="mt-1 eyebrow text-ink-4">Razorpay settles to your UPI every Monday</p>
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
