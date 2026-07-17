import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export const FileDropzone = ({ label, accept = ".pdf,application/pdf", maxSizeMB = 10, onChange, file, title = "Drop your resume here", subtitle }) => {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [progress, setProgress] = useState(file ? 100 : 0);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (!file) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // The file is committed immediately — the progress bar is purely cosmetic.
  // (A timer, not requestAnimationFrame: rAF pauses in background tabs, which
  // used to silently drop the file if the user switched away mid-animation.)
  const timerRef = useRef(null);
  useEffect(() => () => clearInterval(timerRef.current), []);
  const simulateUpload = (f) => {
    onChange?.(f);
    setProgress(1);
    clearInterval(timerRef.current);
    const start = performance.now();
    timerRef.current = setInterval(() => {
      const p = Math.min(100, ((performance.now() - start) / 900) * 100);
      setProgress(p);
      if (p >= 100) clearInterval(timerRef.current);
    }, 60);
  };

  const handleFiles = (files) => {
    const f = files?.[0];
    if (!f) return;
    if (f.size > maxSizeMB * 1024 * 1024) return;
    simulateUpload(f);
  };

  const replace = (e) => { e.stopPropagation(); inputRef.current?.click(); };
  const removeFile = (e) => { e.stopPropagation(); onChange?.(null); setProgress(0); };
  const openPreview = (e) => { e.stopPropagation(); setShowPreview(true); };

  return (
    <div className="flex flex-col gap-2">
      {label && <label className="eyebrow text-ink-3">{label}</label>}
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
          drag ? "border-ink bg-bg-elevated" : "border-line hover:border-line-strong"
        )}
      >
        <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        {file && progress >= 100 ? (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-emerald text-white">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5"/></svg>
            </div>
            <div>
              <p className="display text-[18px] text-ink">{file.name}</p>
              <p className="eyebrow mt-1 text-ink-3">{(file.size / 1024).toFixed(0)} KB · AI analyzed</p>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={openPreview} className="pill border border-line-strong px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.04em] text-ink hover:bg-bg-elevated">Preview</button>
              <button onClick={replace} className="pill border border-line-strong px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.04em] text-ink hover:bg-bg-elevated">Replace</button>
              <button onClick={removeFile} className="pill border border-danger/40 px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.04em] text-danger hover:bg-danger/10">Remove</button>
            </div>
          </>
        ) : progress > 0 ? (
          <>
            <p className="display text-[18px] text-ink">Uploading…</p>
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-bg-tinted">
              <div className="h-full bg-ink transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="eyebrow text-ink-3">{progress.toFixed(0)}%</p>
          </>
        ) : (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-bg-tinted text-ink-2">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
            </div>
            <div>
              <p className="display text-[18px] text-ink">{title}</p>
              <p className="mt-1 text-[13px] text-ink-3">{subtitle || <>PDF, max {maxSizeMB}MB · We&rsquo;ll extract skills + role automatically</>}</p>
            </div>
          </>
        )}
      </div>
      {showPreview && previewUrl && (
        <div onClick={() => setShowPreview(false)} className="modal-backdrop fixed inset-0 z-[9996] flex items-center justify-center bg-black/55 p-6">
          <div onClick={(e) => e.stopPropagation()} className="modal-panel relative h-[80vh] w-full max-w-[860px] overflow-hidden rounded-3xl border border-line bg-bg-elevated shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <div>
                <p className="text-[14px] font-medium text-ink">{file.name}</p>
                <p className="eyebrow text-ink-3">{(file.size / 1024).toFixed(0)} KB · {file.type || "Unknown"}</p>
              </div>
              <button onClick={() => setShowPreview(false)} className="pill flex h-8 w-8 items-center justify-center border border-line hover:border-line-strong" aria-label="Close">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 6L6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <iframe title="Resume preview" src={previewUrl} className="h-[calc(100%-58px)] w-full bg-bg" />
          </div>
        </div>
      )}
    </div>
  );
};
