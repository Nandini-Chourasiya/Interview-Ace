import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "@/components/ui/Toast";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { ProgressRing } from "@/components/ui/ScoreBadge";
import { cn } from "@/lib/cn";

const TABS = ["Summary", "Question breakdown", "Strengths", "Weaknesses", "Roadmap"];

const SCORE_LABELS = {
  overall: "Overall",
  technical: "Technical",
  communication: "Communication",
  problem: "Problem",
  confidence: "Confidence",
  structure: "Structure",
  fluency: "Fluency",
  professionalism: "Professionalism",
  speakingSpeed: "Speaking speed",
  grammar: "Grammar",
};

export const AIReport = () => {
  const { sessionId } = useParams();
  const [tab, setTab] = useState(0);
  const [openQ, setOpenQ] = useState(0);
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | missing
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState(false);

  // ── Report → PDF export ────────────────────────────────────────────────────
  // jsPDF is imported on demand so it never weighs down the initial bundle
  // (same pattern as the LiveRoom notes export).
  const downloadPdf = async () => {
    if (downloading || !report) return;
    setDownloading(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 48;
      const usableW = pageW - margin * 2;
      let y = margin;

      const ensureRoom = (h) => { if (y + h > pageH - margin) { doc.addPage(); y = margin; } };
      const heading = (text) => {
        ensureRoom(34);
        y += 8;
        doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(20);
        doc.text(text, margin, y);
        y += 18;
      };
      const para = (text, { size = 10.5, color = 40, bold = false } = {}) => {
        if (!text) return;
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(size); doc.setTextColor(color);
        for (const line of doc.splitTextToSize(String(text), usableW)) {
          ensureRoom(15);
          doc.text(line, margin, y);
          y += 15;
        }
        y += 4;
      };

      // Header
      doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(20);
      doc.text("InterviewAce — AI Interview Report", margin, y);
      y += 22;
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(110);
      doc.text(`${report.domain} · ${report.role} · ${report.date} · ${report.duration} · ${report.answered}/${report.questions} questions answered`, margin, y);
      y += 12;
      doc.setDrawColor(200);
      doc.line(margin, y, pageW - margin, y);
      y += 16;

      heading("Scores");
      para(report.scores.map(([k, v]) => `${SCORE_LABELS[k] || k}: ${v}/100`).join("    "));

      if (report.summary) { heading("Summary"); para(report.summary); }

      if (report.strengths.length > 0) {
        heading("Strengths");
        report.strengths.forEach((s) => para(`• ${s}`));
      }
      if (report.weaknesses.length > 0) {
        heading("Weaknesses");
        report.weaknesses.forEach((w) => para(`• ${w}`));
      }
      if (report.roadmap.length > 0) {
        heading("Roadmap");
        report.roadmap.forEach((r, i) =>
          para(`${String(i + 1).padStart(2, "0")}. ${r.topic} (${r.priority} priority · ${r.weeks} wk)`));
      }

      if (report.questions_detail.length > 0) {
        heading("Question breakdown");
        for (const q of report.questions_detail) {
          para(`Q${q.n}. ${q.q}${q.score != null ? `  (${q.score}/100)` : ""}`, { bold: true, size: 11, color: 20 });
          para(`Your answer: ${q.your}`);
          if (q.evaluation) para(`Evaluation: ${q.evaluation}`);
          if (q.ideal) para(`Ideal direction: ${q.ideal}`);
          y += 4;
        }
      }

      doc.save(`interview-report-${sessionId}.pdf`);
      toast.success("Report downloaded as PDF.");
    } catch (e) {
      toast.error(`Couldn't create the PDF: ${e.message || "unknown error"}`);
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    (async () => {
      const [detail, fetched] = await Promise.all([
        api.get(`/api/ai/sessions/${sessionId}`).catch(() => null),
        api.get(`/api/ai/sessions/${sessionId}/report`).catch(() => null),
      ]);
      let r = fetched;
      // No stored report but the interview is fully answered → generation
      // failed on the original /end (e.g. AI provider was briefly down).
      // /end is idempotent, so re-trigger it; it returns the report directly.
      if (!r && detail) {
        const t = detail.transcript || [];
        const asked = t.filter((m) => m.sender === "AI").length;
        const answered = t.filter((m) => m.sender === "USER").length;
        const finished = detail.status === "COMPLETED"
          || (asked > 0 && asked >= (detail.questionCount || asked) && answered >= asked);
        if (finished) {
          r = await api.post(`/api/ai/sessions/${sessionId}/end`).catch(() => null);
        }
      }
      if (cancelled) return;
      if (!r) {
        setStatus("missing");
        return;
      }
      const transcript = detail?.transcript || [];
      const metrics = r.metrics || {};

      // Per-question detail: the backend now returns real per-question
      // evaluations (scored from the actual answers). Older reports without
      // them fall back to pairing the raw transcript — shown without any
      // fabricated evaluation text.
      let questions;
      if (Array.isArray(r.questions) && r.questions.length > 0) {
        questions = r.questions.map((q) => ({
          n: q.n,
          q: q.question,
          your: q.answer || "—",
          evaluation: q.evaluation || "",
          score: q.score,
          ideal: q.ideal || "",
        }));
      } else {
        const userAnswers = transcript.filter((x) => x.sender === "USER");
        questions = transcript
          .filter((m) => m.sender === "AI")
          .map((m, i) => ({
            n: i + 1,
            q: m.body,
            your: userAnswers[i]?.body || "—",
            evaluation: "",
            score: null,
            ideal: "",
          }));
      }

      // Score rings: the six core axes plus the extended metrics when present.
      const scores = [
        ["overall", r.overall],
        ["technical", r.technical],
        ["communication", r.communication],
        ["problem", r.problemSolving],
        ["confidence", r.confidence],
        ["structure", r.structure],
        ["fluency", metrics.fluency],
        ["professionalism", metrics.professionalism],
        ["speakingSpeed", metrics.speakingSpeed],
        ["grammar", metrics.grammar],
      ].filter(([, v]) => v != null);

      const answered = questions.filter((q) => q.your && q.your !== "—").length;
      setReport({
        domain: detail?.domain || "AI Interview",
        role: detail?.targetLevel || "—",
        date: r.generatedAt ? new Date(r.generatedAt).toLocaleDateString("en-US", { dateStyle: "medium" }) : "—",
        duration: detail?.endedAt && detail?.startedAt
          ? `${Math.round((new Date(detail.endedAt) - new Date(detail.startedAt)) / 60000)} min`
          : "—",
        questions: detail?.questionCount || questions.length,
        answered,
        scores,
        metrics,
        summary: r.summary || "",
        strengths: r.strengths || [],
        weaknesses: r.weaknesses || [],
        questions_detail: questions,
        roadmap: (r.roadmap || []).map((rec, i) => ({ topic: rec, priority: i < 2 ? "HIGH" : "MED", weeks: i + 1 })),
      });
      setStatus("ready");
    })();
    return () => { cancelled = true; };
  }, [sessionId, attempt]);

  if (status !== "ready") {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-ink">
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-[920px] items-center justify-between px-6 py-4 lg:px-10">
            <Link to="/dashboard/developer" className="flex items-center"><Logo size="md" /></Link>
            <ThemeToggle />
          </div>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          {status === "loading" ? (
            <>
              <div className="flex items-center gap-1.5">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-2 w-2 rounded-full bg-ink-3 anim-pulse-dot" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
              <p className="text-[14px] text-ink-2">Loading your report…</p>
            </>
          ) : (
            <>
              <p className="display text-[28px]">Report not ready yet</p>
              <p className="max-w-[440px] text-[14px] leading-[1.6] text-ink-2">
                This session doesn't have a generated report. If you just finished the
                interview, generation can take a moment — try again shortly.
              </p>
              <div className="mt-2 flex gap-2">
                <Button variant="outline" onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
                <Link to="/dashboard/developer"><Button variant="ghost">← Dashboard</Button></Link>
                <Link to="/interview/ai"><Button>New interview</Button></Link>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const REPORT = report;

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
            {REPORT.metrics.wordsPerMinute != null && (
              <MetaTag variant="filled">{Math.round(REPORT.metrics.wordsPerMinute)} words/min</MetaTag>
            )}
            {REPORT.metrics.fillerWords != null && (
              <MetaTag variant="filled">{REPORT.metrics.fillerWords} filler words</MetaTag>
            )}
          </div>
        </div>

        {/* Score hero */}
        <section className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-5 lg:gap-6">
          {REPORT.scores.map(([k, v]) => (
            <div key={k} className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-bg-elevated p-5">
              <ProgressRing value={v} size={84} stroke={6} color={k === "overall" ? "var(--ink)" : "var(--color-brand-emerald)"} label={v} />
              <p className="eyebrow text-ink-3 text-center">{SCORE_LABELS[k] || k}</p>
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
                      {q.score != null && (
                        <ProgressRing value={q.score} size={36} stroke={3} color="var(--ink)" label={q.score} />
                      )}
                      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className={cn("transition-transform duration-280", openQ === i && "rotate-180")}><path d="M3 6l5 5 5-5"/></svg>
                    </div>
                  </button>
                  {openQ === i && (
                    <div className="border-t border-line bg-bg-tinted/30 p-5 space-y-4">
                      <div>
                        <p className="eyebrow text-ink-3 mb-1.5">Your answer</p>
                        <p className="whitespace-pre-wrap text-[13.5px] leading-[1.6] text-ink">{q.your}</p>
                      </div>
                      {q.evaluation && (
                        <div>
                          <p className="eyebrow text-warning mb-1.5">AI Evaluation</p>
                          <p className="text-[13.5px] leading-[1.6] text-ink-2">{q.evaluation}</p>
                        </div>
                      )}
                      {q.ideal && (
                        <div>
                          <p className="eyebrow text-success mb-1.5">Ideal direction</p>
                          <p className="text-[13.5px] leading-[1.6] text-ink-2">{q.ideal}</p>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {tab === 2 && (
            <ul className="space-y-3">
              {REPORT.strengths.length === 0 && (
                <li className="text-[14px] text-ink-2">No standout strengths were identified in this session.</li>
              )}
              {REPORT.strengths.map((s, i) => (
                <li key={i} className="rounded-2xl border-l-4 border-brand-emerald bg-brand-emerald/[0.08] p-5">
                  <p className="text-[15px] leading-[1.55] text-ink">{s}</p>
                </li>
              ))}
            </ul>
          )}

          {tab === 3 && (
            <ul className="space-y-3">
              {REPORT.weaknesses.length === 0 && (
                <li className="text-[14px] text-ink-2">No major weaknesses were flagged in this session.</li>
              )}
              {REPORT.weaknesses.map((w, i) => (
                <li key={i} className="rounded-2xl border-l-4 border-danger bg-danger/[0.08] p-5">
                  <p className="text-[15px] leading-[1.55] text-ink">{w}</p>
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
                      <p className="display text-[18px] leading-[1.4] text-ink">{r.topic}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <MetaTag className={r.priority === "HIGH" ? "text-danger" : "text-warning"}>{r.priority} priority</MetaTag>
                      <MetaTag>{r.weeks} wk</MetaTag>
                    </div>
                  </div>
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
            <Button variant="outline" size="md" onClick={downloadPdf} disabled={downloading}>
              {downloading ? "Preparing…" : "Download PDF"}
            </Button>
            <Link to="/interview/ai"><Button variant="outline" size="md">Retake</Button></Link>
            <Link to="/professionals"><Button size="md">Book a pro</Button></Link>
          </div>
        </div>
      </div>
    </div>
  );
};
