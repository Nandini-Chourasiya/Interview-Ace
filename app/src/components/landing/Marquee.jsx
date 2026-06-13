const COMPANIES = [
  "STRIPE", "LINEAR", "VERCEL", "NOTION", "FIGMA", "ANTHROPIC",
  "CLOUDFLARE", "DATADOG", "ROBINHOOD", "PLAID", "RAMP", "HUGGING FACE",
];

export const Marquee = () => {
  const doubled = [...COMPANIES, ...COMPANIES];
  return (
    <section className="overflow-hidden border-y border-line py-6">
      <div className="mx-auto mb-6 max-w-[1400px] px-6 lg:px-10">
        <p className="eyebrow text-ink-3">Developers practicing here interview at</p>
      </div>
      <div className="marquee-pausable relative">
        <div className="anim-marquee flex gap-14 whitespace-nowrap">
          {doubled.map((c, i) => (
            <span key={i} className="marquee-item display text-[32px] text-ink-3 lg:text-[40px]">
              {c}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
