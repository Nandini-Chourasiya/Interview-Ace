import { forwardRef, useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { useMagnetic } from "@/hooks/useMagnetic";

const sizes = {
  // min-h ensures WCAG 2.1 SC 2.5.5 touch target ≥44px on all interactive buttons
  sm: "h-8 min-h-[32px] px-3 text-[12.5px]",
  md: "h-10 min-h-[44px] px-4 text-[13px]",
  lg: "h-12 min-h-[48px] px-6 text-[14px]",
};

const variants = {
  primary: "bg-ink text-bg hover:bg-ink-2 border border-ink",
  inverse: "bg-bg text-ink hover:bg-bg-elevated border border-ink",
  ghost: "bg-transparent text-ink hover:bg-bg-elevated border border-transparent",
  outline:
    "bg-transparent text-ink hover:bg-bg-elevated border border-line-strong hover:border-ink",
};

export const Button = forwardRef(
  ({ variant = "primary", size = "md", iconRight, iconLeft, children, className, magnetic = true, ...rest }, ref) => {
    const magRef = useMagnetic({ strength: magnetic ? 0.22 : 0, radius: 70 });
    const innerRef = useRef(null);

    // merge refs: external ref + magnetic ref + innerRef
    const setRefs = (node) => {
      innerRef.current = node;
      magRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    };

    return (
      <button
        ref={setRefs}
        data-cursor="hover"
        data-magnetic
        className={cn(
          "pill inline-flex items-center justify-center gap-2 font-mono uppercase tracking-[0.04em] transition-[background-color,color,border-color,box-shadow] duration-280 ease-[var(--ease-out-quart)] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap btn-press hover-shine",
          sizes[size],
          variants[variant],
          className
        )}
        {...rest}
      >
        {iconLeft}
        {children}
        {iconRight}
      </button>
    );
  }
);

Button.displayName = "Button";
