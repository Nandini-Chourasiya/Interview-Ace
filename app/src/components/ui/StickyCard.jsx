import { useState } from "react";

export const StickyCard = () => {
  const [closed, setClosed] = useState(false);
  const [count, setCount] = useState(1247);

  if (closed) return null;

  return (
    <div className="fixed bottom-5 right-5 z-40 hidden w-[340px] lg:block">
      <div className="anim-fade-up flex items-stretch gap-3 rounded-2xl border border-line-strong bg-bg-elevated p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.25)]">
        <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-xl bg-brand-lime relative overflow-hidden">
          <div className="absolute inset-0 bg-grid opacity-30" />
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="black" strokeWidth="1.6" className="relative">
            <circle cx="16" cy="16" r="3" />
            <path d="M16 1v6M16 25v6M1 16h6M25 16h6M5.5 5.5l4.2 4.2M22.3 22.3l4.2 4.2M5.5 26.5l4.2-4.2M22.3 9.7l4.2-4.2" />
          </svg>
        </div>
        <div className="flex flex-1 flex-col justify-between py-0.5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13.5px] font-medium leading-tight text-ink">Live on the platform</span>
            <button onClick={() => setClosed(true)} className="eyebrow rounded-full px-2 py-0.5 text-ink-4 hover:text-ink" aria-label="Close">Close</button>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="display text-[22px] tabular-nums text-ink">{count.toLocaleString()}</span>
            <span className="eyebrow text-ink-3">interviews this week</span>
          </div>
          <button onClick={() => setCount((c) => c + Math.floor(Math.random() * 5) + 1)} className="eyebrow mt-1 flex items-center gap-1.5 text-ink-3 hover:text-ink transition-colors">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success anim-pulse-dot" />
            <span>Refresh</span>
          </button>
        </div>
      </div>
    </div>
  );
};
