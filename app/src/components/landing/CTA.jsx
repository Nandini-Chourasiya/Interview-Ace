import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";
import { SplitText } from "@/components/ui/SplitText";

export const CTA = () => {
  return (
    <section id="cta" className="px-6 py-12 lg:px-10 lg:py-20">
      <div className="mx-auto max-w-[1400px]">
        <div className="relative overflow-hidden rounded-3xl bg-brand-lime p-10 text-[#0a0a0a] lg:p-20">
          <div className="absolute inset-0 bg-grid opacity-30" />
          <div className="absolute -bottom-20 -right-20 h-80 w-80 rounded-full bg-black/5 blur-2xl" />
          <div className="relative grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-8">
              <MetaTag className="text-black/60">Start practicing</MetaTag>
              <h2 className="display-xl mt-4 text-[44px] leading-[0.98] lg:text-[88px]">
                <SplitText text="Your next interview" stagger={26} /><br />
                <span className="text-black/55"><SplitText text="is the one that counts." stagger={26} /></span>
              </h2>
            </div>
            <div className="flex flex-col justify-end lg:col-span-4">
              {/* No plan or quota promises here while pricing is still being
                  decided — the numbers this used to name weren't enforced
                  anywhere, and the Pricing section that backed them is gone. */}
              <p className="mb-6 text-[16px] leading-[1.55] text-black/75">
                Create an account and start with an AI interview today. No card required.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link to="/signup">
                  <Button size="lg" iconRight={<Arrow />} className="!bg-black !text-[#d6f33d] hover:!bg-black/85">Get started free</Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline" size="lg" className="!border-black/40 !text-black hover:!bg-black/5">Sign in</Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

const Arrow = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);
