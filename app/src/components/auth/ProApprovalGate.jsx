import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth";

/**
 * Professionals must be approved by an admin before they can work the
 * platform: until `professional.verified` is true they're invisible to
 * developers and can't accept requests — so the work pages (Requests,
 * Schedule, Earnings, My Sessions) show this holding screen instead of
 * empty dashboards that look broken.
 *
 * Developers (and admins) pass straight through.
 */
export const ProApprovalGate = ({ children }) => {
  const { user } = useAuth();
  const isPendingPro =
    user?.role === "PROFESSIONAL" && user.professional && user.professional.verified !== true;

  if (!isPendingPro) return children;

  return (
    <AppShell role="professional" title="Pending approval" subtitle="An admin reviews every professional before they go live.">
      <div className="mx-auto max-w-[560px] rounded-3xl border border-line bg-bg-elevated p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warning/15 text-warning">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 7v5l3 3"/></svg>
        </div>
        <h2 className="display mt-5 text-[24px] text-ink">Your profile is under review</h2>
        <p className="mt-3 text-[14px] leading-[1.6] text-ink-2">
          Thanks for registering as a professional. An admin is reviewing your profile —
          once approved, you'll appear in developer search, can accept session requests,
          and this page unlocks. You'll get a notification (and an email) the moment it happens.
        </p>
        <p className="mt-4 eyebrow text-ink-3">Meanwhile, make your profile worth approving:</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link to="/settings"><Button variant="outline" size="sm">Complete your profile</Button></Link>
          <Link to="/profile/me"><Button variant="ghost" size="sm">Preview public profile</Button></Link>
        </div>
      </div>
    </AppShell>
  );
};
