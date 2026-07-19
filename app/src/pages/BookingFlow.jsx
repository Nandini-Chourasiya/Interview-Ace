import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { Avatar } from "@/components/ui/Avatar";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  BOOKING_WINDOW_DAYS, SLOT_MIN_GAP_MS, bookingMinInput, bookingMaxInput,
  slotProblem, fmtDateLong, fmtTime12,
} from "@/lib/datetime";

const DURATIONS = [
  { label: "30 min", min: 30 },
  { label: "45 min", min: 45 },
  { label: "60 min", min: 60 },
];

// Fallback focus areas — used only when the professional's profile carries no
// onboarded domains (e.g. an account created before domains were persisted).
const FALLBACK_DOMAINS = ["System Design", "DSA", "Frontend", "Backend", "ML", "Behavioral", "Mobile", "Product"];

const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

export const BookingFlow = () => {
  const { proId } = useParams();
  const navigate = useNavigate();

  const [professional, setProfessional] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [step, setStep] = useState("form"); // form -> sent
  const [domain, setDomain] = useState("");
  const [durationMin, setDurationMin] = useState(45);
  const [message, setMessage] = useState("");
  const [slots, setSlots] = useState(["", "", ""]); // developer's preferred times
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [request, setRequest] = useState(null);

  // Load professional details
  useEffect(() => {
    let cancelled = false;
    api.get(`/api/professionals/${proId}`)
      .then((res) => {
        if (cancelled) return;
        setProfessional(res);
        // Default the domain to the pro's primary domain
        if (res.domain) setDomain(res.domain);
      })
      .catch(() => { if (!cancelled) setLoadError("Couldn't load this professional."); });
    return () => { cancelled = true; };
  }, [proId]);

  // Rate always comes from the professional's own profile (what they entered
  // at onboarding) — never a hardcoded figure.
  const rateRupees = professional?.hourlyRatePaise ? Math.round(professional.hourlyRatePaise / 100) : 0;
  const price = Math.ceil((durationMin / 60) * rateRupees);

  // Focus areas are exactly what the professional selected at onboarding.
  // Falls back to their primary domain (older accounts / stale API), then to
  // the generic list so the form never renders without options.
  const focusAreas = professional?.domains?.length
    ? professional.domains
    : professional?.domain
      ? [professional.domain]
      : FALLBACK_DOMAINS;

  const submit = async () => {
    setError(null);
    if (!domain) { setError("Please pick a focus area."); return; }
    // Every filled slot must be a real date inside the booking window —
    // silently dropping a bad one is how corrupted years reached the pro.
    for (let i = 0; i < slots.length; i++) {
      if (!slots[i]) continue;
      const problem = slotProblem(slots[i]);
      if (problem) {
        setError(`Time ${i + 1} ${problem}. Pick a time at least 1 hour from now, within the next ${BOOKING_WINDOW_DAYS} days.`);
        return;
      }
    }
    // Times must all be different, and at least 5 minutes apart — reject
    // explicitly instead of silently collapsing duplicates.
    const filled = slots
      .map((s, i) => ({ input: i + 1, ms: s ? new Date(s).getTime() : null }))
      .filter((s) => s.ms != null)
      .sort((a, b) => a.ms - b.ms);
    for (let i = 1; i < filled.length; i++) {
      const gap = filled[i].ms - filled[i - 1].ms;
      if (gap === 0) {
        setError(`Times ${filled[i - 1].input} and ${filled[i].input} are the same — each proposed time must be different.`);
        return;
      }
      if (gap < SLOT_MIN_GAP_MS) {
        setError(`Times ${filled[i - 1].input} and ${filled[i].input} are too close — proposed times must be at least 5 minutes apart.`);
        return;
      }
    }
    const proposedSlots = slots.filter(Boolean).map((s) => new Date(s).toISOString());
    if (proposedSlots.length === 0) { setError("Propose at least one time that works for you."); return; }
    setSubmitting(true);
    try {
      const res = await api.post("/api/sessions/requests", {
        professionalId: Number(proId),
        domain,
        durationMin,
        proposedSlots,
        message: message.trim() || `Hi ${professional.name}, I'd like to book a ${durationMin}-min ${domain} mock.`,
      });
      setRequest(res);
      setStep("sent");
    } catch (e) {
      const msg = e instanceof ApiError
        ? (e.status === 403 ? "Only developer accounts can book professionals." : e.message)
        : "Couldn't send the request. Please try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Loading / error ──────────────────────────────────────────────────────
  if (loadError) {
    return (
      <AppShell role="developer" title="Book a session">
        <div className="rounded-2xl border border-dashed border-line p-10 text-center">
          <p className="text-[14px] text-ink-2">{loadError}</p>
          <Link to="/professionals"><Button size="sm" className="mt-3">Back to professionals</Button></Link>
        </div>
      </AppShell>
    );
  }
  if (!professional) {
    return (
      <AppShell role="developer" title="Book a session" subtitle="Loading…">
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink" />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell role="developer" title="Book a session" subtitle={`with ${professional.name}`}>
      <div className="mx-auto max-w-2xl">

        {/* ── Professional summary ─────────────────────────────────────────── */}
        <div className="rounded-2xl border border-line bg-bg-elevated p-5 mb-8">
          <div className="flex items-center gap-4">
            <Avatar initials={initialsOf(professional.name)} color="#d6f33d" size="lg" src={professional.avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-medium text-ink">{professional.name}</p>
              <p className="text-[13px] text-ink-3">{professional.headline || "Professional"}</p>
              <p className="mt-1 text-[12.5px] text-ink-2">
                ⭐ {professional.rating || 0} ({professional.reviewCount || 0}) · {professional.experienceYears || 0}+ yrs
                {professional.company ? ` · ${professional.company}` : ""}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="display text-[20px] leading-none">₹{rateRupees.toLocaleString()}</p>
              <p className="eyebrow text-ink-4 mt-1">/ hr</p>
            </div>
          </div>
        </div>

        {step === "form" && (
          <div className="space-y-7">
            {/* Focus area */}
            <div>
              <p className="eyebrow text-ink-3 mb-3">Focus area <span className="text-danger">*</span></p>
              <div className="flex flex-wrap gap-2">
                {focusAreas.map((d) => (
                  <button
                    key={d}
                    onClick={() => { setDomain(d); if (error) setError(null); }}
                    className={cn(
                      "pill border px-4 py-2 text-[13px] transition-all min-h-[40px]",
                      domain === d ? "border-ink bg-ink text-bg" : "border-line text-ink-2 hover:border-line-strong"
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Duration */}
            <div>
              <p className="eyebrow text-ink-3 mb-3">Duration</p>
              <div className="grid grid-cols-3 gap-3">
                {DURATIONS.map((d) => (
                  <button
                    key={d.min}
                    onClick={() => setDurationMin(d.min)}
                    className={cn(
                      "rounded-xl border-2 p-4 text-center font-medium transition-all",
                      durationMin === d.min ? "border-ink bg-ink/5 text-ink" : "border-line text-ink-2 hover:border-line-strong"
                    )}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Message */}
            <div>
              <p className="eyebrow text-ink-3 mb-3">Message (optional)</p>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={`What do you want to focus on? e.g. "Preparing for a ${professional.company || "FAANG"} loop, want a hard system design round."`}
                maxLength={1000}
                className="w-full resize-none rounded-xl border border-line bg-bg-elevated p-3 text-[14px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
              />
            </div>

            {/* Preferred times */}
            <div>
              <p className="eyebrow text-ink-3 mb-1">Propose times <span className="text-danger">*</span></p>
              <p className="text-[12.5px] text-ink-4 mb-3">
                Offer up to 3 different times within the next {BOOKING_WINDOW_DAYS} days — each at
                least 1 hour from now and 5 minutes apart. The pro confirms one.
              </p>
              <div className="space-y-3">
                {slots.map((val, i) => {
                  const problem = val ? slotProblem(val) : null;
                  return (
                    <div key={i}>
                      <input
                        type="datetime-local"
                        value={val}
                        min={bookingMinInput()}
                        max={bookingMaxInput()}
                        onChange={(e) => { setSlots((s) => s.map((v, j) => (j === i ? e.target.value : v))); if (error) setError(null); }}
                        aria-label={`Preferred time ${i + 1}`}
                        className={cn(
                          "w-full rounded-xl border bg-bg-elevated p-3 text-[14px] text-ink focus:outline-none",
                          problem ? "border-danger/60 focus:border-danger" : "border-line focus:border-line-strong"
                        )}
                      />
                      {val && (
                        problem ? (
                          <p className="mt-1.5 text-[12px] text-danger">This time {problem} — pick a time at least 1 hour from now, within the next {BOOKING_WINDOW_DAYS} days.</p>
                        ) : (
                          <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 px-1">
                            <span className="text-[12px] text-ink-3"><span className="eyebrow text-ink-4 mr-1.5">Date</span>{fmtDateLong(val)}</span>
                            <span className="text-[12px] text-ink-3"><span className="eyebrow text-ink-4 mr-1.5">Time</span>{fmtTime12(val)}</span>
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Price estimate */}
            <div className="rounded-2xl border border-line bg-bg-tinted/40 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[13.5px] text-ink-2">{durationMin}-min {domain || "mock"} session</p>
                  <p className="eyebrow text-ink-4 mt-1">Charged via Razorpay only after the pro accepts</p>
                </div>
                <p className="display text-[26px] leading-none">₹{price.toLocaleString()}</p>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-danger/40 bg-danger/8 px-4 py-3 text-[13px] text-danger">{error}</div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
              <Button size="lg" className="flex-1" onClick={submit} disabled={submitting}>
                {submitting ? "Sending request…" : "Send booking request →"}
              </Button>
            </div>
          </div>
        )}

        {step === "sent" && (
          <div className="space-y-6 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-emerald/15">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--color-brand-emerald)" strokeWidth="2.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>
            </div>
            <div>
              <h2 className="display text-[28px]">Request sent to {professional.name}!</h2>
              <p className="mt-2 text-[15px] text-ink-2">
                They'll review and propose a time. You'll get a notification when they respond — then you pay to confirm.
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-bg-elevated p-5 text-left">
              <div className="grid grid-cols-2 gap-4">
                <div><p className="eyebrow text-ink-4">Focus</p><p className="text-[14px] text-ink mt-1">{request?.domain || domain}</p></div>
                <div><p className="eyebrow text-ink-4">Duration</p><p className="text-[14px] text-ink mt-1">{request?.durationMin || durationMin} min</p></div>
                <div><p className="eyebrow text-ink-4">Estimated price</p><p className="text-[14px] text-ink mt-1">₹{price.toLocaleString()}</p></div>
                <div><p className="eyebrow text-ink-4">Status</p><p className="text-[14px] text-warning mt-1">Pending acceptance</p></div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-3">
              <Link to="/sessions"><Button size="lg">View my sessions →</Button></Link>
              <Link to="/professionals" className="eyebrow text-ink-3 hover:text-ink transition-colors">Browse more professionals</Link>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
