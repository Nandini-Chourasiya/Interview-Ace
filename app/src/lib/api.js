// ─── API client ──────────────────────────────────────────────────────────────
// Security model:
//   - accessToken is stored IN MEMORY only (not localStorage) → immune to XSS reads
//   - refreshToken is stored in localStorage (needed to survive page reloads)
//   - user profile is stored in localStorage (non-sensitive, for fast first render)
//   - On 401: attempts a single token refresh, then clears auth state
// ─────────────────────────────────────────────────────────────────────────────

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

const REFRESH_KEY = "ia.refresh";
const USER_KEY    = "ia.user";

// In-memory access token — NOT in localStorage → XSS cannot steal it
let _accessToken = null;

export const tokenStore = {
  // Access token lives only in memory
  get access()  { return _accessToken; },
  set access(v) { _accessToken = v || null; },

  // Refresh token persisted across page reloads
  get refresh()  { return localStorage.getItem(REFRESH_KEY); },
  set refresh(v) { v ? localStorage.setItem(REFRESH_KEY, v) : localStorage.removeItem(REFRESH_KEY); },

  // User profile (non-sensitive; used for fast initial render before /api/me)
  get user() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); }
    catch { return null; }
  },
  set user(v) {
    v ? localStorage.setItem(USER_KEY, JSON.stringify(v))
      : localStorage.removeItem(USER_KEY);
  },

  // Convenience: set all at once from API response
  set({ accessToken, refreshToken, user } = {}) {
    if (accessToken)  this.access  = accessToken;
    if (refreshToken) this.refresh = refreshToken;
    if (user)         this.user    = user;
  },

  clear() {
    _accessToken = null;
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    // Also clear any legacy ia.access key that may exist from a previous session
    localStorage.removeItem("ia.access");
  },

  /** True if we have at least a refresh token (user was logged in before) */
  get hasSession() { return !!this.refresh; },
};

// ─── Migrate legacy localStorage access token (one-time cleanup) ─────────────
(function migrateLegacyToken() {
  const legacy = localStorage.getItem("ia.access");
  if (legacy) {
    _accessToken = legacy;
    localStorage.removeItem("ia.access");
  }
})();

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message || `HTTP ${status}`);
    this.status  = status;
    this.details = details;
  }
}

let refreshInFlight = null;

async function doFetch(path, opts = {}, { retry = true } = {}) {
  const isAbsolute = /^https?:\/\//.test(path);
  const url = isAbsolute ? path : `${API_URL}${path.startsWith("/") ? "" : "/"}${path}`;
  const isForm = opts.body instanceof FormData;

  const headers = {
    ...(isForm ? {} : { "Content-Type": "application/json" }),
    ...(opts.headers || {}),
  };

  // Proactive refresh: on a hard page load the in-memory access token is gone,
  // but the refresh token survives in localStorage. Restore the access token
  // BEFORE firing the request so authenticated calls don't race the AuthProvider.
  const isAuthPath = path.includes("/api/auth/");
  if (!tokenStore.access && tokenStore.refresh && !isAuthPath && retry) {
    await tryRefresh();
  }

  let access = tokenStore.access;
  if (access && !headers.Authorization) headers.Authorization = `Bearer ${access}`;

  // The backend may be a free-tier instance that sleeps when idle; the first
  // request after idle can fail (or its CORS preflight hits a cold-start page)
  // while it wakes (~30-60s). Retry network failures with backoff so the call
  // self-heals instead of surfacing a scary "Network error" on the first hit.
  let res;
  const NET_RETRY_DELAYS = [3000, 5000, 8000, 10000, 12000]; // ~38s total
  let netAttempt = 0;
  while (true) {
    try {
      res = await fetch(url, { ...opts, headers });
      break;
    } catch (e) {
      if (netAttempt >= NET_RETRY_DELAYS.length) {
        throw new ApiError(0, "Couldn't reach the server — it may be waking up. Please try again in a moment.", e.message);
      }
      await new Promise((r) => setTimeout(r, NET_RETRY_DELAYS[netAttempt]));
      netAttempt++;
    }
  }

  // Retry on 401/403/503 — the backend surfaces an unauthenticated access-denied
  // as 503 ("response already committed"), so we treat those as auth failures too.
  if ((res.status === 401 || res.status === 403 || res.status === 503)
      && retry && tokenStore.refresh && !isAuthPath) {
    const refreshed = await tryRefresh();
    if (refreshed) return doFetch(path, opts, { retry: false });
    if (res.status === 401) {
      tokenStore.clear();
      // Let React app react to the cleared auth state — don't hard-redirect
    }
  }

  if (res.status === 204 || res.status === 205) return null;

  const ct = res.headers.get("content-type") || "";
  let payload = null;
  if (ct.includes("application/json")) {
    payload = await res.json().catch(() => null);
  } else if (ct.startsWith("text/")) {
    payload = await res.text().catch(() => null);
  }

  if (!res.ok) {
    // Sanitize error message — don't expose raw server internals to the UI
    const raw = (payload && (payload.detail || payload.message || payload.error)) || res.statusText;
    const safe = typeof raw === "string" && raw.length < 300 ? raw : `Server error (${res.status})`;
    throw new ApiError(res.status, safe, payload);
  }

  return payload;
}

async function tryRefresh() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: tokenStore.refresh }),
      });
      if (!res.ok) {
        // Refresh token expired or revoked (e.g. logged in elsewhere) → session is dead.
        // Clear it and signal the app to send the user back to login.
        if (res.status === 401 || res.status === 403) {
          tokenStore.clear();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("auth:expired"));
          }
        }
        return false;
      }
      const body = await res.json();
      tokenStore.set(body);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * Ensure a usable access token is in memory, refreshing from the persisted
 * refresh token if necessary. Used by the STOMP client before opening the
 * WebSocket so its CONNECT frame carries a valid Bearer token.
 * Returns the access token string (or null if no session).
 */
export async function ensureAccessToken() {
  if (tokenStore.access) return tokenStore.access;
  if (tokenStore.refresh) {
    await tryRefresh();
    return tokenStore.access;
  }
  return null;
}

export const api = {
  get:    (path)        => doFetch(path, { method: "GET" }),
  post:   (path, body)  => doFetch(path, { method: "POST",   body: body == null ? undefined : JSON.stringify(body) }),
  put:    (path, body)  => doFetch(path, { method: "PUT",    body: body == null ? undefined : JSON.stringify(body) }),
  patch:  (path, body)  => doFetch(path, { method: "PATCH",  body: body == null ? undefined : JSON.stringify(body) }),
  del:    (path)        => doFetch(path, { method: "DELETE" }),
  upload: (path, file, fieldName = "file", extra = {}) => {
    const fd = new FormData();
    fd.append(fieldName, file);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return doFetch(path, { method: "POST", body: fd });
  },
  /**
   * Fetches a private file and returns a local object URL for it. Needed
   * wherever a file is shown in an <iframe>, <img> or new tab: those cannot
   * send an Authorization header, so the bytes are fetched here and handed
   * over as a blob: URL instead.
   *
   * The caller owns the returned URL and must URL.revokeObjectURL() it.
   */
  blobUrl: async (path) => {
    const token = await ensureAccessToken();
    const res = await fetch(`${API_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new ApiError(res.status, `Couldn't load file (${res.status})`);
    return URL.createObjectURL(await res.blob());
  },
};
