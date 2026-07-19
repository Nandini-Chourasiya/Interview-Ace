/**
 * Auth context — manages user session state.
 *
 * Token security model:
 *  - accessToken:  stored in module-scope memory only (immune to XSS reads)
 *  - refreshToken: stored in localStorage (survives page reload)
 *
 * Production hardening:
 *  - When the backend supports it, migrate refreshToken to an HttpOnly;Secure;SameSite=Strict
 *    cookie set via `Set-Cookie` response header. This eliminates localStorage XSS risk.
 *  - The API client (lib/api.js) will need to send `credentials: "include"` on refresh calls.
 */
import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, tokenStore } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(tokenStore.user);
  // Not "ready" until we've validated/restored the session if any token material exists.
  const [ready, setReady] = useState(!tokenStore.access && !tokenStore.refresh);

  // Validate/restore session on mount. On a hard page load the in-memory access
  // token is gone but the refresh token persists — /api/me will transparently
  // refresh and give us a fresh profile.
  useEffect(() => {
    let cancelled = false;
    if (!tokenStore.access && !tokenStore.refresh) { setReady(true); return; }
    api.get("/api/me")
      .then((me) => { if (!cancelled) { setUser(me); tokenStore.set({ user: me }); } })
      .catch(() => { if (!cancelled) { tokenStore.clear(); setUser(null); } })
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, []);

  // When a token refresh fails irrecoverably (expired / revoked elsewhere),
  // clear local user state so ProtectedRoute bounces to /login.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  /**
   * Password step of sign-in. Regular accounts get an OTP challenge back
   * ({ otpRequired, challengeId, email }) — finish with verifyLoginOtp().
   * Admins (and a stale backend that predates OTP) return tokens directly,
   * in which case the signed-in user object is returned.
   */
  const login = useCallback(async (email, password) => {
    const res = await api.post("/api/auth/login", { email, password });
    if (res?.otpRequired) return res; // caller shows the code-entry step
    const auth = res?.auth || res;    // new shape nests tokens; old backend returns them flat
    tokenStore.set(auth);
    setUser(auth.user);
    return auth.user;
  }, []);

  /** Exchanges the sign-in challenge + emailed 6-digit code for a session. */
  const verifyLoginOtp = useCallback(async (challengeId, code) => {
    const res = await api.post("/api/auth/login/otp", { challengeId, code });
    tokenStore.set(res);
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async ({ email, password, name, role }) => {
    const res = await api.post("/api/auth/signup", { email, password, name, role });
    tokenStore.set(res);
    setUser(res.user);
    return res.user;
  }, []);

  const loginGoogle = useCallback(async (idToken, role) => {
    const res = await api.post("/api/auth/google", { idToken, role });
    tokenStore.set(res);
    // The auth response carries only a slim user summary. Fetch the full
    // profile so callers can tell whether onboarding is complete.
    let me = res.user;
    try { me = await api.get("/api/me"); } catch {}
    tokenStore.set({ user: me });
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (tokenStore.refresh) await api.post("/api/auth/logout", { refreshToken: tokenStore.refresh });
    } catch {}
    tokenStore.clear();
    setUser(null);
  }, []);

  const refreshMe = useCallback(async () => {
    const me = await api.get("/api/me");
    tokenStore.set({ user: me });
    setUser(me);
    return me;
  }, []);

  return (
    <AuthContext.Provider value={{ user, ready, login, verifyLoginOtp, signup, loginGoogle, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * True when the user object (a full /api/me response — it carries the
 * developer/professional profile keys) shows onboarding was never completed.
 * Slim auth summaries (no profile keys) return false: completeness unknown.
 */
export function needsOnboarding(u) {
  if (!u?.role) return false;
  const role = String(u.role).toUpperCase();
  if (role === "DEVELOPER" && "developer" in u) {
    // Check fields the developer wizard is guaranteed to persist (domain,
    // experience level, bio are required steps). targetRole/headline are
    // optional — keying on them alone bounced fully-onboarded users back
    // into the wizard forever.
    const d = u.developer;
    return !(d?.domain || d?.currentLevel || d?.bio || d?.targetRole || d?.headline);
  }
  if (role === "PROFESSIONAL" && "professional" in u) {
    return !u.professional?.headline;
  }
  return false;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
