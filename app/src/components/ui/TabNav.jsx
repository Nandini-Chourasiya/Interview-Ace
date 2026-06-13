import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export const TabNav = ({ tabs, value, onChange, className }) => {
  const ref = useRef(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });

  useEffect(() => {
    if (!ref.current) return;
    const btn = ref.current.querySelector(`[data-tab="${value}"]`);
    if (!btn) return;
    const c = ref.current.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    setBar({ left: b.left - c.left, width: b.width });
  }, [value, tabs]);

  return (
    <nav ref={ref} className={cn("relative flex gap-1 overflow-x-auto border-b border-line", className)}>
      <span className="tab-underline" style={{ left: bar.left, width: bar.width, opacity: bar.width ? 1 : 0 }} />
      {tabs.map((t) => (
        <button
          key={t}
          data-tab={t}
          onClick={() => onChange(t)}
          className={cn(
            "eyebrow whitespace-nowrap px-4 py-3 transition-colors",
            value === t ? "text-ink" : "text-ink-3 hover:text-ink"
          )}
        >
          {t}
        </button>
      ))}
    </nav>
  );
};
