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

  const login = useCallback(async (email, password) => {
    const res = await api.post("/api/auth/login", { email, password });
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
    setUser(res.user);
    return res.user;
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
    <AuthContext.Provider value={{ user, ready, login, signup, loginGoogle, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
