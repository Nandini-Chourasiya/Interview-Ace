import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Logo } from "@/components/ui/Logo";
import { Avatar } from "@/components/ui/Avatar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { MetaTag } from "@/components/ui/MetaTag";
import { UnreadBadge } from "@/components/ui/UnreadBadge";
import { cn } from "@/lib/cn";
import { useRole } from "@/hooks/useRole";
import { api } from "@/lib/api";
import { subscribe } from "@/lib/stomp";
import { useAuth } from "@/lib/auth";

const relTime = (iso) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};

const DEV_NAV = [
  { label: "Dashboard", to: "/dashboard/developer", icon: "home" },
  { label: "AI Interview", to: "/interview/ai", icon: "spark" },
  { label: "Stranger Match", to: "/interview/stranger", icon: "users" },
  { label: "GD Rooms", to: "/gd/rooms", icon: "discuss" },
  { label: "Professionals", to: "/professionals", icon: "briefcase" },
  { label: "My Sessions", to: "/sessions", icon: "calendar" },
  { label: "Community", to: "/community", icon: "message" },
  { label: "Leaderboard", to: "/leaderboard", icon: "trophy" },
];

const PRO_NAV = [
  { label: "Dashboard", to: "/dashboard/professional", icon: "home" },
  { label: "Requests", to: "/requests", icon: "inbox", badgeKey: "requests" },
  { label: "My Sessions", to: "/sessions", icon: "calendar" },
  { label: "Earnings", to: "/earnings", icon: "wallet" },
  { label: "Community", to: "/community", icon: "message" },
  { label: "My Profile", to: "/profile/me", icon: "user" },
];

// An admin normally lives in the admin console, which has its own tab bar. This
// shell is only reached when they open a user-facing page (their own profile,
// account settings), so it just needs a way back — duplicating the console's
// tabs here would be a second, competing navigation.
const ADMIN_NAV = [
  { label: "Admin console", to: "/admin", icon: "home" },
];

const Icon = ({ name, size = 17 }) => {
  const props = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round" };
  switch (name) {
    case "home": return <svg {...props}><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M9 22V12h6v10"/></svg>;
    case "spark": return <svg {...props}><path d="M12 2v6m0 8v6M4.93 4.93l4.24 4.24m5.66 5.66l4.24 4.24M2 12h6m8 0h6M4.93 19.07l4.24-4.24m5.66-5.66l4.24-4.24"/></svg>;
    case "users": return <svg {...props}><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>;
    case "briefcase": return <svg {...props}><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16"/></svg>;
    case "calendar": return <svg {...props}><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>;
    case "message": return <svg {...props}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>;
    case "discuss": return <svg {...props}><path d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586"/><path d="M15 4H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l4-4h4a2 2 0 002-2V6a2 2 0 00-2-2z"/></svg>;
    case "trophy": return <svg {...props}><path d="M6 9H4.5a2.5 2.5 0 010-5H6m12 5h1.5a2.5 2.5 0 000-5H18m-12 0v6a6 6 0 0012 0V4M9 22h6M12 17v5"/></svg>;
    case "target": return <svg {...props}><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>;
    case "inbox": return <svg {...props}><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z"/></svg>;
    case "clock": return <svg {...props}><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>;
    case "wallet": return <svg {...props}><path d="M20 12V8H6a2 2 0 010-4h12v4"/><path d="M4 6v12c0 1.1.9 2 2 2h14v-4"/><path d="M18 12a2 2 0 000 4h4v-4z"/></svg>;
    case "user": return <svg {...props}><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
    case "search": return <svg {...props}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>;
    case "bell": return <svg {...props}><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>;
    case "settings": return <svg {...props}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h0a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51h0a1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v0a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>;
    case "logout": return <svg {...props}><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>;
    default: return <svg {...props}><circle cx="12" cy="12" r="10"/></svg>;
  }
};

const SIDEBAR_KEY = "ia.sidebarCollapsed";

/**
 * Hover label for a collapsed rail item. Rendered inside the link (which is
 * `group relative`) and revealed on group-hover/group-focus.
 *
 * aria-hidden because the item already carries its accessible name via the
 * sr-only label — announcing it twice would be worse than not at all.
 */
const NavTip = ({ label }) => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-lg border border-line bg-bg-elevated px-2.5 py-1.5 text-[12px] text-ink opacity-0 shadow-[0_12px_30px_-15px_rgba(0,0,0,0.18)] transition-[opacity,transform] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 lg:block"
  >
    {label}
  </span>
);

export const AppShell = ({ children, role: roleProp, title, subtitle, action }) => {
  const storedRole = useRole();
  const { logout, user: authUser } = useAuth();
  const role = roleProp || (authUser?.role ? authUser.role.toLowerCase() : storedRole);
  // Admins previously fell through to DEV_NAV, so an administrator was shown
  // "AI Interview", "Stranger Match" and the rest as if they were a developer.
  const nav = role === "admin" ? ADMIN_NAV : role === "professional" ? PRO_NAV : DEV_NAV;

  const initialsOf = (n) => {
    if (!n) return "??";
    const parts = n.trim().split(/\s+/);
    return parts.length === 1
      ? parts[0].slice(0, 2).toUpperCase()
      : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };
  const user = {
    name: authUser?.name || (role === "admin" ? "Admin" : role === "professional" ? "Professional" : "Developer"),
    initials: initialsOf(authUser?.name),
    // An admin was labelled "Developer" here for the same reason the nav was
    // wrong — the ternary had no admin branch.
    subline: role === "admin"
      ? "Administrator"
      : role === "professional"
      ? (authUser?.professional?.headline
          ? `${authUser.professional.headline}${authUser.professional.company ? " · " + authUser.professional.company : ""}`
          : "Professional")
      : `Developer${authUser?.developer?.level ? " · Lv " + authUser.developer.level : ""}`,
    color: "#d6f33d",
    avatarUrl: authUser?.avatarUrl,
  };
  const location = useLocation();
  const navTo = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Desktop rail collapse. Read synchronously in the initialiser so the first
  // paint already has the right width — reading it in an effect would render
  // expanded, then snap narrow (a visible flicker on every navigation).
  // Collapse is a desktop concept only: below `lg` the sidebar is a drawer, so
  // every collapsed style below is `lg:`-prefixed and mobile is untouched.
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === "1"; } catch { return false; }
  });
  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      try { localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0"); } catch { /* private mode */ }
      return next;
    });
  };
  const navListRef = useRef(null);
  const [indicator, setIndicator] = useState({ top: 0, height: 0 });
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [notifs, setNotifs] = useState([]);
  const [searchHits, setSearchHits] = useState({ professionals: [], posts: [], topics: [] });
  const [pendingRequests, setPendingRequests] = useState(0);
  const popRef = useRef(null);
  const unreadCount = notifs.filter((n) => n.unread).length;
  const badgeCounts = { requests: pendingRequests };

  // Professionals: live count of incoming (pending) session requests for the nav badge
  useEffect(() => {
    if (role !== "professional") return;
    let cancelled = false;
    api.get("/api/sessions/requests/incoming?size=50")
      .then((res) => {
        if (cancelled) return;
        const pending = (res.content || []).filter((r) => r.status === "PENDING").length;
        setPendingRequests(pending);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [role]);

  // Fetch notifications + subscribe to real-time push
  useEffect(() => {
    let cancelled = false;
    let unsub;
    (async () => {
      try {
        const res = await api.get("/api/notifications?size=15");
        if (cancelled) return;
        setNotifs((res.content || []).map((n) => ({
          id: n.id, type: n.type?.toLowerCase() || "system",
          title: n.title, body: n.body,
          time: relTime(n.createdAt), unread: n.unread, url: n.url,
        })));
        unsub = await subscribe("/user/queue/notifications", (dto) => {
          setNotifs((arr) => [{
            id: dto.id, type: dto.type?.toLowerCase() || "system",
            title: dto.title, body: dto.body,
            time: "just now", unread: dto.unread !== false, url: dto.url,
          }, ...arr].slice(0, 30));
        });
      } catch (e) { /* offline-mode */ }
    })();
    return () => { cancelled = true; unsub?.(); };
  }, []);

  // Live search debounced
  useEffect(() => {
    if (!query || !query.trim()) { setSearchHits({ professionals: [], posts: [], topics: [] }); return; }
    const t = setTimeout(async () => {
      try {
        const res = await api.get(`/api/search?q=${encodeURIComponent(query)}`);
        setSearchHits({
          professionals: res.professionals || [],
          posts: res.posts || [],
          topics: res.topics || [],
        });
      } catch {}
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  const doLogout = async () => {
    await logout();
    navTo("/login");
  };

  useEffect(() => {
    const onClick = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    };
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setSearchOpen(true); setNotifOpen(false); }
      if (e.key === "Escape") { setSearchOpen(false); setNotifOpen(false); }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => {
    const list = navListRef.current;
    if (!list) return;
    const active = list.querySelector("[data-active='true']");
    if (!active) {
      setIndicator((s) => ({ ...s, height: 0 }));
      return;
    }
    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    setIndicator({
      top: activeRect.top - listRect.top + activeRect.height * 0.2,
      height: activeRect.height * 0.6,
    });
  }, [location.pathname, role]);

  // All three backend buckets — the old code rendered only professionals and
  // silently discarded post/topic hits, so search looked permanently broken.
  const toItem = (h, fallbackUrl) => ({
    id: `${h.type}-${h.id}`,
    name: h.title,
    initials: (h.title || "?").split(/\s+/).map((s) => s[0]).slice(0, 2).join("").toUpperCase(),
    headline: h.subtitle || "",
    url: h.url || fallbackUrl,
    color: h.type === "professional" ? "#d6f33d" : h.type === "post" ? "#b8a3ff" : "#ffb59a",
  });
  const searchSections = [
    { label: "Professionals", items: (searchHits.professionals || []).map((h) => toItem(h, `/profile/${h.id}`)) },
    // Posts always link to /community — the app has no /community/{id} route,
    // so the backend's per-post URL would 404.
    { label: "Community posts", items: (searchHits.posts || []).map((h) => toItem({ ...h, url: null }, "/community")) },
    { label: "GD topics", items: (searchHits.topics || []).map((h) => toItem(h, "/gd/rooms")) },
  ].filter((s) => s.items.length > 0);
  const totalHits = searchSections.reduce((n, s) => n + s.items.length, 0);

  return (
    // --sidebar-w is the single source of truth for the rail. It feeds the
    // #app-sidebar rule in index.css (>=1024px only); the main column takes
    // whatever is left via flex, so no other value tracks it. Below 1024px the
    // rule doesn't apply and the rail stays a fixed-position drawer.
    <div className="flex h-[100dvh] overflow-hidden bg-bg" style={{ "--sidebar-w": collapsed ? "72px" : "264px" }}>
      {/* Sidebar */}
      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={cn(
          // w-[260px] stays unconditional so the mobile drawer is always full
          // width; only the lg width collapses.
          "fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-line bg-bg transition-transform duration-280 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className={cn(
          "flex h-[72px] items-center justify-between border-b border-line px-5",
          collapsed && "lg:justify-center lg:px-0"
        )}>
          {/* Collapsed rail is 72px — too narrow for the wordmark, so on desktop
              the logo drops out entirely and the collapse toggle below is the
              only child left, centred by the container's lg:justify-center.
              Mobile is a full-width drawer, so the logo always stays there. */}
          <Link
            to="/"
            className={cn("flex items-center", collapsed && "lg:hidden")}
            aria-label="InterviewAce home"
          >
            <Logo size="md" />
          </Link>
          {/* Mobile drawer close. Shares the trailing slot with the desktop
              collapse toggle below — this one is lg:hidden, that one is
              hidden lg:flex, so exactly one of the two ever shows. */}
          <button
            className="pill flex h-11 w-11 shrink-0 items-center justify-center border border-line text-ink-3 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
          {/* Desktop rail toggle. It belongs to the sidebar and is rendered
              here only — the page header carries page content exclusively, so
              the control never migrates out of the rail when it collapses. */}
          <button
            onClick={toggleCollapsed}
            className="pill hidden h-11 w-11 shrink-0 items-center justify-center border border-line text-ink-3 transition-colors hover:border-line-strong hover:text-ink lg:flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M9 3v18" />
            </svg>
          </button>
        </div>

        <nav className={cn("flex-1 overflow-y-auto px-3 py-5", collapsed && "lg:px-2")}>
          <MetaTag className={cn("px-3 mb-3 block", collapsed && "lg:hidden")}>Main</MetaTag>
          <ul ref={navListRef} className="relative space-y-0.5">
            <span
              className="nav-indicator"
              style={{
                top: indicator.top,
                height: indicator.height,
                opacity: indicator.height ? 1 : 0,
                transform: "translateX(-12px)",
              }}
            />
            {nav.map((item) => {
              const active = location.pathname === item.to || location.pathname.startsWith(item.to + "/");
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    data-active={active ? "true" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] transition-all duration-200",
                      active ? "bg-bg-tinted text-ink font-medium" : "text-ink-2 hover:bg-bg-tinted/50 hover:text-ink",
                      collapsed && "lg:justify-center lg:px-0"
                    )}
                  >
                    {(() => {
                      const count = item.badgeKey ? badgeCounts[item.badgeKey] : item.badge;
                      return (
                        <>
                          <span className="relative shrink-0">
                            <Icon name={item.icon} />
                            {/* Collapsed: the count pill has nowhere to sit, so the
                                existing dot variant marks the icon instead. */}
                            {collapsed && count > 0 && (
                              <span className="hidden lg:block"><UnreadBadge count={count} dot ringColor="var(--bg)" /></span>
                            )}
                          </span>
                          {/* sr-only, not hidden: the label must stay in the
                              accessibility tree once it is visually gone. */}
                          <span className={cn("flex-1", collapsed && "lg:sr-only")}>{item.label}</span>
                          {count > 0 && (
                            <span className={cn("pill bg-danger px-2 py-0.5 font-mono text-[10px] text-white", collapsed && "lg:hidden")}>{count}</span>
                          )}
                          {collapsed && <NavTip label={item.label} />}
                        </>
                      );
                    })()}
                  </Link>
                </li>
              );
            })}
          </ul>

          <MetaTag className={cn("px-3 mb-3 mt-7 block", collapsed && "lg:hidden")}>Account</MetaTag>
          <ul className={cn("space-y-0.5", collapsed && "lg:mt-7")}>
            <li>
              <Link to="/settings" className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] text-ink-2 hover:bg-bg-tinted/50 hover:text-ink", collapsed && "lg:justify-center lg:px-0")}>
                <Icon name="settings" />
                <span className={collapsed ? "lg:sr-only" : undefined}>Settings</span>
                {collapsed && <NavTip label="Settings" />}
              </Link>
            </li>
            <li>
              <button onClick={doLogout} className={cn("group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] text-ink-2 hover:bg-bg-tinted/50 hover:text-ink", collapsed && "lg:justify-center lg:px-0")}>
                <Icon name="logout" />
                <span className={collapsed ? "lg:sr-only" : undefined}>Sign out</span>
                {collapsed && <NavTip label="Sign out" />}
              </button>
            </li>
          </ul>
        </nav>

        <div className="border-t border-line p-3">
          {/* ThemeToggle lives OUTSIDE the profile link — clicking it must only
              switch the theme, never navigate to the profile page. */}
          {/* Collapsed: avatar and theme toggle stack vertically so both stay
              reachable in a 76px rail. */}
          <div className={cn(
            "flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-bg-tinted/50 transition-colors",
            collapsed && "lg:flex-col lg:gap-2 lg:px-0"
          )}>
            <Link
              to="/profile/me"
              className={cn("group relative flex min-w-0 flex-1 items-center gap-3", collapsed && "lg:flex-none lg:justify-center")}
              aria-label={collapsed ? `Profile — ${user.name}` : undefined}
            >
              <Avatar initials={user.initials} src={user.avatarUrl} color={user.color} size="md" online />
              <div className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
                <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
                <p className="truncate text-[11.5px] text-ink-3">{user.subline}</p>
              </div>
              {collapsed && <NavTip label={user.name} />}
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)} />}

      {/* Main */}
      {/* flex-1 + min-w-0: width is the remainder after the rail. min-w-0 is
          required — a flex item's default min-width:auto refuses to shrink
          below its content, which would push the layout wider than the shell. */}
      <div id="app-main" className="flex flex-col flex-1 min-w-0 overflow-y-auto">
        {/* ── Email verification banner ─────────────────────────────────── */}
        {authUser && authUser.emailVerified === false && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 border-b border-warning/30 bg-warning/10 px-5 py-3 text-[13px] text-warning"
          >
            <span>
              ⚠ <strong>Verify your email</strong> — check your inbox for a link from InterviewAce.
              Some features are restricted until verified.
            </span>
            <button
              onClick={async () => {
                try { await api.post("/api/auth/send-verification"); }
                catch {}
              }}
              className="eyebrow text-warning underline underline-offset-4 hover:opacity-80 shrink-0 whitespace-nowrap"
            >
              Resend email
            </button>
          </div>
        )}

        <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-xl shrink-0">
          <div className="flex h-[72px] items-center gap-4 px-5 lg:px-10">
            <button
              className="pill flex h-11 w-11 items-center justify-center border border-line text-ink lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="app-sidebar"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
            </button>
            {/* No sidebar control here by design — the rail owns its own
                collapse toggle (see the sidebar header). This header shows page
                content only: title, subtitle, search, notifications, action. */}
            <div className="flex-1">
              {title && title.trim() && <h1 className="text-[18px] font-medium text-ink leading-tight">{title}</h1>}
              {subtitle && subtitle.trim() && <p className="text-[12.5px] text-ink-3">{subtitle}</p>}
            </div>
            {/* Always visible: the notification bell must stay reachable on every
                width. Only the wide search field is desktop-only (below). */}
            <div className="flex items-center gap-2 relative" ref={popRef}>
              <button onClick={() => { setSearchOpen((v) => !v); setNotifOpen(false); }} className="pill hidden lg:flex h-9 items-center gap-2 border border-line bg-bg-elevated px-3 text-[12.5px] text-ink-3 hover:border-line-strong transition-colors w-[240px] justify-start">
                <Icon name="search" size={14} />
                <span>Search anything…</span>
                <span className="ml-auto eyebrow rounded bg-bg-tinted px-1.5 py-0.5 text-ink-4">⌘K</span>
              </button>
              <button onClick={() => { setNotifOpen((v) => !v); setSearchOpen(false); }} className="pill relative flex h-9 w-9 items-center justify-center border border-line text-ink-2 hover:border-line-strong" aria-label="Notifications">
                <Icon name="bell" size={15} />
                {unreadCount > 0 && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-danger anim-pulse-dot" />}
              </button>

              {searchOpen && (
                <div className="absolute right-0 top-12 z-30 w-[min(420px,calc(100vw-32px))] rounded-2xl border border-line bg-bg-elevated shadow-[0_30px_60px_-20px_rgba(0,0,0,0.25)] overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-line px-4 py-3">
                    <Icon name="search" size={15} />
                    <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people, skills, sessions…" className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink-4 focus:outline-none" />
                    <span className="eyebrow rounded bg-bg-tinted px-1.5 py-0.5 text-ink-4">ESC</span>
                  </div>
                  <div className="max-h-[360px] overflow-y-auto p-2">
                    {!query.trim() ? (
                      <p className="px-3 py-4 text-center text-[13px] text-ink-3">Type to search professionals, posts and GD topics.</p>
                    ) : totalHits === 0 ? (
                      <p className="px-3 py-6 text-center text-[13px] text-ink-3">No matches for &ldquo;{query}&rdquo;.</p>
                    ) : searchSections.map((section) => (
                      <div key={section.label}>
                        <p className="eyebrow text-ink-3 px-3 py-2">{section.label}</p>
                        {section.items.map((p) => (
                          <Link
                            key={p.id}
                            to={p.url}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-bg-tinted/60 transition-colors"
                          >
                            <Avatar initials={p.initials} color={p.color} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13.5px] text-ink">{p.name}</p>
                              <p className="truncate text-[11.5px] text-ink-3">{p.headline}</p>
                            </div>
                            <span className="eyebrow text-ink-4">→</span>
                          </Link>
                        ))}
                      </div>
                    ))}
                    <div className="my-2 h-px bg-line" />
                    <p className="eyebrow text-ink-3 px-3 py-2">Quick links</p>
                    {/* Role-scoped: a professional must never be offered developer
                        actions (e.g. "Start AI interview") that flip the app into
                        the developer experience. */}
                    {(role === "admin" ? [
                      { to: "/admin", label: "Admin console" },
                      { to: "/admin?tab=users", label: "Users" },
                      { to: "/admin?tab=payments", label: "Payments & refunds" },
                      { to: "/admin?tab=audit", label: "Audit log" },
                    ] : role === "professional" ? [
                      { to: "/requests", label: "View session requests" },
                      { to: "/sessions", label: "My sessions" },
                      { to: "/earnings", label: "Earnings" },
                      { to: "/community", label: "Community" },
                    ] : [
                      { to: "/interview/ai", label: "Start AI interview" },
                      { to: "/professionals", label: "Browse professionals" },
                      { to: "/leaderboard", label: "Leaderboard" },
                      { to: "/community", label: "Community" },
                    ]).map((q) => (
                      <Link key={q.to} to={q.to} onClick={() => setSearchOpen(false)} className="block rounded-xl px-3 py-2 text-[13px] text-ink-2 hover:bg-bg-tinted/60 hover:text-ink">{q.label}</Link>
                    ))}
                  </div>
                </div>
              )}

              {notifOpen && (
                <div className="absolute right-0 top-12 z-30 w-[min(380px,calc(100vw-32px))] rounded-2xl border border-line bg-bg-elevated shadow-[0_30px_60px_-20px_rgba(0,0,0,0.25)] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <p className="text-[14px] font-medium text-ink">Notifications {unreadCount > 0 && <span className="ml-1 pill bg-brand-emerald/15 px-1.5 py-0.5 text-[10px] text-brand-emerald">{unreadCount}</span>}</p>
                    <button
                      onClick={async () => { try { await api.put("/api/notifications/read-all"); } catch {} setNotifs((arr) => arr.map((n) => ({ ...n, unread: false }))); }}
                      className="eyebrow text-ink-3 hover:text-ink disabled:opacity-40"
                      disabled={unreadCount === 0}
                    >Mark all read</button>
                  </div>
                  <ul className="max-h-[420px] overflow-y-auto divide-y divide-line">
                    {notifs.map((n, i) => (
                      <li
                        key={i}
                        onClick={async () => { try { await api.put(`/api/notifications/${n.id}/read`); } catch {} setNotifs((arr) => arr.map((x, j) => j === i ? { ...x, unread: false } : x)); if (n.url) navTo(n.url); }}
                        className="cursor-pointer flex items-start gap-3 px-4 py-3 hover:bg-bg-tinted/40 transition-colors"
                      >
                        <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full transition-colors", n.unread ? "bg-brand-emerald" : "bg-line")} />
                        <div className="min-w-0 flex-1">
                          <p className={cn("text-[13px] leading-[1.45]", n.unread ? "font-medium text-ink" : "text-ink-2")}>{n.title}</p>
                          <p className="text-[12px] text-ink-3">{n.body}</p>
                          <p className="mt-0.5 eyebrow text-ink-4">{n.time}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="border-t border-line px-4 py-2.5 text-center">
                    <button onClick={() => { setNotifOpen(false); navTo("/sessions"); }} className="eyebrow text-ink-3 hover:text-ink">View all activity →</button>
                  </div>
                </div>
              )}
            </div>
            {action}
          </div>
        </header>

        <main className="px-5 py-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
};
