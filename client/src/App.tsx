import { Suspense, lazy } from 'react';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { SignetWaxSeal } from './components/SignetLogo.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.tsx';

const AdminBlacklistAppealsPage = lazy(() =>
  import('./pages/admin/AdminBlacklistAppealsPage.tsx').then((m) => ({ default: m.AdminBlacklistAppealsPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage.tsx').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminDecisionsLogPage = lazy(() =>
  import('./pages/admin/AdminDecisionsLogPage.tsx').then((m) => ({ default: m.AdminDecisionsLogPage }))
);
const AdminFraudWorkflowPage = lazy(() =>
  import('./pages/admin/AdminFraudWorkflowPage.tsx').then((m) => ({ default: m.AdminFraudWorkflowPage }))
);
const AdminGovernancePage = lazy(() =>
  import('./pages/admin/AdminGovernancePage.tsx').then((m) => ({ default: m.AdminGovernancePage }))
);
const BlacklistAppealPage = lazy(() =>
  import('./pages/BlacklistAppealPage.tsx').then((m) => ({ default: m.BlacklistAppealPage }))
);
const BlacklistRegistryPage = lazy(() =>
  import('./pages/BlacklistRegistryPage.tsx').then((m) => ({ default: m.BlacklistRegistryPage }))
);
const CandidateComparePage = lazy(() =>
  import('./pages/candidate/CandidateComparePage.tsx').then((m) => ({ default: m.CandidateComparePage }))
);
const CandidateDashboard = lazy(() =>
  import('./pages/candidate/CandidateDashboard.tsx').then((m) => ({ default: m.CandidateDashboard }))
);
const CandidateOfferDetailPage = lazy(() =>
  import('./pages/candidate/CandidateOfferDetailPage.tsx').then((m) => ({ default: m.CandidateOfferDetailPage }))
);
const CandidateOffersPage = lazy(() =>
  import('./pages/candidate/CandidateOffersPage.tsx').then((m) => ({ default: m.CandidateOffersPage }))
);
const CandidateProfilePage = lazy(() =>
  import('./pages/candidate/CandidateProfilePage.tsx').then((m) => ({ default: m.CandidateProfilePage }))
);
const CandidateResumePage = lazy(() =>
  import('./pages/candidate/CandidateResumePage.tsx').then((m) => ({ default: m.CandidateResumePage }))
);
const CandidateUploadOfferPage = lazy(() =>
  import('./pages/candidate/CandidateUploadOfferPage.tsx').then((m) => ({ default: m.CandidateUploadOfferPage }))
);
const CompanyAdminProfilePage = lazy(() =>
  import('./pages/company/CompanyAdminProfilePage.tsx').then((m) => ({ default: m.CompanyAdminProfilePage }))
);
const CompanyBulkIssuePage = lazy(() =>
  import('./pages/company/CompanyBulkIssuePage.tsx').then((m) => ({ default: m.CompanyBulkIssuePage }))
);
const CompanyHRTeamPage = lazy(() =>
  import('./pages/company/CompanyHRTeamPage.tsx').then((m) => ({ default: m.CompanyHRTeamPage }))
);
const FraudReportingPage = lazy(() =>
  import('./pages/FraudReportingPage.tsx').then((m) => ({ default: m.FraudReportingPage }))
);
const HRCheckCandidatePage = lazy(() =>
  import('./pages/hr/HRCheckCandidatePage.tsx').then((m) => ({ default: m.HRCheckCandidatePage }))
);
const HRCompanyRecordsPage = lazy(() =>
  import('./pages/hr/HRCompanyRecordsPage.tsx').then((m) => ({ default: m.HRCompanyRecordsPage }))
);
const HRDashboard = lazy(() =>
  import('./pages/hr/HRDashboard.tsx').then((m) => ({ default: m.HRDashboard }))
);
const HRIssueOfferPage = lazy(() =>
  import('./pages/hr/HRIssueOfferPage.tsx').then((m) => ({ default: m.HRIssueOfferPage }))
);
const HRResumesPage = lazy(() =>
  import('./pages/hr/HRResumesPage.tsx').then((m) => ({ default: m.HRResumesPage }))
);
const HRVerificationQueuePage = lazy(() =>
  import('./pages/hr/HRVerificationQueuePage.tsx').then((m) => ({ default: m.HRVerificationQueuePage }))
);
const LandingPage = lazy(() =>
  import('./pages/LandingPage.tsx').then((m) => ({ default: m.LandingPage }))
);
const LedgerExplorerPage = lazy(() =>
  import('./pages/LedgerExplorerPage.tsx').then((m) => ({ default: m.LedgerExplorerPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage.tsx').then((m) => ({ default: m.LoginPage }))
);
const PublicVerifyPage = lazy(() =>
  import('./pages/PublicVerifyPage.tsx').then((m) => ({ default: m.PublicVerifyPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage.tsx').then((m) => ({ default: m.RegisterPage }))
);
const TransparencyDashboardPage = lazy(() =>
  import('./pages/TransparencyDashboardPage.tsx').then((m) => ({ default: m.TransparencyDashboardPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen parchment-surface flex flex-col items-center justify-center p-6 gap-3 text-[#1B2A41] dark:text-[#F5EFE0]">
      <SignetWaxSeal size={44} />
      <p className="font-stamp text-xs uppercase tracking-[0.2em] text-[#8E6C27] dark:text-[#D4AF63]">
        Opening Registry...
      </p>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-screen parchment-surface flex items-center justify-center p-6 text-[#1B2A41] dark:text-[#F5EFE0]">
      <div className="notary-card max-w-md w-full p-8 text-center space-y-4">
        <div className="flex justify-center">
          <SignetWaxSeal size={50} />
        </div>
        <p className="font-stamp text-xs uppercase tracking-[0.2em] text-[#7A1F2B] dark:text-[#D4AF63]">
          Entry Not Found · 404
        </p>
        <h1 className="font-display text-2xl font-bold">Page Missing from Ledger</h1>
        <p className="text-sm text-[#4B5568] dark:text-[#C7B99E]">
          The requested registry path does not exist.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center px-5 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium"
          >
            Return to Signet Home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ThemedToaster() {
  const { isDark } = useTheme();
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 3500,
        style: isDark
          ? {
              background: '#1E1712',
              color: '#F5EFE0',
              border: '1px solid rgba(212, 175, 99, 0.45)',
              fontFamily: 'Lora, Georgia, serif',
              fontSize: '13px',
            }
          : {
              background: '#FBF7EC',
              color: '#1B2A41',
              border: '1px solid rgba(184, 145, 63, 0.55)',
              fontFamily: 'Lora, Georgia, serif',
              fontSize: '13px',
            },
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify" element={<PublicVerifyPage />} />
              <Route path="/verify/:offerId" element={<PublicVerifyPage />} />
              <Route path="/ledger" element={<LedgerExplorerPage />} />
              <Route path="/appeal" element={<BlacklistAppealPage />} />

              {/* Shared Authenticated Governance & Transparency Routes */}
              <Route
                path="/transparency"
                element={
                  <ProtectedRoute
                    allowedRoles={['candidate', 'hr', 'company_admin', 'platform_admin']}
                  >
                    <TransparencyDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fraud-reports"
                element={
                  <ProtectedRoute
                    allowedRoles={['candidate', 'hr', 'company_admin', 'platform_admin']}
                  >
                    <FraudReportingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/blacklist-registry"
                element={
                  <ProtectedRoute
                    allowedRoles={['hr', 'company_admin', 'platform_admin']}
                    requireApprovedHR
                  >
                    <BlacklistRegistryPage />
                  </ProtectedRoute>
                }
              />

              {/* Candidate Portal */}
              <Route
                path="/candidate"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/offers"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateOffersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/offers/:id"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateOfferDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/upload"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateUploadOfferPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/compare"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateComparePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/resume"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateResumePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/candidate/profile"
                element={
                  <ProtectedRoute allowedRoles={['candidate']}>
                    <CandidateProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* HR Portal */}
              <Route
                path="/hr"
                element={
                  <ProtectedRoute allowedRoles={['hr']}>
                    <HRDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hr/queue"
                element={
                  <ProtectedRoute allowedRoles={['hr', 'company_admin']} requireApprovedHR>
                    <HRVerificationQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hr/issue"
                element={
                  <ProtectedRoute allowedRoles={['hr', 'company_admin']} requireApprovedHR>
                    <HRIssueOfferPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hr/check-candidate"
                element={
                  <ProtectedRoute allowedRoles={['hr', 'company_admin']} requireApprovedHR>
                    <HRCheckCandidatePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hr/resumes"
                element={
                  <ProtectedRoute allowedRoles={['hr', 'company_admin']} requireApprovedHR>
                    <HRResumesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/hr/records"
                element={
                  <ProtectedRoute allowedRoles={['hr', 'company_admin']} requireApprovedHR>
                    <HRCompanyRecordsPage />
                  </ProtectedRoute>
                }
              />

              {/* Company Admin Portal */}
              <Route
                path="/company"
                element={
                  <ProtectedRoute allowedRoles={['company_admin']}>
                    <CompanyAdminProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/company/team"
                element={
                  <ProtectedRoute allowedRoles={['company_admin']}>
                    <CompanyHRTeamPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/company/bulk-issue"
                element={
                  <ProtectedRoute allowedRoles={['company_admin']}>
                    <CompanyBulkIssuePage />
                  </ProtectedRoute>
                }
              />

              {/* Platform Admin Portal */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['platform_admin']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/governance"
                element={
                  <ProtectedRoute allowedRoles={['platform_admin']}>
                    <AdminGovernancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/fraud"
                element={
                  <ProtectedRoute allowedRoles={['platform_admin']}>
                    <AdminFraudWorkflowPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/blacklist"
                element={
                  <ProtectedRoute allowedRoles={['platform_admin']}>
                    <AdminBlacklistAppealsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/decisions"
                element={
                  <ProtectedRoute allowedRoles={['platform_admin']}>
                    <AdminDecisionsLogPage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
            <ThemedToaster />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
