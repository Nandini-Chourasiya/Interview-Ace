import { useEffect, useRef } from "react";

export const useMagnetic = ({ strength = 0.28, radius = 90 } = {}) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.("(pointer: coarse)").matches) return; // touch — skip

    let raf = 0;
    const onMove = (e) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const reach = Math.max(rect.width, rect.height) / 2 + radius;
      if (dist < reach) {
        cancelAnimationFrame(raf);
        const t = Math.max(0, 1 - dist / reach);
        raf = requestAnimationFrame(() => {
          el.style.transform = `translate(${dx * strength * t}px, ${dy * strength * t}px)`;
        });
      } else {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.transform = "translate(0,0)";
        });
      }
    };
    const onLeave = () => {
      cancelAnimationFrame(raf);
      el.style.transition = "transform 380ms var(--ease-out-quart)";
      el.style.transform = "translate(0,0)";
      setTimeout(() => { if (el) el.style.transition = ""; }, 400);
    };
    window.addEventListener("mousemove", onMove);
    el.addEventListener("mouseleave", onLeave);
    return () => {
      window.removeEventListener("mousemove", onMove);
      el?.removeEventListener("mouseleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [strength, radius]);

  return ref;
};
