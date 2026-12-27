import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '@shared/context/AuthContext';
import LoadingState from '@shared/components/common/LoadingState';
import AnalystLayout from '@/layout/AnalystLayout';
import AnalystLogin from '@/pages/AnalystLogin';
import AnalystNotFound from '@/pages/AnalystNotFound';

const AnalystDashboard = lazy(() => import('@/pages/AnalystDashboard'));
const AnalystTransactions = lazy(() => import('@/pages/AnalystTransactions'));
const FraudDetection = lazy(() => import('@/pages/FraudDetection'));
const InvestigationCases = lazy(() => import('@/pages/InvestigationCases'));
const AnomalyDetection = lazy(() => import('@/pages/AnomalyDetection'));
const Explainability = lazy(() => import('@/pages/Explainability'));
const AlertsNotifications = lazy(() => import('@/pages/AlertsNotifications'));
const AnalystReports = lazy(() => import('@/pages/AnalystReports'));
const ProfileSettings = lazy(() => import('@/pages/ProfileSettings'));

function RequireAnalyst({ children }: { children: ReactNode }) {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();
  if (!isAuthenticated || role !== 'analyst') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

function AnalystRootRedirect() {
  const { isAuthenticated, role } = useAuth();
  return <Navigate to={isAuthenticated && role === 'analyst' ? '/analyst/dashboard' : '/login'} replace />;
}

const pageFallback = <LoadingState label="Loading Analyst Workspace…" className="min-h-[60vh]" />;

export default function App() {
  return (
    <Suspense fallback={pageFallback}>
      <Routes>
        <Route path="/" element={<AnalystRootRedirect />} />
        <Route path="/login" element={<AnalystLogin />} />

        <Route
          path="/analyst"
          element={
            <RequireAnalyst>
              <AnalystLayout />
            </RequireAnalyst>
          }
        >
          <Route index element={<Navigate to="/analyst/dashboard" replace />} />
          <Route path="dashboard" element={<AnalystDashboard />} />
          <Route path="transactions" element={<AnalystTransactions />} />
          <Route path="fraud-detection" element={<FraudDetection />} />
          <Route path="cases" element={<InvestigationCases />} />
          <Route path="anomaly-detection" element={<AnomalyDetection />} />
          <Route path="explainability" element={<Explainability />} />
          <Route path="alerts" element={<AlertsNotifications />} />
          <Route path="reports" element={<AnalystReports />} />
          <Route path="profile" element={<ProfileSettings />} />
          <Route path="*" element={<AnalystNotFound />} />
        </Route>

        <Route path="*" element={<AnalystNotFound />} />
      </Routes>
    </Suspense>
  );
}
