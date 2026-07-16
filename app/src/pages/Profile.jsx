import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { cn } from "@/lib/cn";
// PROFESSIONALS mock removed — every page now uses live API data
import { useRole } from "@/hooks/useRole";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";

const initialsOf = (n) => {
  if (!n) return "??";
  const parts = n.trim().split(/\s+/);
  return parts.length === 1 ? parts[0].slice(0, 2).toUpperCase() : (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676", "#15163b"];
const colorFor = (id) => COLORS[(Number(id) || 0) % COLORS.length];

const TABS = ["About", "Skills", "Reviews", "Availability"];

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const copyProfileLink = async (id) => {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/profile/${id ?? "me"}`);
    const { toast } = await import("@/components/ui/Toast");
    toast.info("Profile link copied to clipboard.");
  } catch { /* clipboard unavailable */ }
};

const fmtReviewDate = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

// Self profile is fully derived from authUser in fromAuthUser()

const fromAuthUser = (u) => {
  if (!u) return null;
  const isPro = u.role === "PROFESSIONAL";
  const profile = isPro ? (u.professional || {}) : (u.developer || {});
  return {
    id: "me",
    name: u.name || "—",
    initials: initialsOf(u.name),
    headline: profile.headline || (isPro ? "Professional" : "Developer"),
    company: profile.company || (isPro ? "" : "Self-learning"),
    experience: profile.experienceYears || 0,
    rating: profile.ratingAvg ? Number(profile.ratingAvg) : 0,
    reviews: profile.reviewCount || 0,
    rate: profile.hourlyRatePaise ? Math.round(profile.hourlyRatePaise / 100) : 0,
    online: true,
    verified: profile.verified || false,
    skills: Array.from(profile.skills || []),
    domain: profile.domain || "",
    langs: Array.from(profile.languages || []),
    responseRate: profile.responseRatePct || 0,
    responseMin: profile.avgResponseMin || 0,
    bio: profile.bio || "",
    color: colorFor(u.id),
    avatarUrl: u.avatarUrl,
    linkedinUrl: profile.linkedinUrl,
    githubUrl: profile.githubUrl,
    portfolioUrl: profile.portfolioUrl,
    targetRole: profile.targetRole,
    currentLevel: profile.currentLevel,
    level: profile.level,
    xp: profile.xp,
    streakDays: profile.streakDays,
    totalSessions: profile.totalSessions,
    resumeUrl: profile.resumeUrl,
  };
};

export const Profile = () => {
  const { userId } = useParams();
  const role = useRole();
  const { user: authUser } = useAuth();
  const isMe = !userId || userId === "me";
  const [otherUser, setOtherUser] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [availability, setAvailability] = useState([]); // [{day,hour,status}]
  const [stats, setStats] = useState(null); // real session counters for self

  useEffect(() => {
    if (!isMe) return;
    let cancelled = false;
    api.get("/api/me/stats")
      .then((s) => { if (!cancelled) setStats(s); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isMe]);

  // For other users — fetch from /api/professionals/{id} (or pro list fallback)
  useEffect(() => {
    if (isMe || !userId) return;
    let cancelled = false;
    api.get(`/api/professionals/${userId.replace(/^p/, "")}`)
      .then((d) => { if (!cancelled) setOtherUser(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [userId, isMe]);

  // Fetch real reviews for whichever professional this profile belongs to
  useEffect(() => {
    const proId = isMe ? authUser?.id : userId?.replace(/^p/, "");
    if (!proId) return;
    let cancelled = false;
    api.get(`/api/professionals/${proId}/reviews?size=20`)
      .then((res) => { if (!cancelled) setReviews(res.content || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isMe, userId, authUser?.id]);

  // Fetch real availability (self only — own weekly grid)
  useEffect(() => {
    if (!isMe) return;
    let cancelled = false;
    api.get("/api/me/availability")
      .then((res) => { if (!cancelled) setAvailability(res.slots || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isMe]);

  let p;
  if (isMe) {
    p = fromAuthUser(authUser) || { id: "me", name: "Loading…", initials: "??", headline: "", color: "#d6f33d", skills: [], langs: [], bio: "", company: "", experience: 0, rating: 0, reviews: 0, rate: 0, domain: "", responseRate: 0, responseMin: 0, online: true, verified: false };
  } else if (otherUser) {
    p = {
      id: `p${otherUser.id}`,
      name: otherUser.name,
      initials: initialsOf(otherUser.name),
      headline: otherUser.headline || "",
      company: otherUser.company || "",
      experience: otherUser.experienceYears || 0,
      rating: otherUser.rating ? Number(otherUser.rating) : 0,
      reviews: otherUser.reviewCount || 0,
      rate: otherUser.hourlyRatePaise ? Math.round(otherUser.hourlyRatePaise / 100) : 0,
      online: otherUser.available,
      verified: otherUser.verified,
      skills: Array.from(otherUser.skills || []),
      domain: otherUser.domain || "",
      langs: Array.from(otherUser.languages || []),
      responseRate: otherUser.responseRatePct || 0,
      responseMin: otherUser.avgResponseMin || 0,
      bio: otherUser.bio || "",
      color: colorFor(otherUser.id),
      avatarUrl: otherUser.avatarUrl,
      linkedinUrl: otherUser.linkedinUrl,
      githubUrl: otherUser.githubUrl,
      portfolioUrl: otherUser.portfolioUrl,
    };
  } else {
    p = { id: userId || "?", name: "Not found", initials: "??", headline: "This professional couldn't be loaded.", color: "#888", skills: [], langs: [], bio: "", company: "", experience: 0, rating: 0, reviews: 0, rate: 0, domain: "", responseRate: 0, responseMin: 0, online: false, verified: false };
  }

  const [tab, setTab] = useState(0);

  return (
    <AppShell>
      {/* Cover */}
      <div className="relative -mx-5 -mt-6 lg:-mx-10 lg:-mt-10">
        <div className="h-40 lg:h-56 relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${p.color} 0%, var(--color-brand-navy) 100%)` }}>
          <div className="absolute inset-0 bg-grid opacity-20" />
        </div>

        <div className="px-5 lg:px-10">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-6">
            <div className="flex items-end gap-5">
              <Avatar initials={p.initials} src={p.avatarUrl} color={p.color} size="xl" online={p.online} className="!h-28 !w-28 !text-[24px] ring-4 ring-bg" />
              <div className="pb-2">
                <div className="flex items-center gap-2">
                  <h1 className="display text-[34px] leading-none">{p.name}</h1>
                  {p.verified && <span className="pill border border-brand-emerald/30 bg-brand-emerald/10 px-2 py-0.5 eyebrow text-brand-emerald">Verified</span>}
                </div>
                <p className="mt-1.5 text-[14.5px] text-ink-3">{p.headline}</p>
              </div>
            </div>

            <div className="flex gap-2 pb-2">
              {isMe ? (
                <>
                  <Button variant="outline" onClick={() => copyProfileLink(authUser?.id)}>Share profile</Button>
                  <Link to="/settings"><Button>Edit profile</Button></Link>
                </>
              ) : (
                <Link to={`/book/${String(p.id).replace(/^p/, "")}`}>
                  <Button>Book session →</Button>
                </Link>
              )}
            </div>
          </div>

          {/* Stats row */}
          <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-5 lg:gap-6">
            {(role === "professional" || !isMe
              ? [
                  { l: "Total sessions", v: stats?.totalSessions ?? p.reviews },
                  // Rating protection: a professional with no reviews yet reads
                  // as "New" instead of a discouraging zero.
                  { l: "Avg rating", v: p.reviews > 0 && p.rating ? `${p.rating}/5` : "New" },
                  { l: "Response rate", v: `${p.responseRate}%` },
                  { l: "Avg response", v: p.responseMin ? `${p.responseMin} min` : "—" },
                  { l: "Hourly rate", v: `₹${p.rate.toLocaleString()}` },
                ]
              : [
                  { l: "Total sessions", v: stats?.totalSessions ?? p.totalSessions ?? 0 },
                  { l: "Level", v: `Lv ${stats?.level ?? p.level ?? 1}` },
                  { l: "XP", v: (stats?.xp ?? p.xp ?? 0).toLocaleString() },
                  { l: "Streak", v: `${stats?.streakDays ?? p.streakDays ?? 0} days` },
                  { l: "Rank", v: stats?.rank ? `#${stats.rank}` : "Unranked" },
                ]
            ).map((s) => (
              <div key={s.l}>
                <p className="display text-[24px] leading-none">{s.v}</p>
                <p className="mt-1 eyebrow text-ink-3">{s.l}</p>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <nav className="mt-10 flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map((t, i) => (
              <button key={t} onClick={() => setTab(i)} className={cn("eyebrow whitespace-nowrap px-4 py-3 transition-colors", tab === i ? "text-ink border-b-2 border-ink -mb-px" : "text-ink-3 hover:text-ink")}>{t}</button>
            ))}
          </nav>

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3 anim-fade-up" key={tab}>
            <div className="lg:col-span-2">
              {tab === 0 && (
                <div className="space-y-10">
                  <div>
                    <p className="eyebrow text-ink-3">About</p>
                    {p.bio ? (
                      <p className="display mt-4 text-[19px] leading-[1.55] text-ink lg:text-[21px]">{p.bio}</p>
                    ) : (
                      <p className="mt-4 text-[15px] text-ink-3">
                        {isMe ? "Add a bio in Settings so developers know who they're booking." : "This professional hasn't added a bio yet."}
                      </p>
                    )}
                  </div>

                  {/* Real experience derived from profile fields */}
                  <div>
                    <p className="eyebrow text-ink-3 mb-4">Experience</p>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                      <Fact label="Current role" value={p.headline || "—"} />
                      {p.company && <Fact label="Company" value={p.company} />}
                      <Fact label="Years of experience" value={p.experience ? `${p.experience}+ yrs` : "—"} />
                      {p.domain && <Fact label="Primary domain" value={p.domain} />}
                      {p.langs.length > 0 && <Fact label="Languages" value={p.langs.join(", ")} />}
                      {role === "professional" && <Fact label="Sessions taken" value={String(p.reviews || 0)} />}
                    </div>
                    {isMe && (
                      <Link to="/settings" className="mt-4 inline-block eyebrow text-ink-3 hover:text-ink transition-colors">
                        Edit your details →
                      </Link>
                    )}
                  </div>

                  {/* Professional links collected during onboarding */}
                  {(p.linkedinUrl || p.githubUrl || p.portfolioUrl || p.resumeUrl) && (
                    <div>
                      <p className="eyebrow text-ink-3 mb-4">Links</p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: "LinkedIn", url: p.linkedinUrl },
                          { label: "GitHub", url: p.githubUrl },
                          { label: "Portfolio", url: p.portfolioUrl },
                          { label: "Resume", url: p.resumeUrl },
                        ].filter((l) => l.url).map((l) => (
                          <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer"
                            className="pill inline-flex items-center gap-2 border border-line bg-bg-elevated px-4 py-2 text-[13px] text-ink-2 hover:border-ink-3 hover:text-ink transition-colors">
                            {l.label}
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M7 17L17 7M7 7h10v10"/></svg>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 1 && (
                <div className="space-y-6">
                  <div>
                    <p className="eyebrow text-ink-3 mb-3">Core skills</p>
                    <div className="flex flex-wrap gap-2">
                      {p.skills.map((s) => (
                        <span key={s} className="pill bg-bg-tinted px-3 py-1.5 text-[13px] text-ink-2 inline-flex items-center gap-2">
                          <span className="h-1 w-1 rounded-full bg-brand-emerald" />
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="eyebrow text-ink-3 mb-3">Languages</p>
                    <div className="flex flex-wrap gap-2">
                      {p.langs.map((l) => (
                        <span key={l} className="pill border border-line bg-bg-elevated px-3 py-1.5 text-[13px] text-ink-2">{l}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 2 && (() => {
                const total = reviews.length;
                const avg = total ? (reviews.reduce((s, r) => s + (r.rating || 0), 0) / total) : (p.rating || 0);
                const dist = [5, 4, 3, 2, 1].map((star) => ({
                  star,
                  pct: total ? Math.round((reviews.filter((r) => Math.round(r.rating) === star).length / total) * 100) : 0,
                }));
                return (
                  <div className="space-y-6">
                    <header className="flex items-center justify-between border-b border-line pb-5">
                      <div>
                        <p className="display text-[32px] leading-none">{avg ? avg.toFixed(1) : "—"}</p>
                        <div className="mt-1 flex gap-0.5">
                          {Array.from({ length: 5 }).map((_, j) => (
                            <svg key={j} width="12" height="12" viewBox="0 0 24 24" fill={j < Math.round(avg) ? "var(--ink)" : "var(--line)"}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/></svg>
                          ))}
                        </div>
                        <p className="mt-2 eyebrow text-ink-3">Based on {total} review{total === 1 ? "" : "s"}</p>
                      </div>
                      {total > 0 && (
                        <div className="space-y-1 hidden lg:block">
                          {dist.map(({ star, pct }) => (
                            <div key={star} className="flex items-center gap-2">
                              <span className="eyebrow text-ink-3 w-6">{star}★</span>
                              <div className="h-1.5 w-40 overflow-hidden rounded-full bg-bg-tinted">
                                <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </header>

                    {total === 0 ? (
                      <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                        <p className="text-[14px] text-ink-2">No reviews yet.</p>
                        <p className="mt-1 eyebrow text-ink-4">{isMe ? "Reviews from developers you've coached will appear here." : "Be the first to book and review."}</p>
                      </div>
                    ) : (
                      <ul className="space-y-5">
                        {reviews.map((r) => (
                          <li key={r.id} className="rounded-2xl border border-line bg-bg-elevated p-5">
                            <div className="flex items-start gap-3">
                              <Avatar initials={initialsOf(r.raterName)} color={colorFor(r.raterId)} size="md" src={r.raterAvatarUrl} />
                              <div className="flex-1">
                                <div className="flex items-center justify-between">
                                  <p className="text-[14px] font-medium text-ink">{r.raterName || "Developer"}</p>
                                  <p className="eyebrow text-ink-4">{fmtReviewDate(r.createdAt)}</p>
                                </div>
                                <div className="mt-1 flex gap-0.5">
                                  {Array.from({ length: 5 }).map((_, j) => <svg key={j} width="11" height="11" viewBox="0 0 24 24" fill={j < (r.rating || 0) ? "var(--ink)" : "var(--line)"}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/></svg>)}
                                </div>
                                {r.body && <p className="mt-3 text-[13.5px] leading-[1.6] text-ink-2">&ldquo;{r.body}&rdquo;</p>}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })()}

              {tab === 3 && (() => {
                // Group real availability slots by day
                const byDay = DAY_LABELS.map((_, di) =>
                  availability
                    .filter((s) => s.day === di && s.status === "AVAILABLE")
                    .map((s) => String(s.hour).padStart(2, "0") + ":00")
                    .sort()
                );
                const hasAny = byDay.some((d) => d.length > 0);

                if (!isMe) {
                  return (
                    <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                      <p className="text-[14px] text-ink-2">Send a request to see this professional's open slots.</p>
                      <p className="mt-1 eyebrow text-ink-4">Availability is confirmed at booking time.</p>
                    </div>
                  );
                }

                return (
                  <div>
                    <div className="mb-5 flex items-center justify-between">
                      <p className="eyebrow text-ink-3">Your weekly availability</p>
                      <Link to="/schedule" className="eyebrow text-ink-3 hover:text-ink transition-colors">Edit schedule →</Link>
                    </div>
                    {!hasAny ? (
                      <div className="rounded-2xl border border-dashed border-line p-10 text-center">
                        <p className="text-[14px] text-ink-2">No open hours set yet.</p>
                        <Link to="/schedule"><Button size="sm" className="mt-3">Set your schedule</Button></Link>
                      </div>
                    ) : (
                      <div className="overflow-x-auto"><div className="grid min-w-[640px] grid-cols-7 gap-2 text-center">
                        {DAY_LABELS.map((d, di) => (
                          <div key={d} className="rounded-xl border border-line bg-bg-elevated p-3">
                            <p className="eyebrow text-ink-3">{d}</p>
                            <div className="mt-3 space-y-1.5">
                              {byDay[di].length === 0 ? (
                                <p className="eyebrow text-ink-4 py-1">—</p>
                              ) : (
                                byDay[di].map((t) => (
                                  <span key={t} className="block w-full pill px-2 py-1 text-[11px] font-mono bg-brand-emerald/20 text-brand-emerald">
                                    {t}
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        ))}
                      </div></div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Right side booking card */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              {isMe ? (
                <div className="rounded-3xl border border-line bg-bg-elevated p-6">
                  <p className="eyebrow text-ink-3">This is your public profile</p>
                  <p className="mt-3 text-[14px] leading-[1.55] text-ink-2">{role === "professional" ? "Developers see this when browsing pros. Keep it sharp." : "Your reviewers and matched peers see this. Add skills to get better matches."}</p>
                  <div className="mt-5 space-y-2">
                    <Link to="/settings"><Button className="w-full" size="lg">Edit profile</Button></Link>
                    <Button variant="outline" className="w-full" size="lg" onClick={() => copyProfileLink(authUser?.id)}>Copy share link</Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-3xl border border-line bg-bg-elevated p-6">
                  <p className="display text-[28px] leading-none">₹{p.rate.toLocaleString()}<span className="text-[14px] text-ink-3"> / hr</span></p>
                  <p className="mt-2 eyebrow text-ink-3">Most pros · 30, 45, 60 min sessions</p>

                  <div className="mt-5 space-y-2">
                    <Link to={`/book/${String(p.id).replace(/^p/, "")}`} className="block">
                      <Button className="w-full" size="lg">Request session →</Button>
                    </Link>
                  </div>

                  <ul className="mt-6 space-y-2 text-[13px] text-ink-2">
                    <li className="flex items-center gap-2"><Tick /> Free 24-hour rescheduling</li>
                    <li className="flex items-center gap-2"><Tick /> Recording optional, off by default</li>
                    <li className="flex items-center gap-2"><Tick /> 100% refund if session doesn&rsquo;t happen</li>
                  </ul>
                </div>
              )}
            </aside>
          </div>
        </div>
      </div>
    </AppShell>
  );
};

const Tick = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--color-brand-emerald)" strokeWidth="2.5" strokeLinecap="round"><path d="M20 6L9 17l-5-5"/></svg>;

const Fact = ({ label, value }) => (
  <div className="rounded-xl border border-line bg-bg-elevated p-4">
    <p className="eyebrow text-ink-4">{label}</p>
    <p className="mt-1.5 text-[14px] font-medium text-ink leading-snug">{value}</p>
  </div>
);
