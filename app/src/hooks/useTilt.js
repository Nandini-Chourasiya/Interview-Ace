import { useEffect, useRef } from "react";

export const useTilt = ({ max = 6, scale = 1.01, glare = false } = {}) => {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let raf = 0;
    const enter = () => {
      el.style.transition = "transform 220ms var(--ease-out-quart)";
    };
    const move = (e) => {
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * max * 2;
      const ry = (px - 0.5) * max * 2;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${scale})`;
        if (glare) {
          el.style.setProperty("--glare-x", `${(px * 100).toFixed(1)}%`);
          el.style.setProperty("--glare-y", `${(py * 100).toFixed(1)}%`);
        }
      });
    };
    const leave = () => {
      el.style.transition = "transform 420ms var(--ease-out-quart)";
      el.style.transform = "perspective(900px) rotateX(0) rotateY(0) scale(1)";
    };

    el.addEventListener("mouseenter", enter);
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => {
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
      cancelAnimationFrame(raf);
    };
  }, [max, scale, glare]);

  return ref;
};
