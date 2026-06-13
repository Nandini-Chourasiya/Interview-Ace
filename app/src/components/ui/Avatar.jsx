import { cn } from "@/lib/cn";

const sizes = {
  xs: "h-6 w-6 text-[9px]",
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-[12px]",
  lg: "h-14 w-14 text-[14px]",
  xl: "h-20 w-20 text-[18px]",
};

export const Avatar = ({ initials = "AR", size = "md", color, online, src, className }) => {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center rounded-full font-mono font-medium", sizes[size], className)}
      style={{ background: color || "var(--color-bg-tinted)", color: color ? "#0a0a0a" : "var(--ink)" }}>
      {src ? <img src={src} alt={initials} className="h-full w-full rounded-full object-cover" /> : initials}
      {online !== undefined && (
        <span className={cn(
          "absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-bg",
          size === "xs" || size === "sm" ? "h-2 w-2" : "h-2.5 w-2.5",
          online ? "bg-success anim-pulse-dot" : "bg-ink-4"
        )} />
      )}
    </span>
  );
};
