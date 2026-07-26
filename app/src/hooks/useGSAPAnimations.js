import { useEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export const useGSAPAnimations = () => {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const init = () => {
      const ctx = gsap.context(() => {

        // ─── 1. Hero card subtle parallax ───────────────────────────
        const heroCard = document.querySelector(".hero-card");
        if (heroCard) {
          gsap.to(heroCard, {
            yPercent: 12,
            ease: "none",
            scrollTrigger: {
              trigger: heroCard.closest("section") || heroCard,
              start: "top top",
              end: "bottom top",
              scrub: 1.5,
            },
          });
        }

        // ─── 2. Clip-path headline reveals ──────────────────────────
        document.querySelectorAll(".gsap-clip").forEach((el) => {
          const lines = el.querySelectorAll(".gsap-line");
          const targets = lines.length ? lines : [el];
          gsap.from(targets, {
            clipPath: "inset(110% 0 0 0)",
            y: 40,
            duration: 1.0,
            ease: "power4.out",
            stagger: 0.13,
            immediateRender: false,
            clearProps: "clipPath,y",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          });
        });

        // ─── 3. Section fade-up with scale ──────────────────────────
        document.querySelectorAll(".gsap-fade-scale").forEach((el) => {
          gsap.from(el, {
            y: 50,
            opacity: 0,
            scale: 0.96,
            duration: 1.0,
            ease: "power3.out",
            immediateRender: false,
            clearProps: "y,opacity,scale",
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              once: true,
            },
          });
        });

        // ─── 4. Feature cards staggered reveal ──────────────────────
        const grid = document.querySelector(".features-grid");
        if (grid) {
          const cards = grid.querySelectorAll("article");
          gsap.from(cards, {
            y: 60,
            opacity: 0,
            scale: 0.94,
            duration: 0.85,
            stagger: 0.07,
            ease: "power3.out",
            immediateRender: false,
            clearProps: "y,opacity,scale",
            scrollTrigger: {
              trigger: grid,
              start: "top 82%",
              once: true,
            },
          });
        }

        // ─── 5. Stats dark card parallax glow pulse ─────────────────
        const statsOrb = document.querySelector(".stats-orb");
        if (statsOrb) {
          gsap.to(statsOrb, {
            scale: 1.35,
            opacity: 0.45,
            duration: 2.5,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          });
        }

        // ─── 6. Horizontal marquee speed boost on scroll ────────────
        // handled by CSS

        // ─── 7. Mission text word-by-word reveal ────────────────────
        // Plays once on entry rather than scrubbing with the scrollbar: the
        // scrubbed version only animated while the wheel was moving, so anyone
        // who scrolled past in one flick saw a static paragraph.
        const missionText = document.querySelector(".mission-words");
        if (missionText) {
          const words = missionText.querySelectorAll(".w");
          const tl = gsap.timeline({
            scrollTrigger: { trigger: missionText, start: "top 85%", once: true },
          });
          // The lift sits on the paragraph, not the words: .w is display:inline
          // and inline boxes ignore transforms, so a per-word y would no-op.
          //
          // immediateRender:false is load-bearing. A `from` tween otherwise
          // applies its start state the moment it's built — which parked the
          // paragraph at opacity:0 on page load and left the whole thesis
          // invisible until (and unless) the ScrollTrigger fired.
          tl.from(missionText, {
            y: 16,
            opacity: 0,
            duration: 0.6,
            ease: "power3.out",
            immediateRender: false,
            clearProps: "y,opacity",
          });
          // `amount` spreads the whole stagger across every word, so the ripple
          // finishes in a fixed ~350ms no matter how long the copy gets.
          // Floor of 0.18 opacity — never fully invisible, so the text is
          // readable even mid-animation.
          tl.from(words, {
            opacity: 0.18,
            duration: 0.4,
            stagger: { amount: 0.35, from: "start" },
            ease: "power2.out",
            immediateRender: false,
            clearProps: "opacity",
          }, 0.08);
        }

        // ─── 8. Testimonial cards cascade ───────────────────────────
        const testCards = document.querySelectorAll(".test-card");
        if (testCards.length) {
          gsap.from(testCards, {
            y: 40,
            opacity: 0,
            duration: 0.8,
            stagger: 0.09,
            ease: "power3.out",
            immediateRender: false,
            clearProps: "y,opacity",
            scrollTrigger: {
              trigger: testCards[0],
              start: "top 85%",
              once: true,
            },
          });
        }

      });

      return ctx;
    };

    // Slight delay to let the DOM settle before measuring scroll triggers
    const timer = setTimeout(() => {
      const ctx = init();
      ScrollTrigger.refresh();
      // Store ctx for cleanup
      window.__gsapCtx = ctx;
    }, 200);

    return () => {
      clearTimeout(timer);
      if (window.__gsapCtx) {
        window.__gsapCtx.revert();
        delete window.__gsapCtx;
      }
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);
};
