import { PillNav } from "@/components/ui/PillNav";
import { FloatingOrbs } from "@/components/ui/FloatingOrbs";
import { Hero } from "@/components/landing/Hero";
import { TagsMarquee } from "@/components/landing/TagsMarquee";
import { HeroFanOut } from "@/components/landing/HeroFanOut";
import { Marquee } from "@/components/landing/Marquee";
import { Mission } from "@/components/landing/Mission";
import { Features } from "@/components/landing/Features";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Stats } from "@/components/landing/Stats";
// Pricing intentionally not rendered — the pricing model isn't ready for
// launch. components/landing/Pricing.jsx is left in place, unreferenced, so it
// can be re-enabled by restoring this import and the <Pricing /> below.
import { FAQ } from "@/components/landing/FAQ";
import { CTA } from "@/components/landing/CTA";
import { Footer } from "@/components/landing/Footer";
import { useGSAPAnimations } from "@/hooks/useGSAPAnimations";

export const Landing = () => {
  useGSAPAnimations();
  return (
    <main id="main-content" className="min-h-screen bg-bg text-ink" aria-label="InterviewAce landing page">
      <FloatingOrbs />
      <div className="page-gradient-wash" aria-hidden="true" />
      <PillNav />
      <Hero />
      <TagsMarquee />
      <HeroFanOut />
      <Marquee />
      <Mission />
      <Features />
      <HowItWorks />
      <Stats />
      <FAQ />
      <CTA />
      <Footer />
    </main>
  );
};
