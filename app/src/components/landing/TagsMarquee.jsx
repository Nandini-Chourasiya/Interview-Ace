const TAGS = [
  "Stripe loops",
  "DSA grind",
  "System design",
  "Behavioral debriefs",
  "Frontend pair coding",
  "ML / NLP deep dive",
  "FAANG mock",
  "PM case interview",
  "Backend at scale",
  "iOS native",
  "Security review",
  "Live offer prep",
];

export const TagsMarquee = () => {
  const doubled = [...TAGS, ...TAGS];
  return (
    <section className="overflow-hidden py-3">
      <div className="tag-marquee mx-auto max-w-[1400px] px-6 lg:px-10">
        <div className="anim-marquee flex gap-3 whitespace-nowrap will-change-transform">
          {doubled.map((t, i) => (
            <span
              key={i}
              className="pill inline-flex items-center gap-2 border border-line bg-bg-elevated px-4 py-1.5 text-[12.5px] text-ink-2 hover:text-ink hover:border-line-strong transition-colors"
            >
              <span className="h-1 w-1 rounded-full bg-brand-emerald" />
              {t}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};
