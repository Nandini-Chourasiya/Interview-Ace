import { cn } from "@/lib/cn";

const sizes = {
  sm: "text-[15px]",
  md: "text-[19px]",
  lg: "text-[28px]",
  xl: "text-[42px]",
};

export const Logo = ({ size = "md", className }) => {
  return (
    <span className={cn("wordmark inline-flex items-baseline gap-[1px]", sizes[size], className)}>
      <span>INTERVIEW</span>
      <span className="text-ink-3">ACE</span>
    </span>
  );
};
