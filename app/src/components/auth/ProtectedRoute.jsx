import { Navigate, useLocation } from "react-router-dom";
import { useAuth, needsOnboarding } from "@/lib/auth";

/**
 * Wraps any route that requires authentication.
 * - If auth is still loading (validating stored token) → show a minimal spinner.
 * - If unauthenticated → redirect to /login, preserving the intended path.
 * - If role mismatch → redirect to correct dashboard.
 */
export const ProtectedRoute = ({ children, requiredRole }) => {
  const { user, ready } = useAuth();
  const location = useLocation();

  // While the auth context is validating the stored token, show nothing (or a spinner).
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

  // Not logged in → redirect to login, remember where they were headed
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Users who never completed onboarding (e.g. first-time Google sign-in) must
  // finish it before reaching a dashboard. Only role-guarded routes are gated,
  // so the onboarding routes themselves can never loop.
  if (requiredRole && needsOnboarding(user)) {
    return (
      <Navigate
        to={user.role?.toUpperCase() === "PROFESSIONAL" ? "/onboarding/professional" : "/onboarding/developer"}
        replace
      />
    );
  }

  // Role mismatch: a developer trying to access the professional dashboard, etc.
  if (requiredRole && user.role?.toUpperCase() !== requiredRole.toUpperCase()) {
    const r = user.role?.toUpperCase();
    const fallback =
      r === "ADMIN" ? "/admin"
      : r === "PROFESSIONAL" ? "/dashboard/professional"
      : "/dashboard/developer";
    return <Navigate to={fallback} replace />;
  }

  return children;
};
