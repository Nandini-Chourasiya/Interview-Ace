import { useEffect, useState, useRef } from "react";

export const FlipWords = ({ words = [], colors, interval = 2400, className }) => {
  const [idx, setIdx] = useState(0);
  const [maxWidth, setMaxWidth] = useState(null);
  const measureRef = useRef(null);
  const items = words.map((w, i) => (typeof w === "string" ? { word: w, color: colors?.[i] } : w));

  useEffect(() => {
    if (!measureRef.current) return;
    const spans = measureRef.current.querySelectorAll("span");
    let max = 0;
    spans.forEach((s) => { max = Math.max(max, s.offsetWidth); });
    if (max) setMaxWidth(max);
  }, [words]);

  useEffect(() => {
    if (items.length < 2) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % items.length), interval);
    return () => clearInterval(id);
  }, [items.length, interval]);

  if (!items.length) return null;

  const current = items[idx];

  return (
    <>
      {/* hidden ghost for width measurement */}
      <span
        ref={measureRef}
        aria-hidden="true"
        style={{ position: "absolute", visibility: "hidden", left: -9999, top: -9999, whiteSpace: "nowrap" }}
        className={className}
      >
        {items.map((it) => (
          <span key={it.word}>{it.word}</span>
        ))}
      </span>
      <span
        className={`flip-words ${className || ""}`}
        style={maxWidth ? { width: `${maxWidth}px`, height: "1em", lineHeight: 1 } : undefined}
      >
        <span
          key={idx}
          style={current.color ? { color: current.color, transition: "color 700ms var(--ease-out-quart)" } : undefined}
        >
          {current.word}
        </span>
      </span>
    </>
  );
};
