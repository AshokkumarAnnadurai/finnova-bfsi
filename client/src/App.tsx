import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { LoadingState } from './components/ui/States';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AccountsPage } from './pages/AccountsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { CompliancePage } from './pages/CompliancePage';
import { CustomerDetailPage } from './pages/CustomerDetailPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { InsurancePage } from './pages/InsurancePage';
import { LoansPage } from './pages/LoansPage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage } from './pages/TransactionsPage';

function ProtectedRoute({
  permission,
  children,
}: {
  permission?: string;
  children: React.ReactNode;
}) {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <LoadingState label="Restoring FinNova session..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="rounded-xl border border-rose-200 bg-white p-8 text-center max-w-md mx-auto mt-12 shadow-xs">
        <div className="mx-auto h-12 w-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#10243A]">Access Restricted</h2>
        <p className="mt-1.5 text-xs text-slate-600">
          Your current role (<strong>{user.role}</strong>) does not have permission to access this module.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <LoadingState label="Checking authentication..." />
      </div>
    );
  }
  if (user) {
    return <Navigate to="/" replace />;
  }
  return <LoginPage />;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginRoute />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <ProtectedRoute permission="dashboard:view">
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="customers"
                element={
                  <ProtectedRoute permission="customers:read">
                    <CustomersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="customers/:id"
                element={
                  <ProtectedRoute permission="customers:read">
                    <CustomerDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="accounts"
                element={
                  <ProtectedRoute permission="accounts:read">
                    <AccountsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="transactions"
                element={
                  <ProtectedRoute permission="transactions:read">
                    <TransactionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="loans"
                element={
                  <ProtectedRoute permission="loans:read">
                    <LoansPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="insurance"
                element={
                  <ProtectedRoute permission="insurance:read">
                    <InsurancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="payments"
                element={
                  <ProtectedRoute permission="payments:read">
                    <PaymentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="compliance"
                element={
                  <ProtectedRoute permission="compliance:read">
                    <CompliancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ProtectedRoute permission="reports:view">
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="ai-assistant"
                element={
                  <ProtectedRoute permission="ai:use">
                    <AiAssistantPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="notifications"
                element={
                  <ProtectedRoute>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
