import { useEffect, useRef, useState } from "react";

/**
 * Per-character entrance reveal.
 *
 * Characters are grouped into word wrappers rather than emitted as one flat
 * run: each char is a `display: inline-block` box, and the browser is free to
 * break a line between any two of them, so long headlines split mid-word
 * ("Practice like the inter / view is…"). `.word` carries `white-space: nowrap`
 * and the spaces sit outside it as plain text, which makes a space the only
 * place a break can land — the normal typographic rule.
 *
 * The stagger index keeps counting through the spaces, so the reveal timing is
 * identical to the flat version.
 */
export const SplitText = ({ text, as: As = "span", stagger = 28, className }) => {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  // Capturing split keeps the whitespace as its own token, so leading and
  // trailing spaces survive (the hero relies on a trailing space before the
  // rotating word).
  const tokens = text.split(/(\s+)/);
  let charIndex = 0;

  return (
    <As ref={ref} aria-label={text} className={`letter-stagger ${inView ? "is-in" : ""} ${className || ""}`} style={{ whiteSpace: "pre-wrap" }}>
      {tokens.map((token, t) => {
        if (!token) return null;
        if (/^\s+$/.test(token)) {
          charIndex += token.length;
          return token;
        }
        const chars = Array.from(token);
        const start = charIndex;
        charIndex += chars.length;
        return (
          <span key={t} className="word">
            {chars.map((c, j) => (
              <span
                key={j}
                className="char"
                aria-hidden="true"
                style={{ "--i": start + j, transitionDelay: `${(start + j) * stagger}ms` }}
              >
                {c}
              </span>
            ))}
          </span>
        );
      })}
    </As>
  );
};
