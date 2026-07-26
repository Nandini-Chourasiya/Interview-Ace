// Practice categories, not company names. Naming real companies here implied an
// affiliation that doesn't exist; these describe what a user can actually
// practise, which is both accurate and more useful.
const CATEGORIES = [
  "Data Structures & Algorithms", "Low-Level Design", "High-Level System Design",
  "Backend Engineering", "Frontend Engineering", "Machine Learning",
  "Database Design", "Behavioural Interviews", "API Design",
  "Object-Oriented Design", "DevOps & Cloud", "Product Thinking",
];

export const Marquee = () => {
  const doubled = [...CATEGORIES, ...CATEGORIES];
  return (
    <section className="overflow-hidden border-y border-line py-6">
      <div className="mx-auto mb-6 max-w-[1400px] px-6 lg:px-10">
        <p className="eyebrow text-ink-3">Interview formats inspired by real hiring processes.</p>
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
