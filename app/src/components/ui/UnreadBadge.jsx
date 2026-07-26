import { cn } from "@/lib/cn";

/**
 * Unread-message indicator for a chat button. Renders nothing at zero.
 *
 * Absolutely positioned — the trigger it decorates must be `relative`.
 * Counts above `max` collapse to "9+" so the badge never widens enough to
 * unbalance a 48px control. The outline punches the badge out of whatever icon
 * sits underneath it, which is why it takes the surface colour rather than
 * assuming one. (Written as a box-shadow, not Tailwind's `ring-*`, so it
 * doesn't depend on that utility's internal custom property.)
 *
 * `position` REPLACES the default offsets rather than layering over them: `cn`
 * is plain clsx, so passing a second `-right-*` through `className` would ship
 * both and let stylesheet order pick the winner.
 */
export const UnreadBadge = ({
  count = 0,
  max = 9,
  dot = false,
  ringColor = "#0a0a0a",
  position,
  className,
}) => {
  if (!(count > 0)) return null;
  const shown = count > max ? `${max}+` : String(count);

  return (
    <span
      // Re-keying on the value replays the pop, so each new message gives a
      // visible nudge instead of the number silently ticking over.
      key={dot ? "dot" : shown}
      role="status"
      aria-live="polite"
      aria-label={`${count} unread message${count === 1 ? "" : "s"}`}
      className={cn(
        "pointer-events-none absolute z-10 flex items-center justify-center bg-danger text-white",
        position ?? (dot ? "-right-0.5 -top-0.5" : "-right-1.5 -top-1.5"),
        // `animation` is a single shorthand, so only ONE of these may apply:
        // the dot's affordance is its pulse, the count's is the pop.
        dot
          ? "h-2.5 w-2.5 rounded-full anim-pulse-dot"
          : "anim-unread-pop h-[18px] min-w-[18px] rounded-full px-1 font-mono text-[10px] font-bold leading-none tabular-nums",
        className
      )}
      style={{ boxShadow: `0 0 0 2px ${ringColor}` }}
    >
      {!dot && shown}
    </span>
  );
};
