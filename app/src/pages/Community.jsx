import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { MetaTag } from "@/components/ui/MetaTag";
import { Chip } from "@/components/ui/ChipSelect";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { useAuth } from "@/lib/auth";

const COLORS = ["#d6f33d", "#178a5a", "#b8a3ff", "#ffb59a", "#e9f97a", "#ff8676"];
const colorFor = (id) => COLORS[(Number(id) || 0) % COLORS.length];
const initialsOf = (n) => {
  if (!n) return "??";
  const p = n.trim().split(/\s+/);
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
};
const fmtRel = (iso) => {
  if (!iso) return "—";
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / (24 * 60))}d ago`;
};

// Server-side column limits (post.title 220, post.body 8000). The title input
// stops well short of its column: a headline is meant to be scannable, and 120
// characters is about the most that stays on two lines in the feed.
const TITLE_MAX = 120;
const BODY_MAX = 8000;

// Spots legacy posts whose body is just a copy of the title. Normalises
// whitespace and case, and drops the ellipsis the server's excerpt() appends,
// so "Same text" and "Same text…" compare equal. Deliberately an exact match
// rather than a prefix test: a description that merely *starts* with the title
// still carries content of its own and must not be swallowed.
const sameText = (a, b) => {
  const norm = (s) => (s || "").replace(/\s+/g, " ").replace(/…$/, "").trim().toLowerCase();
  const na = norm(a);
  return !!na && na === norm(b);
};

const mapPost = (p) => {
  const title = (p.title || "").trim();
  const excerpt = (p.excerpt || p.body || "").trim();
  return {
    id: p.id,
    authorId: p.authorId,
    author: p.authorName || "Member",
    authorAvatarUrl: p.authorAvatarUrl,
    initials: initialsOf(p.authorName),
    color: colorFor(p.authorId),
    type: p.type,
    // A post written before title/description were separate fields has the
    // same text in both. Fall back to the body when there is no title at all,
    // and drop the body when it only repeats the title, rather than printing
    // the sentence twice. Read-side only — stored rows are left untouched.
    title: title || excerpt,
    excerpt: !title || sameText(title, excerpt) ? "" : excerpt,
    upvotes: p.upvoteCount ?? 0,
    comments: p.commentCount ?? 0,
    time: fmtRel(p.createdAt),
    tags: [...(p.tags || [])],
    myVote: p.myVote ?? 0,
  };
};

const FILTERS = ["All", "EXPERIENCE", "ADVICE", "QUESTION", "CODING"];

export const Community = () => {
  const { user } = useAuth();
  const [filter, setFilter] = useState("All");
  const [tag, setTag] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState("Hot");
  const [composing, setComposing] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [draftType, setDraftType] = useState("EXPERIENCE");
  const [posting, setPosting] = useState(false);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [trending, setTrending] = useState([]);
  const [contributors, setContributors] = useState([]);
  // Per-post expanded comments: { [postId]: { items, loading, draft } }
  const [threads, setThreads] = useState({});
  const searchTimer = useRef(null);

  // Debounced search — one request 350ms after the user stops typing.
  useEffect(() => {
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(searchTimer.current);
  }, [search]);

  const [hasMore, setHasMore] = useState(false);
  const pageRef = useRef(0);

  const fetchPage = useCallback(async (page) => {
    const params = new URLSearchParams({ sort: sort.toLowerCase(), page: String(page), size: "30" });
    if (debouncedSearch) params.set("q", debouncedSearch);
    else if (tag) params.set("tag", tag);
    else if (filter !== "All") params.set("type", filter);
    const res = await api.get(`/api/posts?${params}`);
    setHasMore(res.last === false);
    return (res.content || []).map(mapPost);
  }, [filter, sort, tag, debouncedSearch]);

  const reload = useCallback(async () => {
    pageRef.current = 0;
    setPosts(await fetchPage(0));
  }, [fetchPage]);

  const loadMore = async () => {
    const next = pageRef.current + 1;
    const more = await fetchPage(next).catch(() => []);
    if (more.length) {
      pageRef.current = next;
      setPosts((arr) => {
        const ids = new Set(arr.map((p) => p.id));
        return [...arr, ...more.filter((p) => !ids.has(p.id))];
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload()
      .then(() => { if (!cancelled) setError(null); })
      .catch((e) => { if (!cancelled) setError(e.message || "Couldn't load the feed."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reload]);

  // Sidebar aggregates — computed by the backend from real activity.
  useEffect(() => {
    api.get("/api/posts/trending-tags?limit=8").then(setTrending).catch(() => setTrending([]));
    api.get("/api/posts/top-contributors?limit=5").then(setContributors).catch(() => setContributors([]));
  }, []);

  // ── Shared-link handling (?post={id}) ─────────────────────────────────────
  // A shared URL pins the target post to the top of the feed (fetching it if
  // it isn't on the current page), opens its replies, and scrolls to it —
  // previously the parameter was simply ignored.
  const [searchParams, setSearchParams] = useSearchParams();
  const sharedHandledRef = useRef(false);
  useEffect(() => {
    const sharedId = Number(searchParams.get("post"));
    if (!sharedId || loading || sharedHandledRef.current) return;
    sharedHandledRef.current = true;
    (async () => {
      try {
        const detail = await api.get(`/api/posts/${sharedId}`);
        setPosts((arr) => {
          const rest = arr.filter((p) => p.id !== sharedId);
          return [mapPost(detail), ...rest];
        });
        toggleThread(sharedId);
        setTimeout(() => {
          document.getElementById(`post-${sharedId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 150);
      } catch {
        toast.error("That shared post no longer exists.");
        setSearchParams({}, { replace: true });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Both fields are required — a headline with no content, or content with no
  // headline, is what produced the duplicated posts in the first place.
  const canPost = draftTitle.trim().length > 0 && draftBody.trim().length > 0;

  const resetComposer = () => {
    setComposing(false);
    setDraftTitle("");
    setDraftBody("");
  };

  const submitPost = async () => {
    // Collapse runs of blank lines but keep intentional paragraph breaks, so
    // the description survives round-tripping without accumulating whitespace.
    const title = draftTitle.trim();
    const body = draftBody.trim().replace(/\n{3,}/g, "\n\n");
    if (!title || !body) return;
    // Tags come from #hashtags anywhere in the post — the composer used to send
    // an empty array, so no post ever had tags and Trending Tags stayed empty
    // forever.
    const tags = [...new Set((`${title}\n${body}`.match(/#([a-zA-Z0-9][\w-]{1,29})/g) || [])
      .map((t) => t.slice(1).toLowerCase()))].slice(0, 5);
    setPosting(true);
    try {
      await api.post("/api/posts", { title, body, type: draftType, tags });
      toast.success("Posted to Community.");
      resetComposer();
      reload().catch(() => {});
    } catch (e) {
      toast.error(`Couldn't post: ${e.message || "try again"}`);
    } finally {
      setPosting(false);
    }
  };

  // One vote per user, enforced at three levels: the DB has a single vote row
  // per (post,user); the server toggles a same-direction vote OFF; and here a
  // per-post in-flight lock stops rapid clicks from firing overlapping
  // requests. Clicking the active arrow again cancels the vote.
  const [votingIds, setVotingIds] = useState(() => new Set());
  const vote = async (post, dir) => {
    if (votingIds.has(post.id)) return; // request already in flight — ignore
    const next = post.myVote === dir ? 0 : dir;
    setVotingIds((s) => new Set(s).add(post.id));
    // Optimistic: replace the old vote's contribution with the new one.
    setPosts((arr) => arr.map((p) => p.id === post.id
      ? { ...p, myVote: next, upvotes: Math.max(0, p.upvotes - p.myVote + next) }
      : p));
    try {
      const res = await api.post(`/api/posts/${post.id}/vote`, { value: next });
      // Trust our own toggle for myVote — the server's echoed value isn't
      // always reliable, and overwriting the optimistic state with it let a
      // like silently revert to "unliked" after the round-trip, allowing
      // repeat clicks to keep incrementing the count.
      setPosts((arr) => arr.map((p) => p.id === post.id
        ? { ...p, upvotes: res.upvoteCount ?? p.upvotes, myVote: next }
        : p));
    } catch (e) {
      reload().catch(() => {});
      toast.error(`Couldn't vote: ${e.message || "try again"}`);
    } finally {
      setVotingIds((s) => { const n = new Set(s); n.delete(post.id); return n; });
    }
  };

  const toggleThread = async (postId) => {
    if (threads[postId]) {
      setThreads(({ [postId]: _, ...rest }) => rest);
      return;
    }
    setThreads((t) => ({ ...t, [postId]: { items: [], loading: true, draft: "" } }));
    try {
      const res = await api.get(`/api/posts/${postId}/comments?page=0&size=50`);
      setThreads((t) => t[postId] ? { ...t, [postId]: { ...t[postId], items: res.content || [], loading: false } } : t);
    } catch {
      setThreads((t) => t[postId] ? { ...t, [postId]: { ...t[postId], loading: false } } : t);
    }
  };

  const submitComment = async (postId) => {
    const body = threads[postId]?.draft?.trim();
    if (!body) return;
    try {
      const c = await api.post(`/api/posts/${postId}/comments`, { body });
      setThreads((t) => ({ ...t, [postId]: { ...t[postId], items: [...t[postId].items, c], draft: "" } }));
      setPosts((arr) => arr.map((p) => p.id === postId ? { ...p, comments: p.comments + 1 } : p));
    } catch (e) {
      toast.error(`Couldn't comment: ${e.message || "try again"}`);
    }
  };

  const share = async (post) => {
    try {
      // Copy a CLEAN url — appending the title made the clipboard content
      // unusable as a link when pasted into a browser or chat.
      await navigator.clipboard.writeText(`${window.location.origin}/community?post=${post.id}`);
      toast.info("Link copied to clipboard.");
    } catch {
      toast.error("Couldn't copy the link.");
    }
  };

  // Delete one of your own posts. The backend enforces ownership; we optimistically
  // drop it from the list and restore on failure.
  const deletePost = async (post) => {
    if (!window.confirm("Delete this post? This can't be undone.")) return;
    const prev = posts;
    setPosts((arr) => arr.filter((p) => p.id !== post.id));
    setThreads(({ [post.id]: _removed, ...rest }) => rest);
    try {
      await api.del(`/api/posts/${post.id}`);
      toast.info("Post deleted.");
    } catch (e) {
      setPosts(prev);
      toast.error(`Couldn't delete: ${e.message || "try again"}`);
    }
  };

  // Report a post or comment to the moderation queue.
  const reportContent = async (kind, id) => {
    const reason = window.prompt("Why are you reporting this? (e.g. spam, harassment, off-topic)");
    if (reason === null) return;
    if (!reason.trim()) { toast.error("Please add a reason."); return; }
    try {
      await api.post("/api/community/reports",
        kind === "post" ? { postId: id, reason: reason.trim() } : { commentId: id, reason: reason.trim() });
      toast.success("Reported — thanks. A moderator will review it.");
    } catch (e) {
      toast.error(e.message || "Couldn't submit the report.");
    }
  };

  const myName = user?.name || "You";
  const myInitials = initialsOf(user?.name);

  return (
    <AppShell title="Community" subtitle="Real stories from real loops. No recruiter spam.">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_300px]">
        <section>
          {/* Composer — always the logged-in user */}
          <div className="mb-6 rounded-2xl border border-line bg-bg-elevated p-5">
            {!composing ? (
              <button onClick={() => setComposing(true)} className="flex w-full items-center gap-3 text-left">
                <Avatar initials={myInitials} src={user?.avatarUrl} color={colorFor(user?.id)} size="md" />
                <span className="flex-1 rounded-xl border border-line bg-bg px-4 py-2.5 text-[13.5px] text-ink-3 hover:border-line-strong transition-colors">Share an experience, ask a question…</span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar initials={myInitials} src={user?.avatarUrl} color={colorFor(user?.id)} size="md" />
                  <div>
                    <p className="text-[13.5px] font-medium text-ink">{myName}</p>
                    <p className="eyebrow text-ink-3">Posting to Community</p>
                  </div>
                </div>
                {/* Title and description are separate fields. They used to be
                    one textarea whose first line was split off as the title,
                    so any single-line post ended up with title === body and
                    rendered the same sentence twice in the feed. */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="post-title" className="eyebrow text-ink-3">Title</label>
                    <span className={cn("eyebrow", draftTitle.length > TITLE_MAX - 20 ? "text-ink-3" : "text-ink-4")}>
                      {draftTitle.length}/{TITLE_MAX}
                    </span>
                  </div>
                  <input
                    id="post-title"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Enter a concise title…"
                    maxLength={TITLE_MAX}
                    className="w-full rounded-xl border border-line bg-bg px-4 py-2.5 text-[14.5px] font-medium text-ink placeholder:font-normal placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="post-body" className="eyebrow text-ink-3">Description</label>
                    <span className={cn("eyebrow", draftBody.length > BODY_MAX - 500 ? "text-ink-3" : "text-ink-4")}>
                      {draftBody.length}/{BODY_MAX}
                    </span>
                  </div>
                  <textarea
                    id="post-body"
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    placeholder="Share your experience, ask a question, or start a discussion… Add #tags like #dsa or #system-design"
                    rows={5}
                    maxLength={BODY_MAX}
                    className="w-full resize-none rounded-xl border border-line bg-bg p-4 text-[14px] leading-[1.6] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    {["EXPERIENCE", "ADVICE", "QUESTION", "CODING"].map((t) => (
                      <Chip key={t} active={t === draftType} onClick={() => setDraftType(t)} className="!text-[11px]">{t}</Chip>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={resetComposer}>Cancel</Button>
                    <Button size="sm" disabled={!canPost || posting} onClick={submitPost}>
                      {posting ? "Posting…" : "Post"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Filter bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <Chip key={f} active={filter === f && !tag} onClick={() => { setFilter(f); setTag(null); }} className="!text-[11.5px] !py-1">{f}</Chip>
              ))}
              {tag && (
                <Chip active onClick={() => setTag(null)} className="!text-[11.5px] !py-1">#{tag} ✕</Chip>
              )}
            </div>
            <div className="flex items-center gap-1">
              {["Hot", "New", "Top"].map((s) => (
                <button key={s} onClick={() => setSort(s)} className={cn("eyebrow rounded-full px-3 py-1.5 transition-colors", sort === s ? "bg-bg-tinted text-ink" : "text-ink-3 hover:text-ink")}>{s}</button>
              ))}
            </div>
          </div>

          {/* Feed states */}
          {loading && (
            <ul className="space-y-3">
              {[0, 1, 2].map((i) => (
                <li key={i} className="animate-pulse rounded-2xl border border-line bg-bg-elevated p-5">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-bg-tinted" />
                    <div className="h-4 w-1/4 rounded bg-bg-tinted" />
                  </div>
                  <div className="mt-4 h-5 w-2/3 rounded bg-bg-tinted" />
                  <div className="mt-2 h-4 w-full rounded bg-bg-tinted" />
                </li>
              ))}
            </ul>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-line bg-bg-elevated p-10 text-center">
              <p className="text-[15px] font-medium text-ink">Couldn&rsquo;t load the feed</p>
              <p className="mt-1 text-[13px] text-ink-3">{error}</p>
              <Button size="sm" className="mt-5" onClick={() => reload().then(() => setError(null)).catch(() => {})}>Try again</Button>
            </div>
          )}

          {!loading && !error && posts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line p-10 text-center">
              <p className="text-[14.5px] font-medium text-ink">
                {debouncedSearch ? `No posts match “${debouncedSearch}”.` : "No posts yet."}
              </p>
              <p className="mt-1 text-[12.5px] text-ink-3">
                {debouncedSearch ? "Try a different keyword." : "Be the first to share an interview experience."}
              </p>
            </div>
          )}

          {/* Posts */}
          {!loading && !error && (
            <ul className="space-y-3">
              {posts.map((p) => (
                <li key={p.id} id={`post-${p.id}`} className="group rounded-2xl border border-line bg-bg-elevated p-5 transition-all duration-280 hover:border-line-strong">
                  <header className="flex items-start gap-3">
                    <Avatar initials={p.initials} src={p.authorAvatarUrl} color={p.color} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13.5px] font-medium text-ink">{p.author}</p>
                        <span className="eyebrow text-ink-4">·</span>
                        <p className="eyebrow text-ink-4">{p.time}</p>
                      </div>
                      <MetaTag className="mt-1 inline-block">{p.type}</MetaTag>
                    </div>
                  </header>
                  <h2 className="display mt-4 text-[19px] leading-[1.35] text-ink lg:text-[20px]">{p.title}</h2>
                  {/* Blank for legacy posts whose body only repeats the title —
                      rendering it would print the same sentence twice.
                      whitespace-pre-line keeps the author's paragraph breaks. */}
                  {p.excerpt && (
                    <p className="mt-2 whitespace-pre-line text-[13.5px] leading-[1.6] text-ink-2">{p.excerpt}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.tags.map((t) => (
                      <button key={t} onClick={() => { setTag(t); setSearch(""); }} className="pill bg-bg-tinted/60 px-2 py-0.5 text-[11px] text-ink-3 hover:text-ink transition-colors">#{t}</button>
                    ))}
                  </div>
                  <footer className="mt-4 flex items-center gap-4 border-t border-line pt-3 text-[12.5px] text-ink-3">
                    <button
                      onClick={() => vote(p, 1)}
                      disabled={votingIds.has(p.id)}
                      aria-label={p.myVote === 1 ? "Unlike post" : "Like post"}
                      aria-pressed={p.myVote === 1}
                      className={cn(
                        "flex items-center gap-1.5 transition-colors disabled:opacity-40 hover:text-ink",
                        p.myVote === 1 ? "text-danger" : ""
                      )}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill={p.myVote === 1 ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        className="transition-all duration-200"
                      >
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                      </svg>
                      <span className="min-w-[20px] text-center tabular-nums">{p.upvotes}</span>
                    </button>
                    <button onClick={() => toggleThread(p.id)} className={cn("flex items-center gap-1.5 transition-colors hover:text-ink", threads[p.id] && "text-ink")}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
                      <span>{p.comments} replies</span>
                    </button>
                    <button onClick={() => share(p)} aria-label="Copy post link" className="ml-auto flex items-center gap-1.5 transition-colors hover:text-ink">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13"/></svg>
                      Share
                    </button>
                    {user?.id != null && p.authorId === user.id && (
                      <button onClick={() => deletePost(p)} aria-label="Delete post" className="flex items-center gap-1.5 text-ink-3 transition-colors hover:text-danger">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m2 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/><path d="M10 11v6M14 11v6"/></svg>
                        Delete
                      </button>
                    )}
                    {user?.id != null && p.authorId !== user.id && (
                      <button onClick={() => reportContent("post", p.id)} aria-label="Report post" className="flex items-center gap-1.5 text-ink-3 transition-colors hover:text-danger">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 22V4a1 1 0 011-1h11l-2 4 2 4H5"/></svg>
                        Report
                      </button>
                    )}
                  </footer>

                  {/* Inline comment thread */}
                  {threads[p.id] && (
                    <div className="mt-4 space-y-3 border-t border-line pt-4">
                      {threads[p.id].loading && <p className="text-[12.5px] text-ink-3">Loading replies…</p>}
                      {!threads[p.id].loading && threads[p.id].items.length === 0 && (
                        <p className="text-[12.5px] text-ink-3">No replies yet — start the thread.</p>
                      )}
                      {threads[p.id].items.map((c) => (
                        <div key={c.id} className="group flex items-start gap-2.5">
                          <Avatar initials={initialsOf(c.authorName)} src={c.authorAvatarUrl} color={colorFor(c.authorId)} size="sm" />
                          <div className="min-w-0 flex-1 rounded-xl bg-bg px-3 py-2">
                            <p className="text-[12px] font-medium text-ink">
                              {c.authorName || "Member"} <span className="eyebrow text-ink-4 ml-1">{fmtRel(c.createdAt)}</span>
                              {user?.id != null && c.authorId !== user.id && (
                                <button onClick={() => reportContent("comment", c.id)}
                                  className="eyebrow text-ink-4 ml-2 opacity-0 transition-opacity hover:text-danger group-hover:opacity-100">
                                  Report
                                </button>
                              )}
                            </p>
                            <p className="mt-0.5 text-[13px] text-ink-2">{c.body}</p>
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center gap-2">
                        <input
                          value={threads[p.id].draft}
                          onChange={(e) => setThreads((t) => ({ ...t, [p.id]: { ...t[p.id], draft: e.target.value } }))}
                          onKeyDown={(e) => { if (e.key === "Enter") submitComment(p.id); }}
                          placeholder="Write a reply…"
                          maxLength={2000}
                          className="flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-[13px] text-ink placeholder:text-ink-4 focus:border-line-strong focus:outline-none"
                        />
                        <Button size="sm" disabled={!threads[p.id].draft?.trim()} onClick={() => submitComment(p.id)}>Reply</Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!loading && !error && hasMore && (
            <div className="mt-6 text-center">
              <Button variant="outline" onClick={loadMore}>Load more posts</Button>
            </div>
          )}
        </section>

        {/* Sidebar */}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Input placeholder="Search posts…" value={search} onChange={(e) => setSearch(e.target.value)} icon={<SearchIcon />} />

          <div className="rounded-2xl border border-line bg-bg-elevated p-5">
            <p className="eyebrow text-ink-3">Trending tags</p>
            {trending.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-ink-3">No trending tags yet — tags from new posts show up here.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {trending.map((t) => (
                  <button key={t.tag} onClick={() => { setTag(t.tag); setSearch(""); }} className={cn("pill px-3 py-1 text-[12px] transition-colors", tag === t.tag ? "bg-ink text-bg" : "bg-bg-tinted text-ink-2 hover:bg-bg-tinted/70")}>
                    #{t.tag} <span className="text-ink-4 ml-0.5">{t.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-bg-elevated p-5">
            <p className="eyebrow text-ink-3">Top contributors this week</p>
            {contributors.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-ink-3">No activity yet this week.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {contributors.map((u) => (
                  <li key={u.userId} className="flex items-center gap-3">
                    <Avatar initials={initialsOf(u.name)} src={u.avatarUrl || undefined} color={colorFor(u.userId)} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] text-ink">{u.name}</p>
                      <p className="truncate eyebrow text-ink-4 capitalize">{u.role}</p>
                    </div>
                    <span className="font-mono text-[11px] text-ink-3">{Number(u.points).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-bg-tinted p-5">
            <p className="eyebrow text-ink-3">Community rules</p>
            <ul className="mt-3 space-y-1.5 text-[12.5px] text-ink-2">
              <li>· No recruiter spam.</li>
              <li>· Share specifics. Hand-wavy advice gets flagged.</li>
              <li>· NDAs are real — don&rsquo;t post leaked questions.</li>
              <li>· Disagree with the answer, not the person.</li>
            </ul>
          </div>
        </aside>
      </div>
    </AppShell>
  );
};

const SearchIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>;
