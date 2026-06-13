import { Link } from "react-router-dom";
import { MetaTag } from "@/components/ui/MetaTag";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "₹0",
    period: "forever",
    desc: "Everything you need to start drilling. No credit card required.",
    color: "var(--color-bg-elevated)",
    border: "border-line",
    cta: "Get started",
    ctaVariant: "outline",
    to: "/signup",
    highlight: false,
    features: [
      "3 AI mock interviews / month",
      "Full 5-dimension report per session",
      "Stranger matching (unlimited)",
      "Community access",
      "Leaderboard + XP system",
      "Practice streak tracker",
    ],
    missing: [
      "Priority AI queue",
      "Unlimited AI interviews",
      "1-on-1 pro sessions",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "₹599",
    period: "/ month",
    desc: "Serious prep. Unlimited AI interviews and priority matching.",
    color: "var(--color-brand-lime)",
    ink: "#0a0a0a",
    border: "border-transparent",
    cta: "Start free trial",
    ctaVariant: "primary",
    to: "/signup",
    highlight: true,
    badge: "Most popular",
    features: [
      "Unlimited AI mock interviews",
      "Priority AI queue (< 5s response)",
      "Advanced 7-day study plan",
      "Camera + emotion analysis",
      "Stranger matching (priority)",
      "Community access",
      "Full leaderboard access",
      "Download PDF reports",
    ],
    missing: [],
  },
  {
    id: "sessions",
    name: "Pro + Sessions",
    price: "₹599",
    period: "/ month",
    desc: "Pro plan plus 1-on-1 sessions with verified senior engineers.",
    color: "var(--color-bg-elevated)",
    border: "border-line",
    cta: "Get started",
    ctaVariant: "outline",
    to: "/signup",
    highlight: false,
    features: [
      "Everything in Pro",
      "Book 500+ verified senior engineers",
      "Session recording (with consent)",
      "In-depth post-session feedback",
      "Direct Razorpay payment to the pro",
    ],
    note: "Session fees charged separately: ₹800–₹3,500 per 45-min session, set by each professional.",
    missing: [],
    sessionFee: true,
  },
];

const CheckIcon = ({ missing }) => (
  <svg
    width="14" height="14" viewBox="0 0 16 16" fill="none"
    stroke={missing ? "currentColor" : "currentColor"} strokeWidth="1.6" strokeLinecap="round"
  >
    {missing ? (
      <path d="M12 4L4 12M4 4l8 8" />
    ) : (
      <path d="M2 8l4 4 8-8" />
    )}
  </svg>
);

export const Pricing = () => {
  return (
    <section id="pricing" className="px-6 py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-12 grid grid-cols-1 gap-8 lg:mb-16 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <MetaTag>Pricing</MetaTag>
          </div>
          <div className="lg:col-span-9">
            <h2 data-reveal className="display text-[36px] leading-[1.02] lg:text-[64px]">
              Start free.<br />
              <span className="text-ink-3">Scale when ready.</span>
            </h2>
            <p className="mt-5 text-[16px] leading-[1.6] text-ink-2 max-w-[520px]">
              The free tier is genuinely useful — 3 AI interviews a month with full reports.
              Upgrade when you want unlimited reps.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              data-reveal
              data-stagger-child
              className={cn(
                "relative flex flex-col rounded-3xl border p-7 lg:p-8 transition-all duration-280",
                plan.highlight
                  ? "shadow-[0_30px_60px_-20px_rgba(0,0,0,0.2)]"
                  : "hover:border-line-strong hover:-translate-y-0.5",
                plan.border
              )}
              style={{ background: plan.color, color: plan.ink || "var(--ink)" }}
            >
              {plan.badge && (
                <div className="absolute -top-3.5 left-6">
                  <span className="pill bg-ink px-3 py-1 eyebrow text-bg text-[10.5px]">
                    {plan.badge}
                  </span>
                </div>
              )}

              <div className="mb-6">
                <p className="eyebrow" style={{ opacity: plan.highlight ? 0.65 : undefined, color: plan.highlight ? plan.ink : "var(--color-ink-3)" }}>
                  {plan.name}
                </p>
                <div className="mt-3 flex items-end gap-1.5">
                  <span className="display text-[48px] leading-none">{plan.price}</span>
                  <span className="pb-1.5 text-[13px]" style={{ opacity: 0.6 }}>{plan.period}</span>
                </div>
                <p className="mt-3 text-[14px] leading-[1.55]" style={{ opacity: 0.75 }}>
                  {plan.desc}
                </p>
              </div>

              <Link to={plan.to} className="block mb-7" aria-label={`${plan.cta} — ${plan.name} plan`}>
                <Button
                  size="lg"
                  className="w-full"
                  variant={plan.highlight ? "primary" : "outline"}
                  style={
                    plan.highlight
                      ? { background: "#0a0a0a", color: "#d6f33d", border: "none" }
                      : {}
                  }
                >
                  {plan.cta} →
                </Button>
              </Link>

              <ul className="flex flex-col gap-3 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-[13.5px]" style={{ opacity: 0.9 }}>
                    <span className="mt-0.5 shrink-0 text-brand-emerald">
                      <CheckIcon />
                    </span>
                    {f}
                  </li>
                ))}
                {plan.missing.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-[13.5px]" style={{ opacity: 0.35 }}>
                    <span className="mt-0.5 shrink-0">
                      <CheckIcon missing />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>

              {plan.note && (
                <div className="mt-5 pt-5 border-t"
                  style={{ borderColor: plan.highlight ? "rgba(0,0,0,0.15)" : "var(--color-line)" }}>
                  {plan.sessionFee && (
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="pill px-2 py-0.5 text-[10px] font-mono font-medium"
                        style={{ background: plan.highlight ? "rgba(0,0,0,0.12)" : "var(--color-bg-tinted)", color: plan.highlight ? plan.ink : "var(--color-ink-2)" }}>
                        + SESSION FEE
                      </span>
                    </div>
                  )}
                  <p className="text-[12px] leading-[1.5]"
                    style={{ opacity: 0.65, color: plan.highlight ? plan.ink : "var(--color-ink-2)" }}>
                    {plan.note}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>

        <p data-reveal className="mt-10 text-center text-[14px] text-ink-3">
          All plans include a 7-day free trial. No credit card required to start.
          Currently in private beta —{" "}
          <Link to="/waitlist" className="text-ink hover:underline underline-offset-4">
            join the waitlist
          </Link>{" "}
          for early access. Questions?{" "}
          <a href="mailto:hello@interviewace.in" className="text-ink hover:underline underline-offset-4">
            Email us
          </a>
        </p>
      </div>
    </section>
  );
};
