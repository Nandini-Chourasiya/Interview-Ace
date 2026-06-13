import { useState, useEffect, useRef } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; // index 0..6
const HOURS = ["09", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20"];

// Key helpers — slots map keyed by "dayIdx-hour"
const keyFor = (dayIdx, hour) => `${dayIdx}-${hour}`;

export const Schedule = () => {
  const [slots, setSlots] = useState({});       // { "0-09": "available" | "booked" }
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [paint, setPaint] = useState(null);      // paint mode while dragging
  const lastSavedRef = useRef({});

  // Load real availability from backend
  useEffect(() => {
    let cancelled = false;
    api.get("/api/me/availability")
      .then((res) => {
        if (cancelled) return;
        const map = {};
        (res.slots || []).forEach((s) => {
          // backend hours are 0-23 ints; our grid covers 9-20
          const hh = String(s.hour).padStart(2, "0");
          map[keyFor(s.day, hh)] = s.status.toLowerCase();
        });
        setSlots(map);
        lastSavedRef.current = map;
        setLoading(false);
      })
      .catch(() => { setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // Toggle a cell: empty → available → empty. Booked cells are locked.
  const cycle = (k) => {
    setSlots((s) => {
      if (s[k] === "booked") return s; // can't edit a sold slot
      const out = { ...s };
      if (!s[k]) out[k] = "available";
      else delete out[k];
      return out;
    });
    setDirty(true);
  };

  const total = Object.values(slots).filter((v) => v === "available").length;
  const booked = Object.values(slots).filter((v) => v === "booked").length;

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        slots: Object.entries(slots)
          .filter(([, v]) => v === "available")
          .map(([k]) => {
            const [day, hour] = k.split("-");
            return { day: Number(day), hour: Number(hour), status: "AVAILABLE" };
          }),
      };
      const res = await api.put("/api/me/availability", payload);
      // Rebuild from server response (keeps booked slots authoritative)
      const map = {};
      (res.slots || []).forEach((s) => {
        const hh = String(s.hour).padStart(2, "0");
        map[keyFor(s.day, hh)] = s.status.toLowerCase();
      });
      setSlots(map);
      lastSavedRef.current = map;
      setDirty(false);
      toast.success("Schedule saved.");
    } catch (e) {
      toast.error(`Couldn't save: ${e.message || "try again"}`);
    } finally {
      setSaving(false);
    }
  };

  // "Copy last week" — in a weekly-recurring model this fills weekdays with a
  // sensible default block (10:00–13:00 + 16:00–19:00, Mon–Fri), preserving booked.
  const copyLastWeek = () => {
    setSlots((s) => {
      const out = { ...s };
      for (let d = 0; d < 5; d++) {
        ["10", "11", "12", "16", "17", "18"].forEach((h) => {
          const k = keyFor(d, h);
          if (out[k] !== "booked") out[k] = "available";
        });
      }
      return out;
    });
    setDirty(true);
    toast.info("Filled a typical week. Review, then Save schedule.");
  };

  const clearAll = () => {
    setSlots((s) => {
      const out = {};
      // keep booked only
      Object.entries(s).forEach(([k, v]) => { if (v === "booked") out[k] = v; });
      return out;
    });
    setDirty(true);
  };

  return (
    <AppShell role="professional" title="Schedule" subtitle="Set the hours you're open. Developers can only book inside these.">
      <div className="mb-6 grid grid-cols-3 gap-3 lg:max-w-[560px]">
        <Stat label="Hours open / wk" value={total} />
        <Stat label="Booked" value={booked} accent="text-success" />
        <Stat label="Free" value={Math.max(0, total - booked)} accent="text-ink-3" />
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[13.5px] text-ink-2">
          <Legend color="var(--color-brand-emerald)" label="Available" />
          <Legend color="var(--ink)" label="Booked" />
          <Legend color="var(--line)" label="Closed" outline />
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={clearAll} disabled={loading || saving}>Clear</Button>
          <Button variant="outline" size="sm" onClick={copyLastWeek} disabled={loading || saving}>Fill typical week</Button>
          <Button size="sm" onClick={save} disabled={loading || saving || !dirty}>
            {saving ? "Saving…" : dirty ? "Save schedule" : "Saved ✓"}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center text-[14px] text-ink-3">Loading your schedule…</div>
      ) : (
        <div
          className="overflow-x-auto rounded-2xl border border-line bg-bg-elevated p-4 select-none"
          onMouseLeave={() => setPaint(null)}
        >
          <table className="w-full min-w-[640px] border-separate" style={{ borderSpacing: "4px" }}>
            <thead>
              <tr>
                <th></th>
                {DAYS.map((d) => (
                  <th key={d} className="eyebrow text-ink-3 pb-2">{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HOURS.map((h) => (
                <tr key={h}>
                  <td className="pr-2 text-right font-mono text-[11px] text-ink-4">{h}:00</td>
                  {DAYS.map((d, di) => {
                    const k = keyFor(di, h);
                    const v = slots[k];
                    return (
                      <td key={k}>
                        <button
                          onMouseDown={() => { if (v !== "booked") { cycle(k); setPaint(!v ? "on" : "off"); } }}
                          onMouseEnter={() => {
                            if (!paint || v === "booked") return;
                            setSlots((s) => {
                              const out = { ...s };
                              if (paint === "on") out[k] = "available";
                              else delete out[k];
                              return out;
                            });
                            setDirty(true);
                          }}
                          onMouseUp={() => setPaint(null)}
                          className={cn(
                            "h-7 w-full rounded-md border transition-colors",
                            v === "available" && "bg-brand-emerald/30 border-brand-emerald",
                            v === "booked" && "bg-ink border-ink cursor-not-allowed",
                            !v && "border-line hover:border-line-strong"
                          )}
                          title={v === "booked" ? "Booked — locked" : v === "available" ? "Available — click to close" : "Closed — click to open"}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-bg-elevated p-5">
          <p className="eyebrow text-ink-3">Timezone</p>
          <p className="mt-2 display text-[18px]">Asia/Calcutta (IST)</p>
          <p className="mt-1 text-[12.5px] text-ink-3">Developers see your slots in their local time automatically.</p>
        </div>
        <div className="rounded-2xl border border-line bg-bg-elevated p-5">
          <p className="eyebrow text-ink-3">How it works</p>
          <p className="mt-2 text-[13px] leading-[1.5] text-ink-2">Green cells are bookable hours that repeat every week. Booked sessions appear in black and can't be edited here — manage them from My Sessions.</p>
        </div>
      </div>
    </AppShell>
  );
};

const Stat = ({ label, value, accent }) => (
  <div className="rounded-2xl border border-line bg-bg-elevated p-4">
    <p className={cn("display text-[28px] leading-none", accent || "text-ink")}>{value}</p>
    <p className="mt-1.5 eyebrow text-ink-3">{label}</p>
  </div>
);

const Legend = ({ color, label, outline }) => (
  <span className="inline-flex items-center gap-1.5 eyebrow">
    <span className={cn("h-2.5 w-2.5 rounded", outline && "border border-line")} style={{ background: outline ? "transparent" : color }} />
    {label}
  </span>
);
