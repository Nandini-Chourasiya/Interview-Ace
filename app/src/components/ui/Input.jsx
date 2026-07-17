import { forwardRef, useState } from "react";
import { cn } from "@/lib/cn";

export const Input = forwardRef(
  ({ label, error, icon, hint, type = "text", className, id, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    const inputId = id || rest.name;
    const isPassword = type === "password";
    const actualType = isPassword && show ? "text" : type;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="eyebrow text-ink-3">
            {label}
          </label>
        )}
        <div className={cn(
          "relative flex items-center rounded-xl border bg-bg-elevated transition-colors",
          error ? "border-danger" : "border-line focus-within:border-ink-3"
        )}>
          {icon && (
            <span className="pl-3.5 text-ink-3">{icon}</span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={actualType}
            className={cn(
              "w-full bg-transparent py-3 text-[14px] text-ink placeholder:text-ink-4 focus:outline-none",
              icon ? "pl-2 pr-3.5" : "px-3.5",
              isPassword && "pr-10",
              className
            )}
            {...rest}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-3 text-ink-3 hover:text-ink"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19M14.12 14.12a3 3 0 11-4.24-4.24M1 1l22 22"/></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              )}
            </button>
          )}
        </div>
        {(error || hint) && (
          <p className={cn("text-[12px] leading-[1.4]", error ? "text-danger" : "text-ink-3")}>
            {error || hint}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export const Select = forwardRef(({ label, error, hint, className, id, children, ...rest }, ref) => {
  const inputId = id || rest.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={inputId} className="eyebrow text-ink-3">{label}</label>}
      <div className={cn(
        "relative flex items-center rounded-xl border bg-bg-elevated transition-colors",
        error ? "border-danger" : "border-line focus-within:border-ink-3"
      )}>
        <select
          ref={ref}
          id={inputId}
          className={cn(
            "w-full cursor-pointer appearance-none bg-transparent py-3 pl-3.5 pr-10 text-[14px] text-ink focus:outline-none",
            className
          )}
          {...rest}
        >
          {children}
        </select>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="pointer-events-none absolute right-3.5 text-ink-3">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </div>
      {(error || hint) && <p className={cn("text-[12px] leading-[1.4]", error ? "text-danger" : "text-ink-3")}>{error || hint}</p>}
    </div>
  );
});

Select.displayName = "Select";

export const Textarea = forwardRef(({ label, error, hint, rows = 4, className, id, ...rest }, ref) => {
  const inputId = id || rest.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={inputId} className="eyebrow text-ink-3">{label}</label>}
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        className={cn(
          "w-full resize-none rounded-xl border bg-bg-elevated px-3.5 py-3 text-[14px] text-ink placeholder:text-ink-4 focus:outline-none transition-colors leading-[1.55]",
          error ? "border-danger" : "border-line focus:border-ink-3",
          className
        )}
        {...rest}
      />
      {(error || hint) && <p className={cn("text-[12px] leading-[1.4]", error ? "text-danger" : "text-ink-3")}>{error || hint}</p>}
    </div>
  );
});

Textarea.displayName = "Textarea";
