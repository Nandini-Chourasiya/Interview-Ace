// ─── Booking date/time helpers ────────────────────────────────────────────────
// All booking slots travel as ISO-8601 strings (UTC instants) and are only
// formatted for display at the edge. Never store or send a pre-formatted
// string — that's how the "year 45766" corruption happened.

/** Developers may propose sessions at most this many days ahead. */
export const BOOKING_WINDOW_DAYS = 7;
/** …and at least this far in the future, so pros have time to respond. */
export const BOOKING_MIN_LEAD_MS = 60 * 60 * 1000; // 1 hour
/** Two proposed times must be at least this far apart (no duplicates either). */
export const SLOT_MIN_GAP_MS = 5 * 60 * 1000; // 5 minutes

/** "Monday, 14 July 2026" — or "—" if the value is missing/unparseable. */
export const fmtDateLong = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

/** "09:00 AM" — or "—" if the value is missing/unparseable. */
export const fmtTime12 = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

/** "Sat, 12 Jul 2026 · 09:00 AM" — compact single-line form for list rows. */
export const fmtDateTimeShort = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    + " · " + fmtTime12(iso);
};

/**
 * Format a Date as a value for <input type="datetime-local"> in LOCAL time.
 * (`toISOString().slice(0,16)` is subtly wrong here — it emits UTC, which for
 * IST users shifts the min/max bounds by 5½ hours.)
 */
export const toLocalInputValue = (date) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
};

/** min attribute for booking datetime-local inputs (now + 1h, local time). */
export const bookingMinInput = () => toLocalInputValue(new Date(Date.now() + BOOKING_MIN_LEAD_MS));

/** max attribute for booking datetime-local inputs (now + 30 days, local time). */
export const bookingMaxInput = () =>
  toLocalInputValue(new Date(Date.now() + BOOKING_WINDOW_DAYS * 24 * 60 * 60 * 1000));

/**
 * Validate one datetime-local value against the booking window.
 * Returns null when valid, otherwise a human-readable reason.
 */
export const slotProblem = (value) => {
  const d = new Date(value);
  if (isNaN(d)) return "isn't a valid date";
  if (d.getTime() <= Date.now()) return "is in the past";
  if (d.getTime() < Date.now() + BOOKING_MIN_LEAD_MS) {
    return "is less than 1 hour from now";
  }
  if (d.getTime() > Date.now() + BOOKING_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
    return `is beyond the next ${BOOKING_WINDOW_DAYS} days`;
  }
  return null;
};
