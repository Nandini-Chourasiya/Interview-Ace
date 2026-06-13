import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";

const words1 = "Most developers practice in isolation, get no real feedback, and walk into interviews unprepared.".split(" ");
const words2 = "InterviewAce is the practice loop you don't get from LeetCode, ChatGPT, or your one mentor friend. AI interviews 24/7, verified senior engineers when you're ready for the real thing, and anonymous peers when you need to feel the nerves before they count.".split(" ");

export const Mission = () => {
  return (
    <section className="px-6 py-24 lg:px-10 lg:py-32">
      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-2">
          <MetaTag>The thesis</MetaTag>
        </div>
        <div className="lg:col-span-8">
          <p className="mission-words display text-[24px] leading-[1.25] sm:text-[30px] lg:text-[34px]">
            {words1.map((w, i) => (
              <span key={`a${i}`} className="w">{w}{" "}</span>
            ))}
            {words2.map((w, i) => (
              <span key={`b${i}`} className="w text-ink-3">{w}{" "}</span>
            ))}
          </p>
        </div>
        <div className="flex items-end lg:col-span-2">
          <Link to="/signup">
            <Button variant="outline" size="md" iconRight={<Arrow />}>
              Get started
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
};

const Arrow = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
    <path d="M3 8h10" />
    <path d="M9 4l4 4-4 4" />
  </svg>
);
