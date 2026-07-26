import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { MetaTag } from "@/components/ui/MetaTag";

// Two halves of one flowing statement: the problem in full-contrast ink, the
// answer in ink-3. Keeping them as two word arrays (rather than two <p>s)
// preserves the existing per-word reveal and the section's layout untouched.
const words1 = "Most developers prepare for interviews alone. They solve coding problems, read interview experiences, and watch tutorials—but rarely get realistic interview practice.".split(" ");
const words2 = "InterviewAce brings everything together in one place: AI interviews for daily practice, experienced engineers for expert feedback, and peer mock interviews that help you build confidence before the real interview.".split(" ");

export const Mission = () => {
  // id="mission" is the footer's "Our Mission" target — this section *is* the
  // mission statement, so the link resolves to real content, not a stub page.
  return (
    <section id="mission" className="px-6 py-24 lg:px-10 lg:py-32">
      <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-2">
          <MetaTag>The thesis</MetaTag>
        </div>
        <div className="lg:col-span-8">
          {/* Caps the measure without touching the grid: the column is still
              col-span-8, the line just wraps earlier. At the full 884px this
              ran to ~60 characters a line, past comfortable reading length. */}
          <p className="mission-words display text-[24px] leading-[1.25] sm:text-[30px] lg:max-w-[760px] lg:text-[34px]">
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
