import { useEffect, useRef, useState } from "react";
import { MetaTag } from "@/components/ui/MetaTag";
import { api } from "@/lib/api";

const useInView = () => {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setInView(true), {
      threshold: 0.1,
      rootMargin: "0px 0px -60px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, inView };
};

const Counter = ({ to, suffix, decimals = 0 }) => {
  const { ref, inView } = useInView();
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    const duration = 2000;
    let raf = 0;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      // easeOutExpo
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setVal(to * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to]);
  return (
    <span ref={ref} className="tabular-nums">
      {decimals > 0 ? val.toFixed(decimals) : Math.floor(val).toLocaleString()}
      {suffix}
    </span>
  );
};

export const Stats = () => {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.get("/api/public/stats")
      .then((s) => { if (!cancelled && s) setStats(s); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!stats) return null;

  // Every figure is a live count from /api/public/stats — never a hand-written
  // number. `professionals` is countByRole(PROFESSIONAL), which includes pros
  // still awaiting review, so the label says "registered" rather than
  // "verified": the old wording claimed a check the number doesn't reflect.
  const items = [
    { label: "Developers practicing", value: stats.developers || 0, suffix: "" },
    { label: "Professionals registered", value: stats.professionals || 0, suffix: "" },
    { label: "Mock sessions completed", value: stats.sessionsCompleted || 0, suffix: "" },
  ].filter((s) => s.value > 0);

  if (items.length === 0) return null;

  return (
    <section className="px-6 py-12 lg:px-10 lg:py-20">
      <div className="mx-auto max-w-[1400px]">
        <div className="relative overflow-hidden rounded-3xl bg-[#0a0a0a] p-8 text-[#fafaf7] lg:p-16">
          <div className="absolute inset-0 bg-grid opacity-[0.08]" />
          <div className="stats-orb absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full opacity-30" style={{ background: "radial-gradient(circle, var(--color-brand-lime) 0%, transparent 65%)" }} />
          <div className="relative grid grid-cols-1 gap-12 lg:grid-cols-12">
            <header className="lg:col-span-4">
              <MetaTag className="text-[#fafaf7]/60">By the numbers</MetaTag>
              <h2 className="display mt-4 text-[36px] leading-[1.02] lg:text-[52px]">
                Growing every week.<br />Built with early adopters.
              </h2>
            </header>
            <div className="grid grid-cols-2 gap-x-8 gap-y-10 lg:col-span-8 lg:grid-cols-2">
              {items.map((s) => (
                <div key={s.label} className="border-t border-white/15 pt-5">
                  <div className="display-xl text-[44px] lg:text-[64px]">
                    <Counter to={s.value} suffix={s.suffix} decimals={s.decimals} />
                  </div>
                  <p className="mt-2 text-[13.5px] text-[#fafaf7]/65">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
