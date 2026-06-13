import { useEffect, useRef, useState } from "react";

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

  const chars = Array.from(text);
  return (
    <As ref={ref} aria-label={text} className={`letter-stagger ${inView ? "is-in" : ""} ${className || ""}`} style={{ whiteSpace: "pre-wrap" }}>
      {chars.map((c, i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{ "--i": i, transitionDelay: `${i * stagger}ms` }}
        >
          {c}
        </span>
      ))}
    </As>
  );
};
