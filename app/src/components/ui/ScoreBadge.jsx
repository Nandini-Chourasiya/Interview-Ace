import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const scoreColor = (score) => {
  if (score >= 85) return { bg: "var(--color-brand-emerald)", text: "#fafaf7" };
  if (score >= 70) return { bg: "var(--color-warning)", text: "#0a0a0a" };
  return { bg: "var(--color-danger)", text: "#fafaf7" };
};

export const ScoreBadge = ({ score, size = "md", className }) => {
  const c = scoreColor(score);
  const sizes = {
    sm: "h-6 px-2 text-[11px]",
    md: "h-7 px-2.5 text-[12px]",
    lg: "h-9 px-3.5 text-[14px]",
  };
  return (
    <span className={cn("pill inline-flex items-center font-mono font-medium tabular-nums", sizes[size], className)} style={{ background: c.bg, color: c.text }}>
      {score}
    </span>
  );
};

export const ProgressRing = ({ value = 0, size = 56, stroke = 4, color = "var(--ink)", trackColor = "var(--line)", label }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const targetOffset = c - (value / 100) * c;
  const ref = useRef(null);
  const [offset, setOffset] = useState(c);

  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          requestAnimationFrame(() => setOffset(targetOffset));
          io.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [targetOffset]);

  return (
    <div ref={ref} className="ring-draw relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <circle className="ring-fg" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round" />
      </svg>
      {label !== undefined && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[14px] font-medium tabular-nums">{label}</span>
        </div>
      )}
    </div>
  );
};
