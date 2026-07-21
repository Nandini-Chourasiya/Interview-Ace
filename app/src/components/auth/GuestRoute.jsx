import { Navigate } from "react-router-dom";
import { useAuth, needsOnboarding } from "@/lib/auth";

const homeFor = (role) => {
  const r = role?.toUpperCase();
  return r === "ADMIN" ? "/admin"
    : r === "PROFESSIONAL" ? "/dashboard/professional"
    : "/dashboard/developer";
};

const onboardingFor = (role) =>
  role?.toUpperCase() === "PROFESSIONAL" ? "/onboarding/professional" : "/onboarding/developer";

/**
 * Guard for pages a signed-in user should not see: /login, /signup and the
 * onboarding wizard. Prevents an already-authenticated user (e.g. logged in on
 * another tab) from opening the sign-up flow and creating a second account.
 *
 * - Not authenticated → render the page (normal guest flow, incl. the
 *   email-signup wizard which is unauthenticated until its final step).
 * - Authenticated but onboarding not finished → only the onboarding pages are
 *   allowed (allowOnboarding); login/signup bounce to the onboarding wizard.
 * - Authenticated and onboarded → always bounce to their dashboard.
 */
export const GuestRoute = ({ children, allowOnboarding = false }) => {
  const { user, ready } = useAuth();

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink" />
          <p className="eyebrow text-ink-3">Loading…</p>
        </div>
      </div>
    );
  }

  if (user) {
    if (needsOnboarding(user)) {
      return allowOnboarding ? children : <Navigate to={onboardingFor(user.role)} replace />;
    }
    return <Navigate to={homeFor(user.role)} replace />;
  }

  return children;
};
