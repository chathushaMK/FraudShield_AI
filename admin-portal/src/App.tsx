import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '@shared/context/AuthContext';
import LoadingState from '@shared/components/common/LoadingState';
import AdminLayout from '@/layout/AdminLayout';
import AdminLogin from '@/pages/AdminLogin';
import AdminNotFound from '@/pages/AdminNotFound';

const AdminDashboard = lazy(() => import('@/pages/AdminDashboard'));
const UserManagement = lazy(() => import('@/pages/UserManagement'));
const FraudMonitoring = lazy(() => import('@/pages/FraudMonitoring'));
const ModelManagement = lazy(() => import('@/pages/ModelManagement'));
const AdminModelPerformance = lazy(() => import('@/pages/AdminModelPerformance'));
const AdminReports = lazy(() => import('@/pages/AdminReports'));
const SystemConfiguration = lazy(() => import('@/pages/SystemConfiguration'));
const AuditLogs = lazy(() => import('@/pages/AuditLogs'));
const AdminSettings = lazy(() => import('@/pages/AdminSettings'));

function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();
  if (!isAuthenticated || role !== 'admin') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <>{children}</>;
}

function AdminRootRedirect() {
  const { isAuthenticated, role } = useAuth();
  return <Navigate to={isAuthenticated && role === 'admin' ? '/admin/dashboard' : '/login'} replace />;
}

const pageFallback = <LoadingState label="Loading Admin Console…" className="min-h-[60vh]" />;

export default function App() {
  return (
    <Suspense fallback={pageFallback}>
      <Routes>
        <Route path="/" element={<AdminRootRedirect />} />
        <Route path="/login" element={<AdminLogin />} />

        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="users" element={<UserManagement />} />
          <Route path="fraud-monitoring" element={<FraudMonitoring />} />
          <Route path="models" element={<ModelManagement />} />
          <Route path="model-performance" element={<AdminModelPerformance />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="system-config" element={<SystemConfiguration />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="*" element={<AdminNotFound />} />
        </Route>

        <Route path="*" element={<AdminNotFound />} />
      </Routes>
    </Suspense>
  );
}
