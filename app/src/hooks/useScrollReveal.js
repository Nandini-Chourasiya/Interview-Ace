import { useEffect } from "react";

let sharedIO = null;
const getObserver = () => {
  if (sharedIO) return sharedIO;
  sharedIO = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          const stagger = entry.target.getAttribute("data-stagger");
          if (stagger) {
            const children = entry.target.querySelectorAll("[data-stagger-child]");
            children.forEach((c, i) => {
              c.style.transitionDelay = `${i * parseInt(stagger || "60", 10)}ms`;
              c.classList.add("is-in");
            });
          }
          sharedIO.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
  );
  return sharedIO;
};

const scan = () => {
  if (typeof document === "undefined") return;
  const io = getObserver();
  document.querySelectorAll("[data-reveal]:not(.is-in)").forEach((el) => io.observe(el));
};

// Force every remaining hidden element visible. Safety net for IO not firing.
const revealAll = () => {
  if (typeof document === "undefined") return;
  document.querySelectorAll("[data-reveal]:not(.is-in)").forEach((el) => {
    el.classList.add("is-in");
    const stagger = el.getAttribute("data-stagger");
    if (stagger) {
      el.querySelectorAll("[data-stagger-child]").forEach((c, i) => {
        c.style.transitionDelay = `${i * parseInt(stagger, 10)}ms`;
        c.classList.add("is-in");
      });
    }
  });
};

// Takes a key (e.g. location.pathname). Scans repeatedly to catch deferred
// children, and falls back to revealing everything after 2s in case IO never
// fires for some elements.
export const useScrollReveal = (key) => {
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
      revealAll();
      return;
    }
    const timers = [];
    const schedule = (fn, ms) => timers.push(setTimeout(fn, ms));
    requestAnimationFrame(() => requestAnimationFrame(scan));
    schedule(scan, 80);
    schedule(scan, 300);
    schedule(scan, 800);
    // Safety net: anything still hidden after 2.2s gets revealed unconditionally.
    schedule(revealAll, 2200);
    return () => timers.forEach(clearTimeout);
  }, [key]);
};
