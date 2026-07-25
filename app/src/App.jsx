import { Suspense, lazy } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import { Cursor } from "@/components/ui/Cursor";
import { ScrollProgress } from "@/components/ui/ScrollProgress";
import { ToastContainer } from "@/components/ui/Toast";
import { ConfirmProvider } from "@/components/ui/Modal";
import { AuthProvider } from "@/lib/auth";
import { ErrorBoundary } from "@/lib/ErrorBoundary";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { GuestRoute } from "@/components/auth/GuestRoute";
import { ProApprovalGate } from "@/components/auth/ProApprovalGate";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

// ─── Lazy-loaded pages ────────────────────────────────────────────────────────
// Public
const Landing             = lazy(() => import("@/pages/Landing").then(m => ({ default: m.Landing })));
const Login               = lazy(() => import("@/pages/Login").then(m => ({ default: m.Login })));
const Signup              = lazy(() => import("@/pages/Signup").then(m => ({ default: m.Signup })));
const ForgotPassword      = lazy(() => import("@/pages/ForgotPassword").then(m => ({ default: m.ForgotPassword })));
const ResetPassword       = lazy(() => import("@/pages/ResetPassword").then(m => ({ default: m.ResetPassword })));
const NotFound            = lazy(() => import("@/pages/NotFound").then(m => ({ default: m.NotFound })));
const LegalPage           = lazy(() => import("@/pages/LegalPage").then(m => ({ default: m.LegalPage })));
const VerifyEmail         = lazy(() => import("@/pages/VerifyEmail").then(m => ({ default: m.VerifyEmail })));

// Onboarding (semi-public — user just signed up but has no role yet)
const DeveloperOnboarding    = lazy(() => import("@/pages/DeveloperOnboarding").then(m => ({ default: m.DeveloperOnboarding })));
const ProfessionalOnboarding = lazy(() => import("@/pages/ProfessionalOnboarding").then(m => ({ default: m.ProfessionalOnboarding })));

// Protected — developer
const DeveloperDashboard = lazy(() => import("@/pages/DeveloperDashboard").then(m => ({ default: m.DeveloperDashboard })));
const AISetup            = lazy(() => import("@/pages/AISetup").then(m => ({ default: m.AISetup })));
const AIRoom             = lazy(() => import("@/pages/AIRoom").then(m => ({ default: m.AIRoom })));
const AIReport           = lazy(() => import("@/pages/AIReport").then(m => ({ default: m.AIReport })));
const StrangerMatch      = lazy(() => import("@/pages/StrangerMatch").then(m => ({ default: m.StrangerMatch })));

// Protected — professional
const ProfessionalDashboard = lazy(() => import("@/pages/ProfessionalDashboard").then(m => ({ default: m.ProfessionalDashboard })));
const Requests           = lazy(() => import("@/pages/Requests").then(m => ({ default: m.Requests })));
const Earnings           = lazy(() => import("@/pages/Earnings").then(m => ({ default: m.Earnings })));

// Protected — admin
const Admin              = lazy(() => import("@/pages/Admin").then(m => ({ default: m.Admin })));

// Protected — shared
const LiveRoom           = lazy(() => import("@/pages/LiveRoom").then(m => ({ default: m.LiveRoom })));
const Professionals      = lazy(() => import("@/pages/Professionals").then(m => ({ default: m.Professionals })));
const BookingFlow        = lazy(() => import("@/pages/BookingFlow").then(m => ({ default: m.BookingFlow })));
const Profile            = lazy(() => import("@/pages/Profile").then(m => ({ default: m.Profile })));
const Community          = lazy(() => import("@/pages/Community").then(m => ({ default: m.Community })));
const Leaderboard        = lazy(() => import("@/pages/Leaderboard").then(m => ({ default: m.Leaderboard })));
const Sessions           = lazy(() => import("@/pages/Sessions").then(m => ({ default: m.Sessions })));
const Settings           = lazy(() => import("@/pages/Settings").then(m => ({ default: m.Settings })));
const GDRooms            = lazy(() => import("@/pages/GDRooms").then(m => ({ default: m.GDRooms })));
const GDRoom             = lazy(() => import("@/pages/GDRoom").then(m => ({ default: m.GDRoom })));

// ─── Route-level loading fallback ─────────────────────────────────────────────
const PageLoader = () => (
  <div className="flex min-h-screen items-center justify-center bg-bg">
    <div className="flex flex-col items-center gap-4">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink" />
      <p className="eyebrow text-ink-3">Loading…</p>
    </div>
  </div>
);

// Shorthand wrappers
const P = ({ children, role }) => <ProtectedRoute requiredRole={role}>{children}</ProtectedRoute>;

export default function App() {
  const location = useLocation();
  useScrollReveal(location.pathname);

  const tree = (
    <AuthProvider>
      <ScrollProgress />
      <Cursor />
      <ToastContainer />
      <ConfirmProvider>
        <ErrorBoundary>
          <div key={location.pathname} className="route-transition">
            <Suspense fallback={<PageLoader />}>
              <Routes location={location}>
                {/* ── Public ─────────────────────────────────────────────── */}
                <Route path="/"                    element={<Landing />} />
                {/* Guest-only: an already-signed-in user hitting these is
                    bounced to their dashboard so they can't re-login or open a
                    second sign-up from another tab. */}
                <Route path="/login"               element={<GuestRoute><Login /></GuestRoute>} />
                <Route path="/signup"              element={<GuestRoute><Signup /></GuestRoute>} />
                <Route path="/forgot-password"     element={<ForgotPassword />} />
                <Route path="/reset-password"      element={<ResetPassword />} />
                <Route path="/verify-email"        element={<VerifyEmail />} />

                {/* ── Onboarding — guest/mid-onboarding only. Unauthenticated
                    email signups pass through (the wizard signs them up on its
                    final step); a user who has already completed onboarding is
                    bounced to their dashboard so they can't re-register. */}
                <Route path="/onboarding/developer"     element={<GuestRoute allowOnboarding><DeveloperOnboarding /></GuestRoute>} />
                <Route path="/onboarding/professional"  element={<GuestRoute allowOnboarding><ProfessionalOnboarding /></GuestRoute>} />

                {/* ── Developer ──────────────────────────────────────────── */}
                {/* Role-guarded: professionals landing here (e.g. via an old
                    link) get bounced to their own dashboard instead of the app
                    silently switching into developer mode. */}
                <Route path="/dashboard/developer"      element={<P role="DEVELOPER"><DeveloperDashboard /></P>} />
                <Route path="/interview/ai"             element={<P role="DEVELOPER"><AISetup /></P>} />
                <Route path="/interview/ai/room/:sessionId"    element={<P role="DEVELOPER"><AIRoom /></P>} />
                <Route path="/interview/ai/report/:sessionId"  element={<P role="DEVELOPER"><AIReport /></P>} />
                <Route path="/interview/stranger"       element={<P role="DEVELOPER"><StrangerMatch /></P>} />

                {/* ── Professional ───────────────────────────────────────── */}
                {/* Work pages stay locked behind admin approval (ProApprovalGate)
                    until professional.verified — matching the backend, which
                    won't let an unapproved pro accept requests anyway. */}
                <Route path="/dashboard/professional"   element={<P role="PROFESSIONAL"><ProfessionalDashboard /></P>} />
                <Route path="/requests"                 element={<P role="PROFESSIONAL"><ProApprovalGate><Requests /></ProApprovalGate></P>} />
                <Route path="/earnings"                 element={<P role="PROFESSIONAL"><ProApprovalGate><Earnings /></ProApprovalGate></P>} />

                {/* ── Admin ──────────────────────────────────────────────── */}
                <Route path="/admin"                    element={<P role="ADMIN"><Admin /></P>} />
                {/* An admin previewing a user renders inside the admin console,
                    not the end-user shell. Same guard, so no privilege change. */}
                <Route path="/admin/users/:userId"      element={<P role="ADMIN"><Admin /></P>} />

                {/* ── Shared protected ───────────────────────────────────── */}
                <Route path="/interview/room/:roomCode" element={<P><LiveRoom /></P>} />
                <Route path="/professionals"            element={<P><Professionals /></P>} />
                <Route path="/book/:proId"              element={<P role="DEVELOPER"><BookingFlow /></P>} />
                <Route path="/profile/:userId"          element={<P><Profile /></P>} />
                <Route path="/profile/me"              element={<P><Profile /></P>} />
                <Route path="/community"               element={<P><Community /></P>} />
                <Route path="/leaderboard"             element={<P><Leaderboard /></P>} />
                <Route path="/sessions"               element={<P><ProApprovalGate><Sessions /></ProApprovalGate></P>} />
                <Route path="/settings"               element={<P><Settings /></P>} />
                <Route path="/gd/rooms"               element={<P><GDRooms /></P>} />
                <Route path="/gd/room/:roomId"        element={<P><GDRoom /></P>} />

                {/* ── Legal ──────────────────────────────────────────────── */}
                <Route path="/privacy"     element={<LegalPage />} />
                <Route path="/terms"       element={<LegalPage />} />
                <Route path="/cookies"     element={<LegalPage />} />
                <Route path="/disclosures" element={<LegalPage />} />

                {/* ── 404 ────────────────────────────────────────────────── */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </div>
        </ErrorBoundary>
      </ConfirmProvider>
    </AuthProvider>
  );

  return GOOGLE_CLIENT_ID
    ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>{tree}</GoogleOAuthProvider>
    : tree;
}
