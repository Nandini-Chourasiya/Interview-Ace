import { MetaTag } from "@/components/ui/MetaTag";
import { TiltCard } from "@/components/ui/TiltCard";

const FeatureCard = ({ index, tag, title, description, bg, ink, size = "square", visual }) => {
  const sizeClasses = { tall: "lg:row-span-2", wide: "lg:col-span-2", square: "" };
  return (
    <TiltCard
      as="article"
      max={5}
      data-reveal data-stagger-child
      className={`group relative overflow-hidden rounded-3xl p-6 hover:shadow-[0_30px_60px_-25px_rgba(0,0,0,0.35)] lg:p-8 ${sizeClasses[size]}`}
      style={{ background: bg, color: ink }}
    >
      <div className="flex items-center justify-between">
        <span className="eyebrow" style={{ opacity: 0.6 }}>{index}</span>
        <span className="eyebrow rounded-full border px-2.5 py-1" style={{ borderColor: "currentColor", opacity: 0.7 }}>{tag}</span>
      </div>
      <div className="my-8 flex min-h-[180px] items-center justify-center lg:my-10 lg:min-h-[220px] transition-transform duration-300 ease-[var(--ease-out-quart)] group-hover:scale-[1.06]" style={{ transform: "translateZ(40px)" }}>{visual}</div>
      <div>
        <h3 className="display text-[26px] leading-[1.05] lg:text-[32px]">{title}</h3>
        <p className="mt-3 max-w-[420px] text-[14.5px] leading-[1.55]" style={{ opacity: 0.75 }}>{description}</p>
      </div>
    </TiltCard>
  );
};

export const Features = () => {
  return (
    <section id="features" className="px-6 py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-12 grid grid-cols-1 gap-8 lg:mb-16 lg:grid-cols-12">
          <div className="lg:col-span-3"><MetaTag>What you get</MetaTag></div>
          <h2 className="gsap-clip display col-span-1 text-[36px] leading-[1.02] lg:col-span-9 lg:text-[64px]">
            One practice loop.<br />
            <span className="text-ink-3">Three ways to drill.</span>
          </h2>
        </header>
        <div className="features-grid grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
          <FeatureCard index="01" tag="AI" title="Interviewer that doesn't get tired." description="An AI interviewer asks one question at a time, follows up when you're shallow, and stays quiet when you ramble. Available 24/7." bg="var(--color-brand-lime)" ink="#0a0a0a" visual={<AIVisual />} />
          <FeatureCard index="02" tag="PROFESSIONALS" title="Real engineers from companies you want to work at." description="Verified senior engineers. Filter by domain, company, language. Book 30, 45, or 60-minute mock interviews tailored to your goals." bg="var(--color-brand-navy)" ink="#fafaf7" visual={<ProsVisual />} />
          <FeatureCard index="03" tag="STRANGER" title="Two strangers. One problem." description="The closest thing to real interview anxiety. ~30s match wait. Anonymous unless you both opt in." bg="var(--color-brand-peach)" ink="#0a0a0a" visual={<StrangerVisual />} />
          <FeatureCard index="04" tag="REPORT" title="Score, breakdown, roadmap." description="Every AI session ends with a 5-dimension report and a study plan calibrated to where you actually got stuck." bg="var(--color-bg-tinted)" ink="var(--ink)" visual={<ReportVisual />} />
          <FeatureCard index="05" tag="COMMUNITY" title="Notes from the front line." description="Real interview experiences from people who just walked out of the room. Tagged by company, round, outcome." bg="var(--color-brand-violet)" ink="#0a0a0a" visual={<CommunityVisual />} />
          <FeatureCard index="06" tag="LEADERBOARD" title="Stay sharp. Stay accountable." description="XP per session, streaks, domain leaderboards. Honest rankings driven by real activity." bg="var(--color-brand-emerald)" ink="#fafaf7" visual={<LeaderboardVisual />} />
        </div>
      </div>
    </section>
  );
};

const AIVisual = () => (
  <div className="grid grid-cols-3 gap-1.5">
    {Array.from({ length: 9 }).map((_, i) => (
      <div key={i} className="h-3 w-3 rounded-sm bg-black" style={{ animation: `pulseDot 1.6s ease-in-out infinite`, animationDelay: `${i * 90}ms`, opacity: 0.4 + (i % 3) * 0.2 }} />
    ))}
  </div>
);

const ProsVisual = () => (
  <div className="flex -space-x-3">
    {["#d6f33d", "#ffb59a", "#b8a3ff", "#178a5a", "#ff8676"].map((c, i) => (
      <div key={i} className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[var(--color-brand-navy)] text-[11px] font-mono" style={{ background: c, color: "#0a0a0a" }}>
        {["PR","ML","SA","DO","HS"][i]}
      </div>
    ))}
    <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[var(--color-brand-navy)] bg-white/5 text-[11px] font-mono text-white">+495</div>
  </div>
);

const StrangerVisual = () => (
  <div className="flex items-center gap-4">
    <div className="h-16 w-16 rounded-full bg-black" />
    <div className="flex flex-col items-center text-black/70">
      <div className="display text-[18px]">↔</div>
      <span className="eyebrow">30s</span>
    </div>
    <div className="h-16 w-16 rounded-full bg-black/50" />
  </div>
);

const ReportVisual = () => {
  const scores = [86, 92, 74, 88, 81];
  return (
    <div className="flex items-end gap-2">
      {scores.map((s, i) => (
        <div key={i} className="flex flex-col items-center gap-1.5">
          <div className="h-24 w-3 overflow-hidden rounded-full bg-ink/10">
            <div className="w-full rounded-full bg-ink" style={{ height: `${s}%`, marginTop: `${100 - s}%` }} />
          </div>
          <span className="eyebrow text-ink-3 text-[10px]">{s}</span>
        </div>
      ))}
    </div>
  );
};

const CommunityVisual = () => (
  <div className="space-y-1.5">
    {["Got the Stripe offer — here's every question", "Just walked out of a Datadog system design", "How I prepped for Linear's frontend round"].map((t, i) => (
      <div key={i} className="rounded-lg bg-black/10 px-3 py-2 text-[12px] text-black/85 backdrop-blur" style={{ animation: `fadeUp 700ms ${i * 100}ms var(--ease-out-quart) both` }}>{t}</div>
    ))}
  </div>
);

const LeaderboardVisual = () => (
  <div className="space-y-1.5 text-white">
    {[{ rank: 1, name: "Arjun M.", xp: "28.9k" }, { rank: 2, name: "Naomi C.", xp: "26.1k" }, { rank: 3, name: "Lina P.", xp: "24.0k" }].map((r) => (
      <div key={r.rank} className="flex items-center gap-3 rounded-lg bg-white/10 px-3 py-2 text-[12px]">
        <span className="eyebrow text-white/60 w-5">#{r.rank}</span>
        <span className="flex-1">{r.name}</span>
        <span className="font-mono text-[11px]">{r.xp}</span>
      </div>
    ))}
  </div>
);
