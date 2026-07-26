import { MetaTag } from "@/components/ui/MetaTag";
import { useTilt } from "@/hooks/useTilt";

const CARDS = [
  { tag: "AI", title: "Interviewer that doesn't get tired.", desc: "An AI interviewer, available 24/7. Follows up when you're shallow.", color: "var(--color-brand-lime)", ink: "#0a0a0a", icon: "✦", rotate: -5, lift: 18 },
  // Durations must match BookingFlow's DURATIONS (30/45/60) — the booking page
  // offers no 90-minute slot, so advertising one would be a promise we break.
  { tag: "PROS", title: "Real engineers from companies you want to work at.", desc: "Verified senior engineers. Book 30, 45, or 60-minute mock interviews tailored to your goals.", color: "var(--color-brand-navy)", ink: "#fafaf7", icon: "▲", rotate: 0, lift: 0 },
  { tag: "STRANGER", title: "Two strangers. One problem.", desc: "Closest thing to real interview anxiety. ~30s match.", color: "var(--color-brand-peach)", ink: "#0a0a0a", icon: "↔", rotate: 5, lift: 18 },
];

const Card = ({ c, i }) => {
  const ref = useTilt({ max: 8, scale: 1.02 });
  return (
    <article
      ref={ref}
      className="group relative overflow-hidden rounded-3xl p-7 shadow-[0_30px_60px_-25px_rgba(0,0,0,0.35)] transition-shadow duration-300 hover:shadow-[0_40px_80px_-25px_rgba(0,0,0,0.55)]"
      style={{
        background: c.color,
        color: c.ink,
        transform: `rotate(${c.rotate}deg) translateY(${c.lift}px)`,
        zIndex: i === 1 ? 3 : 2,
      }}
    >
      <div className="absolute inset-0 bg-grid opacity-[0.08] pointer-events-none" />
      <div className="relative flex items-center justify-between">
        <MetaTag className="!text-current opacity-60">{c.tag}</MetaTag>
        <span className="display text-[32px]">{c.icon}</span>
      </div>
      <h3 className="relative display mt-12 text-[24px] leading-[1.15]">{c.title}</h3>
      <p className="relative mt-3 text-[13px] leading-[1.5]" style={{ opacity: 0.7 }}>{c.desc}</p>
      <div className="relative mt-10 flex items-center justify-between text-[12px]" style={{ opacity: 0.75 }}>
        <span className="eyebrow">{String(i + 1).padStart(2, "0")} / 03</span>
        <span className="eyebrow transition-transform duration-300 group-hover:translate-x-1">→</span>
      </div>
    </article>
  );
};

export const HeroFanOut = () => {
  return (
    <section className="hidden px-6 py-12 lg:block lg:px-10 lg:py-16">
      <div className="mx-auto max-w-[1280px]">
        <header className="mb-10 flex items-center justify-between">
          <MetaTag>Three ways to drill</MetaTag>
          <p className="eyebrow text-ink-3">All three. One platform.</p>
        </header>
        <div className="grid grid-cols-3 gap-6 px-8">
          {CARDS.map((c, i) => (
            <Card key={c.tag} c={c} i={i} />
          ))}
        </div>
      </div>
    </section>
  );
};
