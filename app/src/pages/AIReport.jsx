import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "@/lib/api";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { ProgressRing } from "@/components/ui/ScoreBadge";
import { cn } from "@/lib/cn";

const _DEFAULT_REPORT = {
  domain: "System Design",
  role: "Senior SWE · Tier-1",
  date: "May 16, 2026",
  duration: "44 min",
  questions: 8,
  answered: 8,
  scores: { overall: 88, technical: 92, communication: 84, problem: 86, confidence: 78, structure: 90 },
  summary: "Strong performance across the board. You're particularly sharp on distributed systems tradeoffs — your queue + idempotency reasoning is interview-ready. The two areas to drill: tighter time management on open-ended questions (you spent 14 min on Q3 alone), and explicit assumption-flagging at the start of each design (interviewers want to hear 'let me first state what I'm assuming').",
  strengths: [
    { point: "Clean structuring of system design answers", example: "You consistently led with constraints → data model → API → bottleneck analysis. Senior+ pattern." },
    { point: "Real production sensibility", example: "Mentioning idempotency keys, backpressure, and observability without prompting shows you've shipped systems." },
    { point: "Comfortable with tradeoffs", example: "On the Kafka vs Rabbit answer, you justified the choice through retention vs delivery semantics — not buzzwords." },
  ],
  weaknesses: [
    { point: "Time discipline on open-ended questions", example: "Q3 ate 14 minutes. In a real loop, that leaves no time for follow-ups.", fix: "Set a soft 8-min ceiling per design question. Move on, return if time." },
    { point: "Implicit assumptions", example: "On the notifications system, you assumed push-only delivery. The interviewer wanted to hear you say it out loud.", fix: "Open every design with: 'Let me state my assumptions: ____. Push back if any are wrong.'" },
  ],
  questions_detail: [
    { n: 1, q: "Walk through what happens when you type a URL and press enter.", your: "DNS lookup, then TCP handshake, then TLS, then HTTP request. Server responds with HTML, browser parses, requests subresources, paints.", evaluation: "Solid overview, but missed the TLS handshake specifics (ClientHello, certificate verification). Senior interviewers expect this.", score: 84, ideal: "Add: ClientHello → ServerHello → certificate → key exchange → finished. Also: critical rendering path, HTTP/2 multiplexing, preload directives." },
    { n: 2, q: "What if local DNS cache is poisoned? How does browser detect it?", your: "DNSSEC. Browser checks certificate against expected hostname.", evaluation: "Right idea, slightly underdeveloped. DNSSEC is one layer; certificate pinning and HSTS are the actual frontline.", score: 76, ideal: "Mention: HSTS preload list, certificate transparency logs, browser-level pinning for high-value sites." },
    { n: 3, q: "Design a real-time notification feed for 10M users.", your: "Postgres for source of truth, Redis sorted sets for recent feed, WebSocket fan-out, Kafka for events. Discussed retention, ordering, dedupe.", evaluation: "This was your strongest answer. Excellent layering. Took too long — 14 minutes is a lot.", score: 95, ideal: "Same approach. Compress the explanation: 'I'll walk through 4 layers — storage, hot cache, delivery, async events.' Then time-box each." },
  ],
  roadmap: [
    { topic: "TLS handshake mechanics", priority: "HIGH", weeks: 1, resources: [{ title: "How TLS 1.3 works", type: "Article" }, { title: "Mock interview drill: networking fundamentals", type: "Practice" }] },
    { topic: "Time management drills", priority: "HIGH", weeks: 2, resources: [{ title: "Speed system design — 5 sessions in a row", type: "Drill" }] },
    { topic: "Distributed consistency patterns", priority: "MEDIUM", weeks: 3, resources: [{ title: "DDIA chapters 5-7", type: "Book" }, { title: "Designing data-intensive systems quiz", type: "Quiz" }] },
  ],
};

const TABS = ["Summary", "Question breakdown", "Strengths", "Weaknesses", "Roadmap"];

export const AIReport = () => {
  const { sessionId } = useParams();
  const [tab, setTab] = useState(0);
  const [openQ, setOpenQ] = useState(0);
  const [report, setReport] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get(`/api/ai/sessions/${sessionId}`).catch(() => null),
      api.get(`/api/ai/sessions/${sessionId}/report`).catch(() => null),
    ]).then(([detail, r]) => {
      if (cancelled || !r) return;
      const transcript = detail?.transcript || [];
      const questions = transcript
        .filter((m) => m.sender === "AI")
        .map((m, i) => ({
          n: i + 1,
          q: m.body,
          your: transcript.filter((x) => x.sender === "USER")[i]?.body || "—",
          evaluation: "Generated from your live answer.",
          score: r.overall,
          ideal: "See report summary for guidance.",
        }));
      setReport({
        domain: detail?.domain || "AI Interview",
        role: detail?.targetLevel || "—",
        date: r.generatedAt ? new Date(r.generatedAt).toLocaleDateString("en-US", { dateStyle: "medium" }) : "—",
        duration: detail?.endedAt && detail?.startedAt
          ? `${Math.round((new Date(detail.endedAt) - new Date(detail.startedAt)) / 60000)} min`
          : "—",
        questions: detail?.questionCount || questions.length,
        answered: questions.length,
        scores: {
          overall: r.overall, technical: r.technical, communication: r.communication,
          problem: r.problemSolving, confidence: r.confidence, structure: r.structure,
        },
        summary: r.summary || "",
        strengths: (r.strengths || []).map((s) => ({ point: s, example: "" })),
        weaknesses: (r.weaknesses || []).map((w) => ({ point: w, example: "", fix: "" })),
        questions_detail: questions,
        roadmap: (r.roadmap || []).map((rec, i) => ({ topic: rec, priority: i < 2 ? "HIGH" : "MED", weeks: i + 1, resources: [] })),
      });
    });
    return () => { cancelled = true; };
  }, [sessionId]);

  const REPORT = report || _DEFAULT_REPORT;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[920px] items-center justify-between px-6 py-4 lg:px-10">
          <Link to="/dashboard/developer" className="flex items-center"><Logo size="md" /></Link>
          <div className="flex items-center gap-3">
            <MetaTag>{sessionId} · {REPORT.date}</MetaTag>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[920px] px-6 py-10 lg:px-10 lg:py-16">
        {/* Header */}
        <div>
          <MetaTag>Interview report</MetaTag>
          <h1 className="display-xl mt-4 text-[40px] leading-[1.05] lg:text-[64px]">
            {REPORT.domain}<br />
            <span className="text-ink-3">{REPORT.role}</span>
          </h1>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <MetaTag variant="filled">{REPORT.date}</MetaTag>
            <MetaTag variant="filled">{REPORT.duration}</MetaTag>
            <MetaTag variant="filled">{REPORT.answered}/{REPORT.questions} questions</MetaTag>
          </div>
        </div>

        {/* Score hero */}
        <section className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-6 lg:gap-6">
          {Object.entries(REPORT.scores).map(([k, v]) => (
            <div key={k} className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-bg-elevated p-5">
              <ProgressRing value={v} size={84} stroke={6} color={k === "overall" ? "var(--ink)" : "var(--color-brand-emerald)"} label={v} />
              <p className="eyebrow text-ink-3 text-center capitalize">{k}</p>
            </div>
          ))}
        </section>

        {/* Tabs */}
        <nav className="mt-14 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map((t, i) => (
            <button key={t} onClick={() => setTab(i)} className={cn("eyebrow whitespace-nowrap px-4 py-3 transition-colors", tab === i ? "text-ink border-b-2 border-ink -mb-px" : "text-ink-3 hover:text-ink")}>
              {t}
            </button>
          ))}
        </nav>

        <div className="mt-8 anim-fade-up" key={tab}>
          {tab === 0 && (
            <div className="prose-like">
              <p className="display text-[20px] leading-[1.45] text-ink lg:text-[22px]">{REPORT.summary}</p>
            </div>
          )}

          {tab === 1 && (
            <ul className="space-y-2">
              {REPORT.questions_detail.map((q, i) => (
                <li key={q.n} className="rounded-2xl border border-line overflow-hidden">
                  <button onClick={() => setOpenQ(openQ === i ? null : i)} className="flex w-full items-start justify-between gap-4 p-5 text-left hover:bg-bg-tinted/40">
                    <div className="flex items-start gap-4 flex-1">
                      <span className="eyebrow text-ink-3">Q{q.n}</span>
                      <p className="text-[14.5px] font-medium text-ink leading-[1.45]">{q.q}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <ProgressRing value={q.score} size={36} stroke={3} color="var(--ink)" label={q.score} />
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn("transition-transform duration-280", openQ === i && "rotate-180")}><path d="M3 6l5 5 5-5"/></svg>
                    </div>
                  </button>
                  {openQ === i && (
                    <div className="border-t border-line bg-bg-tinted/30 p-5 space-y-4">
                      <div>
                        <p className="eyebrow text-ink-3 mb-1.5">Your answer</p>
                        <p className="text-[13.5px] leading-[1.6] text-ink">{q.your}</p>
                      </div>
                      <div>
                        <p className="eyebrow text-warning mb-1.5">AI Evaluation</p>
                        <p className="text-[13.5px] leading-[1.6] text-ink-2">{q.evaluation}</p>
                      </div>
                      <div>
                        <p className="eyebrow text-success mb-1.5">Ideal direction</p>
                        <p className="text-[13.5px] leading-[1.6] text-ink-2">{q.ideal}</p>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {tab === 2 && (
            <ul className="space-y-3">
              {REPORT.strengths.map((s, i) => (
                <li key={i} className="rounded-2xl border-l-4 border-brand-emerald bg-brand-emerald/[0.08] p-5">
                  <p className="text-[15px] font-medium text-ink">{s.point}</p>
                  <p className="mt-2 text-[13.5px] leading-[1.6] text-ink-2">{s.example}</p>
                </li>
              ))}
            </ul>
          )}

          {tab === 3 && (
            <ul className="space-y-3">
              {REPORT.weaknesses.map((w, i) => (
                <li key={i} className="rounded-2xl border-l-4 border-danger bg-danger/[0.08] p-5">
                  <p className="text-[15px] font-medium text-ink">{w.point}</p>
                  <p className="mt-2 text-[13.5px] leading-[1.6] text-ink-2">{w.example}</p>
                  <p className="mt-3 text-[13px] leading-[1.55] text-ink"><strong className="eyebrow text-success">FIX:</strong> {w.fix}</p>
                </li>
              ))}
            </ul>
          )}

          {tab === 4 && (
            <ol className="space-y-3">
              {REPORT.roadmap.map((r, i) => (
                <li key={i} className="rounded-2xl border border-line bg-bg-elevated p-5">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      <span className="display text-[24px] text-ink-3 font-mono">{String(i + 1).padStart(2, "0")}</span>
                      <p className="display text-[20px] text-ink">{r.topic}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <MetaTag className={r.priority === "HIGH" ? "text-danger" : "text-warning"}>{r.priority} priority</MetaTag>
                      <MetaTag>{r.weeks} wk</MetaTag>
                    </div>
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {r.resources.map((res, j) => (
                      <li key={j} className="pill border border-line bg-bg px-3 py-1 text-[12px] text-ink-2 inline-flex items-center gap-2">
                        <MetaTag>{res.type}</MetaTag>
                        {res.title}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </div>
      </main>

      <div className="sticky bottom-0 border-t border-line bg-bg/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[920px] items-center justify-between px-6 py-4 lg:px-10">
          <Link to="/dashboard/developer"><Button variant="ghost">← Dashboard</Button></Link>
          <div className="flex gap-2">
            <Button variant="outline" size="md">Download PDF</Button>
            <Link to="/interview/ai"><Button variant="outline" size="md">Retake</Button></Link>
            <Link to="/professionals"><Button size="md">Book a pro</Button></Link>
          </div>
        </div>
      </div>
    </div>
  );
};
