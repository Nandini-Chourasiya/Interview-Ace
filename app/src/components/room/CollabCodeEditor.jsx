import { useMemo, useRef } from "react";
import { cn } from "@/lib/cn";
import { highlightCode } from "@/lib/syntaxHighlight";

// Collaborative code editor for the Stranger Match room.
//
// Independent of the AI Interview editor: this owns its own editing behaviour
// (syntax-highlight overlay, line-number gutter, indentation, scroll sync)
// while the live collaborative sync is driven by the parent through
// `code` / `onCodeChange` (the room publishes those over STOMP). Highlighting
// uses a transparent <textarea> layered over a highlighted <pre> — a real
// editor surface with zero heavyweight dependencies.
export const CollabCodeEditor = ({
  code = "",
  onCodeChange,
  language,
  onLanguageChange,
  languages = [],
  statusLabel = "Shared · syncs live",
  className,
}) => {
  const taRef = useRef(null);
  const preRef = useRef(null);
  const gutterRef = useRef(null);

  // Keep the highlight layer and gutter locked to the textarea's scroll.
  const syncScroll = () => {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
  };

  // Own editor behaviour: Tab / Shift+Tab indent by two spaces, Enter keeps the
  // current line's indentation. Edits flow through onCodeChange so they sync.
  const handleKeyDown = (e) => {
    const ta = e.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;

    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        const lineStart = code.lastIndexOf("\n", start - 1) + 1;
        const line = code.slice(lineStart);
        const removed = line.startsWith("  ") ? 2 : line.startsWith(" ") ? 1 : 0;
        if (removed > 0) {
          onCodeChange(code.slice(0, lineStart) + code.slice(lineStart + removed));
          requestAnimationFrame(() =>
            ta.setSelectionRange(Math.max(lineStart, start - removed), Math.max(lineStart, end - removed))
          );
        }
      } else {
        onCodeChange(code.slice(0, start) + "  " + code.slice(end));
        requestAnimationFrame(() => ta.setSelectionRange(start + 2, start + 2));
      }
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const lineStart = code.lastIndexOf("\n", start - 1) + 1;
      const indent = (code.slice(lineStart, start).match(/^[ \t]*/) || [""])[0];
      const insert = "\n" + indent;
      onCodeChange(code.slice(0, start) + insert + code.slice(end));
      requestAnimationFrame(() => ta.setSelectionRange(start + insert.length, start + insert.length));
    }
  };

  const highlighted = useMemo(() => highlightCode(code, language), [code, language]);
  const lineCount = useMemo(() => Math.max(code.split("\n").length, 1), [code]);

  // Shared metrics — the <pre> and <textarea> MUST match exactly to stay aligned.
  const layer = "m-0 border-0 px-4 py-4 font-mono text-[13px] leading-[1.6]";

  return (
    <div className={cn("cce flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d0d]", className)}>
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-3">
        <select
          value={language}
          onChange={(e) => onLanguageChange?.(e.target.value)}
          className="bg-transparent text-[12px] text-white/80 focus:outline-none"
          aria-label="Editor language"
        >
          {languages.map((l) => (
            <option key={l} className="bg-[#1a1a1a]">{l}</option>
          ))}
        </select>
        <span className="text-[11px] text-white/40">{statusLabel}</span>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* Line-number gutter (scroll-synced with the textarea) */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="cce-gutter shrink-0 select-none overflow-hidden border-r border-white/10 py-4 pl-3 pr-2 text-right font-mono text-[13px] leading-[1.6] text-white/25"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>

        {/* Highlight layer + transparent input overlay */}
        <div className="relative min-w-0 flex-1">
          <pre
            ref={preRef}
            aria-hidden="true"
            className={cn(layer, "cce-pre pointer-events-none absolute inset-0 overflow-hidden whitespace-pre text-white")}
            dangerouslySetInnerHTML={{ __html: highlighted + "\n" }}
          />
          <textarea
            ref={taRef}
            value={code}
            onChange={(e) => onCodeChange(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            aria-label="Collaborative code editor"
            className={cn(layer, "cce-input absolute inset-0 resize-none overflow-auto whitespace-pre bg-transparent text-transparent caret-white focus:outline-none")}
          />
        </div>
      </div>

      <style>{`
        .cce-pre, .cce-input { tab-size: 2; }
        .cce-input::selection { background: rgba(255,255,255,0.22); }
        .cce .tok-keyword { color: #7aa2f7; }
        .cce .tok-string  { color: #9ece6a; }
        .cce .tok-comment { color: #6b7280; font-style: italic; }
        .cce .tok-number  { color: #ff9e64; }
      `}</style>
    </div>
  );
};
