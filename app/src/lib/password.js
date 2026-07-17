// Shared password policy — mirrors the backend's SignupRequest validation:
// 8+ chars with at least one uppercase letter, one lowercase letter, and one
// special (non-alphanumeric) character.

export const PASSWORD_HINT =
  "Min 8 chars with an uppercase letter, a lowercase letter, and a special character.";

/** Returns a list of everything wrong with the password (empty = valid). */
export const passwordErrors = (pw) => {
  if (!pw) return ["Password is required"];
  const errs = [];
  if (pw.length < 8) errs.push("Password must be at least 8 characters");
  if (!/[a-z]/.test(pw)) errs.push("Password must include a lowercase letter");
  if (!/[A-Z]/.test(pw)) errs.push("Password must include an uppercase letter");
  if (!/[^A-Za-z0-9]/.test(pw)) errs.push("Password must include a special character (e.g. ! @ # $)");
  return errs;
};

/** Returns the first problem as a single message, or null when valid. */
export const passwordError = (pw) => passwordErrors(pw)[0] || null;
