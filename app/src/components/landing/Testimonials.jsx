import { MetaTag } from "@/components/ui/MetaTag";

const TESTIMONIALS = [
  { quote: "Did 6 mocks here before my Stripe loop. The feedback was sharper than any prep course I'd paid for.", name: "Lina Park", role: "SWE II · Stripe", color: "var(--color-brand-lime)", initials: "LP" },
  { quote: "The AI caught a habit I didn't know I had — answering before fully understanding the question. Fixed in a week.", name: "Joel Adeyemi", role: "Frontend · Linear", color: "var(--color-brand-peach)", initials: "JA" },
  { quote: "Mock with Sofia Alvarez was the single most useful 45 minutes of my prep. She found holes in my fundamentals.", name: "Sarah Kim", role: "ML · Anthropic", color: "var(--color-brand-violet)", initials: "SK" },
  { quote: "Honestly I thought AI interview tools were gimmicks. The report I got pinpointed exactly what to study — and it was right.", name: "Ravi Bhardwaj", role: "Backend · Cloudflare", color: "var(--color-brand-citrus)", initials: "RB" },
  { quote: "Hana's mock case interview was almost identical in shape to my real loop. The composure alone was worth it.", name: "Emma Foster", role: "PM · Notion", color: "var(--color-brand-emerald)", initials: "EF" },
  { quote: "Stranger matching is brilliant. You can't get that 'two strangers thinking' energy from any other prep tool.", name: "Tomás Vega", role: "iOS · Robinhood", color: "var(--color-brand-coral)", initials: "TV" },
];

export const Testimonials = () => {
  return (
    <section id="community" className="px-6 py-20 lg:px-10 lg:py-28">
      <div className="mx-auto max-w-[1400px]">
        <header className="mb-12 grid grid-cols-1 gap-8 lg:mb-16 lg:grid-cols-12">
          <div className="lg:col-span-3"><MetaTag>Word from the loop</MetaTag></div>
          <h2 data-reveal className="display col-span-1 text-[36px] leading-[1.02] lg:col-span-9 lg:text-[64px]">
            Developers who<br /><span className="text-ink-3">landed the offer.</span>
          </h2>
        </header>
        <div data-reveal data-stagger="70" className="columns-1 gap-5 sm:columns-2 lg:columns-3">
          {TESTIMONIALS.map((t, i) => (
            <figure key={i} data-stagger-child className="mb-5 break-inside-avoid rounded-3xl border border-line bg-bg-elevated p-6 transition-all duration-300 hover:border-line-strong hover:-translate-y-1 hover:shadow-[0_20px_40px_-20px_rgba(0,0,0,0.2)] lg:p-7">
              <blockquote className="display text-[19px] leading-[1.35] text-ink lg:text-[21px]">&ldquo;{t.quote}&rdquo;</blockquote>
              <figcaption className="mt-6 flex items-center gap-3 border-t border-line pt-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-mono" style={{ background: t.color, color: "#0a0a0a" }}>{t.initials}</div>
                <div>
                  <div className="text-[13.5px] font-medium leading-tight text-ink">{t.name}</div>
                  <div className="eyebrow text-ink-3">{t.role}</div>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
};
