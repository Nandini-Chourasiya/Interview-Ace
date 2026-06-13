import { Sparkline } from "@/components/ui/Sparkline";
import { ProgressRing } from "@/components/ui/ScoreBadge";

export const StatCard = ({ label, value, sub, delta, spark, ring, accent, color = "var(--color-brand-lime)" }) => {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-bg-elevated p-5 transition-all duration-280 hover:border-line-strong hover:shadow-[0_12px_30px_-15px_rgba(0,0,0,0.18)]">
      <div className="flex items-start justify-between">
        <p className="eyebrow text-ink-3">{label}</p>
        {accent && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
      </div>
      <div className="mt-3 flex items-end gap-3">
        <p className="display text-[34px] leading-none">{value}</p>
        {ring !== undefined && <ProgressRing value={ring} size={40} stroke={3} color={color} label={ring} />}
      </div>
      {sub && <p className="mt-2 text-[12.5px] text-ink-3">{sub}</p>}
      <div className="mt-3 flex items-center justify-between">
        {delta && (
          <span className="eyebrow inline-flex items-center gap-1 text-success">
            <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 8l4-4 4 4"/></svg>
            {delta}
          </span>
        )}
        {spark && <Sparkline data={spark} width={80} height={24} color={color} />}
      </div>
    </div>
  );
};

export const Widget = ({ title, action, children, padded = true, className = "" }) => {
  return (
    <div className={`overflow-hidden rounded-2xl border border-line bg-bg-elevated ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          {title && <h3 className="text-[13.5px] font-medium text-ink">{title}</h3>}
          {action}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </div>
  );
};

export const EmptyState = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
    {icon && <div className="flex h-12 w-12 items-center justify-center rounded-full bg-bg-tinted text-ink-3">{icon}</div>}
    <p className="text-[14px] font-medium text-ink">{title}</p>
    {description && <p className="max-w-[280px] text-[12.5px] text-ink-3">{description}</p>}
    {action}
  </div>
);
