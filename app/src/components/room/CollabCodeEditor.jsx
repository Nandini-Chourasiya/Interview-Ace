import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { toast } from "@/components/ui/Toast";

// Shared code pad for the live rooms (stranger match + professional sessions).
//
// A plain writing surface — line numbers, tab indentation, auto-resize — with no
// language switch: it is a scratchpad for working through a problem together,
// not a compiler. Unlike the AI room's private notepad, every edit here is
// broadcast to the other participant: the parent owns the transport and passes
// `code` / `onCodeChange`, so this component stays independent of it.
export const CollabCodeEditor = ({
  code = "",
  onCodeChange,
  statusLabel = "Shared · syncs live",
  className,
}) => {
  const taRef = useRef(null);

  // Auto-resize: the textarea grows with its content so the outer container owns
  // scrolling and the line-number gutter stays perfectly in sync.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [code]);

  // Tab / Shift+Tab indent by two spaces; Enter keeps the current indentation.
  // Edits flow through onCodeChange so they sync like any other keystroke.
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

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied.");
    } catch {
      toast.error("Couldn't copy — select and copy manually.");
    }
  };

  const lines = code.split("\n").length;

  return (
    <div className={cn("flex h-full flex-col", className)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="eyebrow truncate text-white/40">
          {lines} {lines === 1 ? "line" : "lines"} · {code.length} chars
        </span>
        <button
          onClick={copy}
          disabled={!code}
          className="eyebrow shrink-0 text-white/50 transition-colors hover:text-white disabled:opacity-40"
          title="Copy everything to the clipboard"
        >
          Copy
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-white/10 bg-white">
        <div className="flex min-h-full">
          <div
            aria-hidden="true"
            className="shrink-0 select-none border-r border-[#eceae4] bg-[#fafaf7] px-2.5 py-3 text-right font-mono text-[13px] leading-[1.6] text-[#b3b1aa]"
          >
            {Array.from({ length: Math.max(lines, 1) }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          <textarea
            ref={taRef}
            value={code}
            onChange={(e) => onCodeChange(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
            aria-label="Shared code pad"
            placeholder="Write your code here…"
            className="min-h-full flex-1 resize-none overflow-hidden whitespace-pre bg-white px-3 py-3 font-mono text-[13px] leading-[1.6] text-[#1a1a1a] placeholder:text-[#b3b1aa] focus:outline-none"
          />
        </div>
      </div>

      <p className="mt-2 eyebrow text-white/40">{statusLabel}</p>
    </div>
  );
};
