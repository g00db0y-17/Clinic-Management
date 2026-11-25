import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from './lib/i18n';
import { AppProvider, useApp } from './context/AppContext';
import ErpLayout from './components/Layout';

// Public Pages
import PublicHome from './pages/PublicHome';
import PublicBooking from './pages/PublicBooking';
import PatientPortal from './pages/PatientPortal';
import WaitingRoomDisplay from './pages/WaitingRoomDisplay';
import LoginPage from './pages/LoginPage';

// ERP Pages
import DashboardPage from './pages/erp/DashboardPage';
import PatientsPage from './pages/erp/PatientsPage';
import AddPatientPage from './pages/erp/AddPatientPage';
import PatientProfilePage from './pages/erp/PatientProfilePage';
import DiseasesPage from './pages/erp/DiseasesPage';
import TemplatesPage from './pages/erp/TemplatesPage';
import PrescriptionsPage from './pages/erp/PrescriptionsPage';
import AppointmentsPage from './pages/erp/AppointmentsPage';
import LiveQueuePage from './pages/erp/LiveQueuePage';
import DoctorsPage from './pages/erp/DoctorsPage';
import DoctorVisitsPage from './pages/erp/DoctorVisitsPage';
import BillingPage from './pages/erp/BillingPage';
import PaymentsPage from './pages/erp/PaymentsPage';
import InventoryPage from './pages/erp/InventoryPage';
import PurchasesPage from './pages/erp/PurchasesPage';
import FinancePage from './pages/erp/FinancePage';
import ReportsPage from './pages/erp/ReportsPage';
import BranchesPage from './pages/erp/BranchesPage';
import StaffRolesPage from './pages/erp/StaffRolesPage';
import NotificationsPage from './pages/erp/NotificationsPage';
import AuditLogsPage from './pages/erp/AuditLogsPage';
import SettingsPage from './pages/erp/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedErpGuard({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-sky-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Loading ClinicOS ERP...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function PermissionGuard({ perm, children }: { perm: string; children: React.ReactNode }) {
  const { hasPermission } = useApp();
  if (!hasPermission(perm)) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center max-w-lg mx-auto mt-12">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Access Restricted</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Your current role does not have permission to open this module. Contact your Super Admin to update your access rules.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AppProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Clinic Routes */}
              <Route path="/" element={<PublicHome />} />
              <Route path="/book" element={<PublicBooking />} />
              <Route path="/book/:branchSlug" element={<PublicBooking />} />
              <Route path="/portal" element={<PatientPortal />} />
              <Route path="/display/:branchSlug" element={<WaitingRoomDisplay />} />
              <Route path="/login" element={<LoginPage />} />

              {/* Protected Multi-Branch ERP Routes */}
              <Route
                path="/erp"
                element={
                  <ProtectedErpGuard>
                    <ErpLayout />
                  </ProtectedErpGuard>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route
                  path="patients"
                  element={
                    <PermissionGuard perm="patients:view">
                      <PatientsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="patients/new"
                  element={
                    <PermissionGuard perm="patients:create">
                      <AddPatientPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="patients/:id"
                  element={
                    <PermissionGuard perm="patients:view">
                      <PatientProfilePage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="diseases"
                  element={
                    <PermissionGuard perm="diseases:manage">
                      <DiseasesPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="templates"
                  element={
                    <PermissionGuard perm="diseases:manage">
                      <TemplatesPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="prescriptions"
                  element={
                    <PermissionGuard perm="prescriptions:prepare">
                      <PrescriptionsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="appointments"
                  element={
                    <PermissionGuard perm="appointments:manage">
                      <AppointmentsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="queue"
                  element={
                    <PermissionGuard perm="appointments:manage">
                      <LiveQueuePage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="doctors"
                  element={
                    <PermissionGuard perm="doctors:manage">
                      <DoctorsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="doctor-visits"
                  element={
                    <PermissionGuard perm="doctor_visits:manage">
                      <DoctorVisitsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="billing"
                  element={
                    <PermissionGuard perm="billing:manage">
                      <BillingPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="payments"
                  element={
                    <PermissionGuard perm="billing:manage">
                      <PaymentsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="inventory"
                  element={
                    <PermissionGuard perm="inventory:manage">
                      <InventoryPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="purchases"
                  element={
                    <PermissionGuard perm="inventory:manage">
                      <PurchasesPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="finance"
                  element={
                    <PermissionGuard perm="finance:manage">
                      <FinancePage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="reports"
                  element={
                    <PermissionGuard perm="reports:view">
                      <ReportsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="branches"
                  element={
                    <PermissionGuard perm="branches:manage">
                      <BranchesPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="staff"
                  element={
                    <PermissionGuard perm="staff:manage">
                      <StaffRolesPage />
                    </PermissionGuard>
                  }
                />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route
                  path="audit-logs"
                  element={
                    <PermissionGuard perm="audit:view">
                      <AuditLogsPage />
                    </PermissionGuard>
                  }
                />
                <Route
                  path="settings"
                  element={
                    <PermissionGuard perm="settings:manage">
                      <SettingsPage />
                    </PermissionGuard>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AppProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
