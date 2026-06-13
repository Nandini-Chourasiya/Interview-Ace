// Generic, non-fabricated tips — ambient guidance, not fake live metrics.
const DEV_TICKERS = [
  { dot: "var(--color-success)", text: "Practice beats theory — book a mock today" },
  { dot: "var(--color-brand-emerald)", text: "Stranger match is the closest thing to real interview nerves" },
  { dot: "var(--color-warning)", text: "Review your AI report after every session" },
  { dot: "var(--color-brand-violet)", text: "Read interview debriefs in the community" },
  { dot: "var(--color-brand-peach)", text: "Consistency wins — keep your streak alive" },
  { dot: "var(--color-brand-coral)", text: "Book a verified pro before your real loop" },
];

const PRO_TICKERS = [
  { dot: "var(--color-success)", text: "Respond to requests within 24h to keep your rate up" },
  { dot: "var(--color-brand-lime)", text: "Keep your weekly schedule current so devs can book" },
  { dot: "var(--color-brand-emerald)", text: "Razorpay settles payouts directly to your UPI" },
  { dot: "var(--color-warning)", text: "Detailed feedback earns better reviews" },
  { dot: "var(--color-brand-violet)", text: "Set your rate and hours in Settings" },
  { dot: "var(--color-brand-peach)", text: "A complete profile gets more bookings" },
];

export const DashboardMarquee = ({ role = "developer" }) => {
  const items = role === "professional" ? PRO_TICKERS : DEV_TICKERS;
  const doubled = [...items, ...items];

  return (
    <div className="relative -mx-5 mb-6 overflow-hidden border-y border-line bg-bg-tinted/40 py-2.5 lg:-mx-10">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-bg to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-bg to-transparent" />
      <div className="anim-marquee flex shrink-0 gap-8 whitespace-nowrap will-change-transform">
        {doubled.map((t, i) => (
          <span key={i} className="flex items-center gap-2.5 text-[12.5px] text-ink-2">
            <span className="h-1.5 w-1.5 rounded-full anim-pulse-dot" style={{ background: t.dot }} />
            {t.text}
            <span className="ml-8 text-ink-4">·</span>
          </span>
        ))}
      </div>
    </div>
  );
};
