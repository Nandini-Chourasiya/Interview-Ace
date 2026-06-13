import { useEffect, useRef, useState } from "react";

export const Cursor = () => {
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(pointer: coarse)").matches) return;
    setEnabled(true);

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    let mx = 0, my = 0;       // raw mouse
    let ox = 0, oy = 0;       // offset from magnetic pull
    let rx = 0, ry = 0;       // ring lag position
    let raf = 0;
    let hovering = false;
    let visible = false;
    let idleTimer = 0;
    let active = false;
    let magnetEl = null;

    const startTicking = () => {
      if (active) return;
      active = true;
      const tick = () => {
        // Magnetic: if hovering a [data-magnetic] element, pull cursor toward center
        if (magnetEl && hovering) {
          const r = magnetEl.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const dx = cx - mx;
          const dy = cy - my;
          const dist = Math.hypot(dx, dy);
          const maxPull = Math.min(r.width, r.height) * 0.45;
          const pull = dist < maxPull * 2 ? 0.35 : 0;
          ox += (dx * pull - ox) * 0.18;
          oy += (dy * pull - oy) * 0.18;
        } else {
          ox += (0 - ox) * 0.2;
          oy += (0 - oy) * 0.2;
        }

        const tx = mx + ox;
        const ty = my + oy;
        rx += (tx - rx) * 0.18;
        ry += (ty - ry) * 0.18;

        ring.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%) scale(${hovering ? 2.0 : 1})`;

        const settled =
          Math.abs(tx - rx) < 0.3 &&
          Math.abs(ty - ry) < 0.3 &&
          Math.abs(ox) < 0.3 &&
          Math.abs(oy) < 0.3;
        if (settled) { active = false; return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const show = () => {
      if (visible) return;
      visible = true;
      dot.style.opacity = "1";
      ring.style.opacity = "1";
    };
    const hide = () => {
      visible = false;
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    };

    const onMove = (e) => {
      mx = e.clientX;
      my = e.clientY;
      show();
      dot.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`;
      startTicking();
      clearTimeout(idleTimer);
      idleTimer = setTimeout(hide, 2500);
    };

    const onLeaveWindow = () => hide();

    const enter = (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const interactive = t.closest("a, button, [data-cursor='hover'], input, textarea, select, [role='button'], [data-magnetic]");
      if (interactive) {
        hovering = true;
        magnetEl = t.closest("[data-magnetic]") || null;
        ring.classList.add("cursor-ring--hover");
        if (magnetEl) ring.classList.add("cursor-ring--magnetic");
        startTicking();
      }
    };
    const leave = (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      const interactive = t.closest("a, button, [data-cursor='hover'], input, textarea, select, [role='button'], [data-magnetic]");
      if (interactive) {
        hovering = false;
        magnetEl = null;
        ring.classList.remove("cursor-ring--hover");
        ring.classList.remove("cursor-ring--magnetic");
        startTicking();
      }
    };
    const onDown = () => ring.classList.add("cursor-ring--down");
    const onUp = () => ring.classList.remove("cursor-ring--down");

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseleave", onLeaveWindow);
    document.addEventListener("mouseover", enter, true);
    document.addEventListener("mouseout", leave, true);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseleave", onLeaveWindow);
      document.removeEventListener("mouseover", enter, true);
      document.removeEventListener("mouseout", leave, true);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
    };
  }, []);

  if (!enabled) return null;

  return (
    <>
      <div ref={ringRef} className="cursor-ring" style={{ opacity: 0 }} aria-hidden="true" />
      <div ref={dotRef} className="cursor-dot" style={{ opacity: 0 }} aria-hidden="true" />
    </>
  );
};
