import { cn } from "@/lib/cn";

export const Chip = ({ active, onClick, children, className }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "pill inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-[12.5px] font-medium transition-all duration-200",
        active
          ? "border-ink bg-ink text-bg"
          : "border-line bg-bg-elevated text-ink hover:border-line-strong",
        className
      )}
    >
      {children}
    </button>
  );
};

export const ChipMultiSelect = ({ options, value = [], onChange, label, hint, max }) => {
  const toggle = (v) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };
  return (
    <div className="flex flex-col gap-2.5">
      {label && (
        <div className="flex items-baseline justify-between">
          <label className="eyebrow text-ink-3">{label}</label>
          {max && <span className="eyebrow text-ink-4">{value.length}/{max}</span>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const v = typeof opt === "string" ? opt : opt.value;
          const labelText = typeof opt === "string" ? opt : opt.label;
          return (
            <Chip key={v} active={value.includes(v)} onClick={() => toggle(v)}>
              {labelText}
            </Chip>
          );
        })}
      </div>
      {hint && <p className="text-[12px] text-ink-3">{hint}</p>}
    </div>
  );
};

export const ChipSingle = ({ options, value, onChange, label }) => {
  return (
    <div className="flex flex-col gap-2.5">
      {label && <label className="eyebrow text-ink-3">{label}</label>}
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const v = typeof opt === "string" ? opt : opt.value;
          const labelText = typeof opt === "string" ? opt : opt.label;
          return (
            <Chip key={v} active={value === v} onClick={() => onChange(v)}>
              {labelText}
            </Chip>
          );
        })}
      </div>
    </div>
  );
};
