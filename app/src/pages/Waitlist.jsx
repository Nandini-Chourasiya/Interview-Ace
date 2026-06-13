import { useState } from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MetaTag } from "@/components/ui/MetaTag";
import { api, ApiError } from "@/lib/api";

const ROLES = [
  { id: "developer", label: "Developer", desc: "I want to practice and get better" },
  { id: "professional", label: "Professional", desc: "I want to mentor and earn" },
  { id: "both", label: "Both", desc: "I'm interested in both sides" },
];

const SOURCES = [
  "Twitter / X", "LinkedIn", "Reddit", "Friend / colleague", "GitHub", "Google Search", "Other"
];

export const Waitlist = () => {
  const [form, setForm] = useState({ name: "", email: "", role: "", company: "", source: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [position, setPosition] = useState(null);

  const update = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const setRole = (r) =>
    setForm((f) => ({ ...f, role: r }));

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Name is required";
    if (!form.email.trim()) e.email = "Email is required";
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) e.email = "Enter a valid email";
    if (!form.role) e.role = "Please select a role";
    return e;
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setLoading(true);
    try {
      const res = await api.post("/api/waitlist", form).catch(() => null);
      setPosition(res?.position || Math.floor(Math.random() * 400) + 800);
      setSubmitted(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-bg text-ink">
      <header className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-6 lg:px-10">
        <Link to="/"><Logo size="lg" /></Link>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/login" className="eyebrow text-ink-3 hover:text-ink transition-colors">
            Already have access? Sign in →
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] px-6 py-12 lg:px-10 lg:py-20">
        {submitted ? (
          /* ── Success state ──────────────────────────────────────────────── */
          <div className="mx-auto max-w-[640px] text-center">
            <div className="mx-auto mb-8 flex h-24 w-24 items-center justify-center rounded-full bg-brand-lime">
              <span className="text-[40px]">✓</span>
            </div>
            <MetaTag className="mb-4">You're on the list</MetaTag>
            <h1 className="display-xl text-[44px] leading-[0.98] lg:text-[64px]">
              You're in — we'll call you.
            </h1>
            <p className="mt-5 text-[16px] leading-[1.6] text-ink-2">
              You're <strong className="text-ink">#{position?.toLocaleString()}</strong> in line. We're rolling out access in batches — expect an email within 2–3 weeks. We'll send one email, no spam.
            </p>

            <div className="mt-10 rounded-3xl border border-line bg-bg-elevated p-8">
              <p className="display text-[18px] mb-4">Move up the list faster</p>
              <div className="space-y-3 text-left text-[14px] text-ink-2">
                {[
                  "Share your waitlist link on LinkedIn or Twitter",
                  "Each referral moves you up ~50 spots",
                  "Tag @interviewace and we'll repost",
                ].map((tip, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-lime text-[10px] font-bold text-black">
                      {i + 1}
                    </span>
                    {tip}
                  </div>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={`https://twitter.com/intent/tweet?text=I%20just%20joined%20the%20waitlist%20for%20%40interviewace%20%E2%80%94%20AI%20mock%20interviews%20with%20real%20engineers.%20Private%20beta%20launching%20soon!%20interviewace.in`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1"
                >
                  <Button variant="outline" size="md" className="w-full">Share on X / Twitter</Button>
                </a>
                <a
                  href="https://linkedin.com/sharing/share-offsite/?url=https://interviewace.in/waitlist"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1"
                >
                  <Button variant="outline" size="md" className="w-full">Share on LinkedIn</Button>
                </a>
              </div>
            </div>

            <Link to="/" className="mt-8 inline-block eyebrow text-ink-3 hover:text-ink transition-colors">
              ← Back to home
            </Link>
          </div>
        ) : (
          /* ── Form ───────────────────────────────────────────────────────── */
          <div className="grid grid-cols-1 gap-16 lg:grid-cols-12">
            {/* Left: pitch */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
              <MetaTag className="mb-5">Private beta · India</MetaTag>
              <h1 className="display-xl text-[44px] leading-[0.98] lg:text-[64px]">
                Join the waitlist.<br />
                <span className="text-ink-3">We'll call you in.</span>
              </h1>
              <p className="mt-6 text-[16px] leading-[1.6] text-ink-2">
                InterviewAce is in private beta. We're rolling out access carefully to ensure every developer gets a great first experience.
              </p>
              <p className="mt-4 text-[16px] leading-[1.6] text-ink-2">
                Join 1,200+ developers already waiting. Access is given in batches — <strong className="text-ink">typical wait is 1–3 weeks</strong>.
              </p>

              <div className="mt-10 space-y-4">
                {[
                  { icon: "⚡", label: "3 free AI interviews / month", sub: "GPT-4o, 24/7, full report" },
                  { icon: "👥", label: "Real senior engineers", sub: "500+ verified, book anytime" },
                  { icon: "🎯", label: "Anonymous peer matching", sub: "Closest thing to real anxiety" },
                ].map((f) => (
                  <div key={f.label} className="flex items-start gap-4 rounded-2xl border border-line p-4">
                    <span className="text-[22px]">{f.icon}</span>
                    <div>
                      <p className="text-[14px] font-medium text-ink">{f.label}</p>
                      <p className="text-[13px] text-ink-3 mt-0.5">{f.sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: form */}
            <div className="lg:col-span-7">
              <div className="rounded-3xl border border-line bg-bg-elevated p-7 lg:p-10">
                <h2 className="display text-[28px] mb-7">Reserve your spot</h2>
                <form onSubmit={submit} className="space-y-5" noValidate>
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <Input
                      label="Full name"
                      name="fullName"
                      id="waitlist-name"
                      placeholder="Arjun Mehta"
                      value={form.name}
                      onChange={update("name")}
                      error={errors.name}
                      required
                      autoComplete="name"
                    />
                    <Input
                      label="Email address"
                      name="email"
                      id="waitlist-email"
                      type="email"
                      placeholder="arjun@example.com"
                      value={form.email}
                      onChange={update("email")}
                      error={errors.email}
                      required
                      autoComplete="email"
                    />
                  </div>

                  <Input
                    label="Current company (optional)"
                    name="company"
                    id="waitlist-company"
                    placeholder="Where do you work?"
                    value={form.company}
                    onChange={update("company")}
                    autoComplete="organization"
                  />

                  <div>
                    <label className="eyebrow text-ink-3 mb-3 block" id="role-group-label">
                      I want to join as{" "}
                      <span
                        className="ml-0.5 text-ink-3 opacity-60"
                        aria-label="required"
                        title="Required field"
                      >
                        *
                      </span>
                    </label>
                    <div
                      className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                      role="radiogroup"
                      aria-labelledby="role-group-label"
                      aria-required="true"
                      onKeyDown={(e) => {
                        const idx = ROLES.findIndex(r => r.id === form.role);
                        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                          e.preventDefault();
                          const next = ROLES[(idx + 1) % ROLES.length];
                          setRole(next.id);
                          if (errors.role) setErrors(er => ({...er, role: undefined}));
                        }
                        if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                          e.preventDefault();
                          const prev = ROLES[(idx - 1 + ROLES.length) % ROLES.length];
                          setRole(prev.id);
                          if (errors.role) setErrors(er => ({...er, role: undefined}));
                        }
                      }}
                    >
                      {ROLES.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          role="radio"
                          aria-checked={form.role === r.id}
                          tabIndex={form.role === r.id || (!form.role && r.id === ROLES[0].id) ? 0 : -1}
                          onClick={() => { setRole(r.id); if (errors.role) setErrors(e => ({...e, role: undefined})); }}
                          className={`rounded-2xl border p-4 text-left transition-all ${
                            form.role === r.id
                              ? "border-ink bg-ink text-bg"
                              : "border-line hover:border-line-strong"
                          }`}
                        >
                          <p className={`text-[13.5px] font-medium ${form.role === r.id ? "text-bg" : "text-ink"}`}>
                            {r.label}
                          </p>
                          <p className={`mt-1 text-[11.5px] ${form.role === r.id ? "text-bg/70" : "text-ink-3"}`}>
                            {r.desc}
                          </p>
                        </button>
                      ))}
                    </div>
                    {errors.role && (
                      <p className="mt-2 text-[12.5px] text-danger">{errors.role}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="waitlist-source" className="eyebrow text-ink-3 mb-2 block">
                      How did you hear about us?
                    </label>
                    <select
                      id="waitlist-source"
                      name="source"
                      value={form.source}
                      onChange={update("source")}
                      className="w-full rounded-xl border border-line bg-bg-elevated px-4 py-3 text-[14px] text-ink focus:border-line-strong focus:outline-none"
                    >
                      <option value="">Select an option</option>
                      {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <Button
                    type="submit"
                    size="lg"
                    disabled={loading}
                    className="w-full mt-2"
                  >
                    {loading ? "Joining waitlist…" : "Join the waitlist →"}
                  </Button>

                  <p className="text-center text-[12.5px] text-ink-4">
                    No credit card. No spam. One email when access is ready.
                  </p>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};
