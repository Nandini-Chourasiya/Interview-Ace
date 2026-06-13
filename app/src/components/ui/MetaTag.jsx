import { cn } from "@/lib/cn";

export const MetaTag = ({ children, variant = "default", className }) => {
  const variants = {
    default: "text-ink-3",
    filled: "bg-bg-tinted text-ink-2 px-2.5 py-1 rounded",
    outline: "border border-line px-2.5 py-1 rounded text-ink-2",
  };
  return (
    <span className={cn("eyebrow inline-flex items-center gap-1.5", variants[variant], className)}>
      {children}
    </span>
  );
};
