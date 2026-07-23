import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { Input } from "@/components/ui/Input";
import { Chip } from "@/components/ui/ChipSelect";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { subscribe } from "@/lib/stomp";
import { TiltCard } from "@/components/ui/TiltCard";

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676", "#15163b"];
const colorFor = (id) => COLORS[(Number(id) || 0) % COLORS.length];
const initials = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

// Must match the domain options professionals pick during onboarding —
// otherwise filters can never match any real record.
const DOMAINS = ["Frontend", "Backend", "Full-stack", "Mobile", "DevOps", "ML/AI", "Data", "Systems", "Product", "Design"];
const SORTS = ["Top rated", "Price ↑", "Price ↓", "Most reviewed"];

export const Professionals = () => {
  const [search, setSearch] = useState("");
  const [domains, setDomains] = useState([]);
  const [ratingRange, setRatingRange] = useState(null); // [min, max] bucket, or null for any
  const [sort, setSort] = useState("Top rated");
  const [pros, setPros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const toggleDomain = (d) => setDomains((arr) => arr.includes(d) ? arr.filter((x) => x !== d) : [...arr, d]);

  // Fetch on mount + when query params change. Debounce search.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (domains.length === 1) params.set("domain", domains[0]);
        // Rating is now a bucket (e.g. 3–4); send its lower bound as the
        // server-side pre-filter and apply the precise range client-side.
        if (ratingRange) params.set("minRating", String(ratingRange[0]));
        // Name/skill search runs client-side (see `filtered`) so skills are
        // searchable too — the backend `q` only matches names.
        params.set("size", "50");
        const res = await api.get(`/api/professionals?${params}`);
        if (cancelled) return;
        const list = (res.content || []).map((p) => ({
          id: `p${p.id}`,
          rawId: p.id,
          name: p.name,
          initials: initials(p.name),
          headline: p.headline || "Professional",
          company: p.company || "",
          experience: p.experienceYears || 0,
          rating: p.rating ? Number(p.rating) : 0,
          reviews: p.reviewCount || 0,
          rate: p.hourlyRatePaise ? Math.round(p.hourlyRatePaise / 100) : 0,
          // Real presence: online only when the professional holds a live
          // authenticated connection right now (not the stored availability flag).
          online: !!p.online,
          verified: p.verified,
          skills: Array.from(p.skills || []),
          domain: p.domain || "",
          responseRate: p.responseRatePct || 0,
          responseMin: p.avgResponseMin || 0,
          color: colorFor(p.id),
        }));
        setPros(list);
        setError(null);
      } catch (e) {
        if (!cancelled) { setPros([]); setError(e.message || "Couldn't load professionals."); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [domains, ratingRange, reloadKey]);

  // Live presence: the backend broadcasts { userId, online } whenever a
  // professional connects or disconnects. Reflect it immediately so "Online
  // right now" stays accurate without a manual refresh.
  useEffect(() => {
    let unsub;
    (async () => {
      unsub = await subscribe("/topic/presence", (evt) => {
        if (!evt || evt.userId == null) return;
        setPros((arr) => arr.map((p) => (p.rawId === evt.userId ? { ...p, online: !!evt.online } : p)));
      });
    })();
    return () => { unsub?.(); };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = pros.filter((p) => {
      // Multiple selected domains can't be sent server-side (single param) —
      // apply them client-side so 2+ chips still narrow the results.
      if (domains.length > 1 && !domains.includes(p.domain)) return false;
      // Rating buckets are [lo, hi) — but the top bucket includes a perfect 5.0.
      if (ratingRange) {
        const [lo, hi] = ratingRange;
        const within = hi >= 5 ? p.rating >= lo && p.rating <= hi : p.rating >= lo && p.rating < hi;
        if (!within) return false;
      }
      // Search matches the name OR any skill (the placeholder promises both).
      if (q) {
        const inName = p.name?.toLowerCase().includes(q);
        const inSkill = p.skills.some((s) => s.toLowerCase().includes(q));
        if (!inName && !inSkill) return false;
      }
      return true;
    });
    if (sort === "Top rated") list.sort((a, b) => b.rating - a.rating);
    if (sort === "Price ↑") list.sort((a, b) => a.rate - b.rate);
    if (sort === "Price ↓") list.sort((a, b) => b.rate - a.rate);
    if (sort === "Most reviewed") list.sort((a, b) => b.reviews - a.reviews);
    return list;
  }, [pros, domains, ratingRange, sort, search]);

  const hasFilters = domains.length > 0 || ratingRange != null || search.trim().length > 0;

  return (
    <AppShell role="developer" title="Browse professionals" subtitle="Book a mock interview with a registered professional.">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr] lg:gap-8">
        {/* Filter rail */}
        <aside className="space-y-7 lg:sticky lg:top-24 lg:self-start">
          <Input placeholder="Search name or skill…" value={search} onChange={(e) => setSearch(e.target.value)} icon={<SearchIcon />} />

          <div>
            <p className="eyebrow text-ink-3 mb-3">Domain</p>
            <div className="flex flex-wrap gap-1.5">
              {DOMAINS.map((d) => (
                <Chip key={d} active={domains.includes(d)} onClick={() => toggleDomain(d)} className="!text-[11.5px] !py-1">{d}</Chip>
              ))}
            </div>
          </div>

          <div>
            <p className="eyebrow text-ink-3 mb-3">Rating</p>
            <div className="flex flex-wrap gap-1">
              {[[1, 2], [2, 3], [3, 4], [4, 5]].map(([lo, hi]) => {
                const active = ratingRange?.[0] === lo && ratingRange?.[1] === hi;
                return (
                  <Chip key={lo} active={active} onClick={() => setRatingRange(active ? null : [lo, hi])} className="!text-[11.5px] !py-1">{lo}–{hi} ★</Chip>
                );
              })}
            </div>
          </div>

          <div>
            <p className="eyebrow text-ink-3 mb-3">Sort by</p>
            <div className="flex flex-col gap-1">
              {SORTS.map((s) => (
                <button key={s} onClick={() => setSort(s)} className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-colors", sort === s ? "bg-bg-tinted text-ink font-medium" : "text-ink-3 hover:text-ink")}>
                  <span className={cn("h-1 w-1 rounded-full", sort === s ? "bg-ink" : "bg-line")} />
                  {s}
                </button>
              ))}
            </div>
          </div>

          {hasFilters && (
            <button onClick={() => { setDomains([]); setRatingRange(null); setSearch(""); }} className="eyebrow text-danger hover:underline">Clear all filters</button>
          )}
        </aside>

        {/* Results */}
        <section>
          <div className="mb-5 flex items-center justify-between">
            <p className="text-[14px] text-ink-2">
              {loading ? "Searching…" : <><span className="display text-ink">{filtered.length}</span> {filtered.length === 1 ? "match" : "matches"}</>}
            </p>
            <MetaTag>Showing {sort.toLowerCase()}</MetaTag>
          </div>

          {loading && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse rounded-2xl border border-line bg-bg-elevated p-5">
                  <div className="flex items-start gap-4">
                    <div className="h-12 w-12 rounded-full bg-bg-tinted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-1/2 rounded bg-bg-tinted" />
                      <div className="h-3 w-3/4 rounded bg-bg-tinted" />
                    </div>
                  </div>
                  <div className="mt-5 h-3 w-2/3 rounded bg-bg-tinted" />
                  <div className="mt-4 h-9 rounded-xl bg-bg-tinted" />
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center">
              <p className="text-[15px] font-medium text-ink">Couldn&rsquo;t load professionals</p>
              <p className="mt-1 text-[13px] text-ink-3">{error}</p>
              <Button size="sm" className="mt-5" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>
            </div>
          )}

          {!loading && !error && filtered.length === 0 && (
            <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center">
              <p className="text-[15px] font-medium text-ink">
                {hasFilters ? "No professionals match these filters." : "No professionals available yet."}
              </p>
              <p className="mt-1 text-[13px] text-ink-3">
                {hasFilters ? "Try removing a filter or broadening your search." : "Professionals appear here as soon as they register and complete their profile."}
              </p>
              {hasFilters && (
                <Button size="sm" variant="outline" className="mt-5" onClick={() => { setDomains([]); setRatingRange(null); setSearch(""); }}>
                  Clear all filters
                </Button>
              )}
            </div>
          )}

          <ul data-reveal data-stagger="60" className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {!loading && !error && filtered.map((p) => (
              <TiltCard as="li" max={5} key={p.id} data-stagger-child className="group overflow-hidden rounded-2xl border border-line bg-bg-elevated hover:border-line-strong hover:shadow-[0_24px_60px_-25px_rgba(0,0,0,0.3)]">
                <Link to={`/profile/${p.id}`} className="block p-5">
                  <div className="flex items-start gap-4">
                    <Avatar initials={p.initials} color={p.color} size="lg" online={p.online} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[15px] font-medium text-ink">{p.name}</p>
                        {p.verified && <VerifiedDot />}
                      </div>
                      <p className="truncate text-[12.5px] text-ink-3">{p.headline}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
                        {p.reviews > 0 ? (
                          <span className="inline-flex items-center gap-1"><Star /> {p.rating} <span className="text-ink-4">({p.reviews})</span></span>
                        ) : (
                          <span className="pill bg-brand-lime/15 px-2 py-0.5 text-[10.5px] font-medium" style={{ color: "#5a7a00" }}>New Professional</span>
                        )}
                        <span>·</span>
                        <span>{p.experience}+ yrs</span>
                        <span>·</span>
                        <span>{p.company}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {p.skills.slice(0, 4).map((s) => (
                      <span key={s} className="pill border border-line bg-bg-tinted/50 px-2.5 py-0.5 text-[11px] text-ink-2">{s}</span>
                    ))}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                    <div>
                      <p className="display text-[20px] leading-none">₹{p.rate.toLocaleString()}<span className="text-[12px] text-ink-3"> / hr</span></p>
                      {p.responseRate > 0 && (
                        <p className="eyebrow text-ink-3 mt-1">{p.responseRate}% response{p.responseMin > 0 ? ` · ~${p.responseMin}m` : ""}</p>
                      )}
                    </div>
                  </div>
                </Link>
                <div className="flex gap-2 px-5 pb-5">
                  <Link to={`/profile/${p.id}`} className="flex-1">
                    <Button size="sm" variant="outline" className="w-full">View profile</Button>
                  </Link>
                  <Link to={`/book/${p.rawId}`} className="flex-1">
                    <Button size="sm" className="w-full">Book →</Button>
                  </Link>
                </div>
              </TiltCard>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
};

const VerifiedDot = () => (
  <span className="inline-flex items-center gap-1 rounded-full bg-brand-emerald/15 px-1.5 py-0.5 text-[10px] text-brand-emerald" title="Verified">
    <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2 4.5 5-1-2 5 4 3-4 3 2 5-5-1L12 22l-2-4.5-5 1 2-5-4-3 4-3-2-5 5 1z"/></svg>
  </span>
);
const Star = () => <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/></svg>;
const SearchIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>;
