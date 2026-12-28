import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import AuthenticatedLayout from '@/components/AuthenticatedLayout';
import { Toaster } from '@/components/ui/sonner';
import { PWAInstallPrompt } from '@/components/PWAInstallPrompt';
import { Analytics } from '@vercel/analytics/react';
import RouteMetadata from '@/components/RouteMetadata';
import { getDashboardRoute } from '@/lib/authNavigation';

// Pages
const LandingPage = lazy(() => import('@/pages/LandingPage'));
const UnifiedDashboard = lazy(() => import('@/pages/UnifiedDashboard'));
const LessonDetailPage = lazy(() => import('@/pages/lessons/LessonDetailPage'));
const Login = lazy(() => import('@/pages/Login'));
const Register = lazy(() => import('@/pages/register/Register'));
const VerifyEmail = lazy(() => import('@/pages/register/VerifyEmail'));
const PublicProfile = lazy(() => import('@/pages/PublicProfile'));
const TermsOfService = lazy(() => import('@/pages/TermsOfService'));

const VerifyStudentEmail = lazy(() => import('@/pages/register/VerifyStudentEmail'));
// Dashboards
const PlatformAdminDashboard = lazy(() => import('@/dashboards/PlatformAdminDashboard'));
import AdminLayout from '@/components/AdminLayout';
const UserManagement = lazy(() => import('@/pages/admin/UserManagement'));
const SystemAnalytics = lazy(() => import('@/pages/admin/SystemAnalytics'));
const ContentModeration = lazy(() => import('@/pages/admin/ContentModeration'));
const GlobalMonitoring = lazy(() => import('@/pages/admin/GlobalMonitoring'));
const DashboardAnnouncementManagement = lazy(() => import('@/pages/admin/DashboardAnnouncementManagement'));
const LivTeamsPromotionModeration = lazy(() => import('@/pages/admin/LivTeamsPromotionModeration'));

// Parent Pages

// Feature Pages
const Announcements = lazy(() => import('@/pages/features/Announcements'));
const DashboardBanners = lazy(() => import('@/pages/features/DashboardBanners'));
const Chat = lazy(() => import('@/pages/features/Chat'));
const LiveFund = lazy(() => import('@/pages/features/LiveFund'));
const HannaAI = lazy(() => import('@/pages/features/HannaChatIntegrated'));
const CreateAnnouncement = lazy(() => import('@/pages/features/CreateAnnouncement'));
const Tearn = lazy(() => import('@/pages/features/tearn/TearnDashboard'));
const Payments = lazy(() => import('@/pages/features/Payments'));
const Profile = lazy(() => import('@/pages/features/Profile'));
const Settings = lazy(() => import('@/pages/features/Settings'));
const Mentory = lazy(() => import('@/pages/features/Mentory'));
const MentorProfilePage = lazy(() => import('@/pages/features/MentorProfilePage'));
const MentorDeepAnalysisPage = lazy(() => import('@/pages/mentor/MentorDeepAnalysisPage'));
const MentorRegistrationsPage = lazy(() => import('@/pages/mentor/MentorRegistrationsPage'));
const MentorLessonAnalysisPage = lazy(() => import('@/pages/mentor/MentorLessonAnalysisPage'));
const MentorEarningsPage = lazy(() => import('@/pages/mentor/MentorEarningsPage'));
const MentorPayoutsPage = lazy(() => import('@/pages/mentor/MentorPayoutsPage'));

// New Global Features
const LivTeams = lazy(() => import('@/pages/features/liv-teams/LivTeams'));
const TeamWorkspace = lazy(() => import('@/pages/features/liv-teams/TeamWorkspace'));
const TeamMeetingRoom = lazy(() => import('@/pages/features/liv-teams/TeamMeetingRoom'));
const TeamInvitationPage = lazy(() => import('@/pages/features/liv-teams/TeamInvitationPage'));


// TEARN Features

// About Pages
import About from '@/pages/about/About';
import AboutSchools from '@/pages/about/AboutSchools';
import AboutTeachers from '@/pages/about/AboutTeachers';
import AboutStudents from '@/pages/about/AboutStudents';
import AboutParents from '@/pages/about/AboutParents';
import Support from '@/pages/Support';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import PWADebug from '@/pages/PWADebug';

import './App.css';
import './gemini-theme.css';

/**
 * ProtectedRoute Component
 * 
 * Ensures only authenticated users can access protected routes.
 * Shows loading animation during initial auth state check.
 * Optionally restricts access based on user roles.
 * 
 * @param children - The component to render if user is authenticated
 * @param allowedRoles - Optional array of roles allowed to access this route
 */
function PageSkeleton() {
  return <div className="page-skeleton" role="status" aria-label="Loading content" aria-busy="true"><span className="skeleton-bar skeleton-brand" /><span className="skeleton-bar skeleton-heading" /><span className="skeleton-bar skeleton-copy" /><span className="skeleton-bar skeleton-copy short" /><span className="skeleton-grid"><i /><i /><i /></span></div>;
}

function LaunchSplash() {
  return <main className="golearn-launch-splash" role="status" aria-label="Launching GoLearn" aria-busy="true">
    <img src="/golearn-wordmark.png" alt="GoLearn" width="286" height="111" />
  </main>;
}

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: string[] }) {
  const { isAuthenticated, userRole, initialLoadComplete } = useAuth();
  const location = useLocation();

  // Show loading animation during initial auth check
  // This prevents flash of login page for authenticated users
  if (!initialLoadComplete) {
    return <LaunchSplash />;
  }

  // Redirect unauthenticated users to login page, preserving the intended
  // destination so they return to it after signing in (deep links)
  if (!isAuthenticated) {
    const intended = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" state={{ from: intended }} replace />;
  }

  // Email verification is now handled elegantly directly in the Profile page
  // Users are no longer blocked from accessing their dashboard

  // Check role-based access control if roles are specified
  if (allowedRoles && userRole && !allowedRoles.includes(userRole)) {
    return <Navigate to={getDashboardRoute(userRole) || '/'} replace />;
  }

  return <>{children}</>;
}

/**
 * PublicRoute Component
 * 
 * Handles public pages (landing, login, register, etc.)
 * Redirects authenticated users to their respective dashboards.
 * Shows loading animation during initial auth check to prevent redirect flashing.
 * 
 * @param children - The component to render if user is not authenticated
 */
function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, userRole, initialLoadComplete } = useAuth();
  const location = useLocation();

  // Show loading animation during initial auth check
  // This prevents flash of landing page for authenticated users
  if (!initialLoadComplete) {
    return <LaunchSplash />;
  }

  // Redirect authenticated users: honor a preserved deep-link destination
  // first, otherwise use the shared role dashboard mapping.
  if (isAuthenticated && userRole) {
    const from = (location.state as { from?: string } | null)?.from;
    if (from && from !== '/login' && from !== '/register' && from !== '/get-started') {
      return <Navigate to={from} replace />;
    }
    return <Navigate to={getDashboardRoute(userRole) || '/login'} replace />;
  }

  return <>{children}</>;
}

/**
 * PublicAccessibleRoute Component
 * 
 * Allows BOTH authenticated and unauthenticated users to access pages.
 * Used for pages like Support, Privacy Policy, About that should be accessible to everyone.
 * Shows loading animation during initial auth check.
 * 
 * @param children - The component to render
 */
function PublicAccessibleRoute({ children }: { children: React.ReactNode }) {
  const { initialLoadComplete } = useAuth();

  // Show loading animation during initial auth check
  if (!initialLoadComplete) {
    return <LaunchSplash />;
  }

  return <>{children}</>;
}

/**
 * AppRoutes Component
 * 
 * Defines all application routes with proper protection and access control.
 * Routes are organized by type: public, protected, dashboards, and features.
 */
function AppRoutes() {
  return (
    <>
      <RouteMetadata />
      <Suspense fallback={<PageSkeleton />} >
      <Routes>
      {/* Public Routes - Accessible to all, but redirect authenticated users to dashboard */}
      <Route path="/" element={<PublicRoute><LandingPage /></PublicRoute>} />
      <Route path="/get-started" element={<Navigate to="/register" replace />} />
      <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
      <Route path="/register/student" element={<Navigate to="/register?role=student" replace />} />
      <Route path="/register/teacher" element={<Navigate to="/register?role=teacher" replace />} />
      <Route path="/register/school-admin" element={<Navigate to="/register?role=school_admin" replace />} />
      <Route path="/register/parent" element={<Navigate to="/register?role=parent" replace />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      
      <Route path="/register/verify-student" element={<PublicRoute><VerifyStudentEmail /></PublicRoute>} />
      {/* About Pages - Accessible to all users (public) */}
      <Route path="/about" element={<PublicAccessibleRoute><About /></PublicAccessibleRoute>} />
      <Route path="/about/schools" element={<PublicAccessibleRoute><AboutSchools /></PublicAccessibleRoute>} />
      <Route path="/about/teachers" element={<PublicAccessibleRoute><AboutTeachers /></PublicAccessibleRoute>} />
      <Route path="/about/students" element={<PublicAccessibleRoute><AboutStudents /></PublicAccessibleRoute>} />
      <Route path="/about/parents" element={<PublicAccessibleRoute><AboutParents /></PublicAccessibleRoute>} />

      {/* Support & Legal Pages - Accessible to all users (both authenticated and unauthenticated) */}
      <Route path="/support" element={<PublicAccessibleRoute><Support /></PublicAccessibleRoute>} />
      <Route path="/privacy-policy" element={<PublicAccessibleRoute><PrivacyPolicy /></PublicAccessibleRoute>} />
      <Route path="/terms" element={<PublicAccessibleRoute><TermsOfService /></PublicAccessibleRoute>} />

      {/* Unified account landing. Legacy role-specific destinations resolve here. */}
      <Route path="/dashboard" element={<ProtectedRoute><AuthenticatedLayout><UnifiedDashboard /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/lessons/:lessonId" element={<ProtectedRoute><AuthenticatedLayout><LessonDetailPage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/student/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/teacher/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/parent/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/school-admin/*" element={<Navigate to="/dashboard" replace />} />

      {/* Platform Admin Routes - Protected, accessible only to platform admins */}
      <Route path="/admin/dashboard" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><PlatformAdminDashboard /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/users" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><UserManagement /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/analytics" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><SystemAnalytics /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/moderation" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><ContentModeration /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/monitoring" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><GlobalMonitoring /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/dashboard-announcements" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><DashboardAnnouncementManagement /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/dashboard-banners" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><DashboardBanners /></AdminLayout>
        </ProtectedRoute>
      } />
      <Route path="/admin/liv-teams-promotions" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AdminLayout><LivTeamsPromotionModeration /></AdminLayout>
        </ProtectedRoute>
      } />

      {/* Liv Teams invite links are public landing pages; workspaces require auth. */}
      <Route path="/features/liv-teams/invite/:inviteId" element={<PublicAccessibleRoute><TeamInvitationPage /></PublicAccessibleRoute>} />
      <Route path="/features/liv-teams" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}><AuthenticatedLayout><LivTeams /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/features/liv-teams/workspace/:teamId" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}><AuthenticatedLayout><TeamWorkspace /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/features/liv-teams/meeting/:teamId/:meetingId" element={<ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}><AuthenticatedLayout><TeamMeetingRoom /></AuthenticatedLayout></ProtectedRoute>} />

      {/* Shared Feature Routes - Protected, accessible to all authenticated users */}
      <Route path="/mentory" element={<ProtectedRoute><AuthenticatedLayout><Mentory /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/mentory/profile/:mentorId" element={<ProtectedRoute><AuthenticatedLayout><MentorProfilePage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/mentory/:mentorshipId" element={<ProtectedRoute><AuthenticatedLayout><Mentory /></AuthenticatedLayout></ProtectedRoute>} />
      {/* Mentor deep analysis: registrations, per-lesson earnings and payouts (teacher accounts) */}
      <Route path="/mentor/analytics" element={<ProtectedRoute allowedRoles={['teacher']}><AuthenticatedLayout><MentorDeepAnalysisPage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/mentor/analytics/registrations" element={<ProtectedRoute allowedRoles={['teacher']}><AuthenticatedLayout><MentorRegistrationsPage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/mentor/analytics/lessons/:lessonId" element={<ProtectedRoute allowedRoles={['teacher']}><AuthenticatedLayout><MentorLessonAnalysisPage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/mentor/analytics/earnings" element={<ProtectedRoute allowedRoles={['teacher']}><AuthenticatedLayout><MentorEarningsPage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/mentor/analytics/payouts" element={<ProtectedRoute allowedRoles={['teacher']}><AuthenticatedLayout><MentorPayoutsPage /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/updates" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}>
          <AuthenticatedLayout><Announcements /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      <Route path="/updates/create" element={
        <ProtectedRoute allowedRoles={['platform_admin']}>
          <AuthenticatedLayout><CreateAnnouncement /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      <Route path="/announcements/*" element={<Navigate to="/updates" replace />} />
      <Route path="/features/liv-fund" element={<ProtectedRoute><AuthenticatedLayout><LiveFund /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/features/hanna-ai" element={<ProtectedRoute><AuthenticatedLayout><HannaAI /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/features/tearn" element={<ProtectedRoute><AuthenticatedLayout><Tearn /></AuthenticatedLayout></ProtectedRoute>} />
      <Route path="/chat" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}>
          <AuthenticatedLayout><Chat /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      {/* Deep link into a specific conversation (shareable) */}
      <Route path="/chat/:chatId" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}>
          <AuthenticatedLayout><Chat /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      {/* Shareable public profile page */}
      <Route path="/profile/:userId" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}>
          <AuthenticatedLayout><PublicProfile /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      <Route path="/payments" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'platform_admin']}> 
          <AuthenticatedLayout><Payments /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      <Route path="/profile" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}>
          <AuthenticatedLayout><Profile /></AuthenticatedLayout>
        </ProtectedRoute>
      } />
      <Route path="/settings" element={
        <ProtectedRoute allowedRoles={['student', 'teacher', 'school_admin', 'parent', 'platform_admin']}>
          <AuthenticatedLayout><Settings /></AuthenticatedLayout>
        </ProtectedRoute>
      } />

      {/* Retired standalone tools redirect to the unified account; shared services remain available to retained features. */}
      <Route path="/courses/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/calendar/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard/documents/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/features/liv-mart/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/admin/livmart-moderation" element={<Navigate to="/admin/dashboard" replace />} />
      <Route path="/features/calculator/*" element={<Navigate to="/dashboard" replace />} />
      <Route path="/student" element={<Navigate to="/dashboard" replace />} />
      <Route path="/teacher" element={<Navigate to="/dashboard" replace />} />
      <Route path="/parent" element={<Navigate to="/dashboard" replace />} />
      <Route path="/school-admin" element={<Navigate to="/dashboard" replace />} />

      {/* PWA Debug */}
      <Route path="/pwa-debug" element={<PWADebug />} />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
      </Suspense>
    </>
  );
}

/**
 * App Component
 * 
 * Root component that sets up:
 * - Theme provider for dark/light mode support
 * - Authentication provider for user state management
 * - Router for client-side navigation
 * - Toast notifications (Sonner)
 */
function App() {
  // PWA service worker registration disabled to prevent MIME type errors
  // Will be re-enabled once service worker configuration is fixed

  return (
    <ThemeProvider>
      <AuthProvider>
        <Router>
          <AppRoutes />
          <Toaster position="top-right" />
          <PWAInstallPrompt />
          <Analytics />
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
