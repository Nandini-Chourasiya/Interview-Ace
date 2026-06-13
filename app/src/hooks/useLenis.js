import { useEffect } from "react";
import Lenis from "lenis";

export const useLenis = () => {
  useEffect(() => {
    // Respect reduced-motion preference
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    // Disable Lenis on touch / coarse-pointer devices (iOS Safari rubber-band conflict)
    const isTouch = window.matchMedia?.("(pointer: coarse)").matches;
    if (isTouch) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      // Prevent Lenis overriding native iOS momentum scroll
      smoothTouch: false,
      touchMultiplier: 0,
    });

    // Bridge Lenis scroll to GSAP ScrollTrigger so pinned timelines stay in sync.
    let stUpdate = null;
    const tryWireGsap = async () => {
      try {
        const mod = await import("gsap/ScrollTrigger");
        stUpdate = () => mod.ScrollTrigger.update();
        lenis.on("scroll", stUpdate);
        mod.ScrollTrigger.refresh();
      } catch {}
    };
    tryWireGsap();

    let raf = 0;
    const tick = (time) => {
      lenis.raf(time);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.__lenis = lenis;

    return () => {
      cancelAnimationFrame(raf);
      if (stUpdate) lenis.off("scroll", stUpdate);
      lenis.destroy();
      delete window.__lenis;
    };
  }, []);
};
