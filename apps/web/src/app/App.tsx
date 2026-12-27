import { InventoryPage } from "../features/Inventory";
import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, homeForRole, useAuth } from "./auth";
import { AppShell } from "../components/AppShell";
import {
  AdminAnalyticsPage,
  AdminAuditPage,
  AdminDashboardPage,
  AdminIntegrationsPage,
  AdminOperationsPage,
  AdminRequestsPage,
  AdminWorkOrderDetailPage,
  AdminWorkOrdersPage,
  HelpPage,
  LoginPage,
  NotificationsPage,
  StudentDashboardPage,
  StudentNewRequestPage,
  StudentRequestDetailPage,
  StudentRequestsPage,
  SystemAdminDashboardPage,
  WorkerDashboardPage,
  WorkerTaskDetailPage,
  WorkerTasksPage,
} from "../pages/pages";
import type { UserRole } from "./types";

function Protected({ roles, children }: { roles?: UserRole[]; children: ReactNode }) {
  const { loading, user } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <div className="auth-loading">
        <div className="loader" />
        <span>正在恢复 DormFix 会话…</span>
      </div>
    );
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeForRole(user.role)} replace />;
  return <AppShell>{children}</AppShell>;
}

function RootRedirect() {
  const { loading, user } = useAuth();
  if (loading)
    return (
      <div className="auth-loading">
        <div className="loader" />
        <span>正在加载…</span>
      </div>
    );
  return <Navigate to={user ? homeForRole(user.role) : "/login"} replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/student/dashboard"
        element={
          <Protected roles={["STUDENT"]}>
            <StudentDashboardPage />
          </Protected>
        }
      />
      <Route
        path="/student/requests"
        element={
          <Protected roles={["STUDENT"]}>
            <StudentRequestsPage />
          </Protected>
        }
      />
      <Route
        path="/student/requests/new"
        element={
          <Protected roles={["STUDENT"]}>
            <StudentNewRequestPage />
          </Protected>
        }
      />
      <Route
        path="/student/requests/:id"
        element={
          <Protected roles={["STUDENT"]}>
            <StudentRequestDetailPage />
          </Protected>
        }
      />
      <Route
        path="/student/notifications"
        element={
          <Protected roles={["STUDENT"]}>
            <NotificationsPage />
          </Protected>
        }
      />

      <Route
        path="/admin/dashboard"
        element={
          <Protected roles={["HOUSING_ADMIN"]}>
            <AdminDashboardPage />
          </Protected>
        }
      />
      <Route
        path="/admin/requests"
        element={
          <Protected roles={["HOUSING_ADMIN"]}>
            <AdminRequestsPage />
          </Protected>
        }
      />
      <Route
        path="/admin/work-orders"
        element={
          <Protected roles={["HOUSING_ADMIN"]}>
            <AdminWorkOrdersPage />
          </Protected>
        }
      />
      <Route
        path="/admin/work-orders/:id"
        element={
          <Protected roles={["HOUSING_ADMIN"]}>
            <AdminWorkOrderDetailPage />
          </Protected>
        }
      />
      <Route
        path="/admin/verification"
        element={
          <Protected roles={["HOUSING_ADMIN"]}>
            <AdminWorkOrdersPage verificationOnly />
          </Protected>
        }
      />
      <Route
        path="/admin/operations"
        element={
          <Protected roles={["HOUSING_ADMIN", "SYSTEM_ADMIN"]}>
            <AdminOperationsPage />
          </Protected>
        }
      />
      <Route
        path="/admin/integrations"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <AdminIntegrationsPage />
          </Protected>
        }
      />
      <Route
        path="/admin/inventory"
        element={
          <Protected roles={["HOUSING_ADMIN"]}>
            <InventoryPage />
          </Protected>
        }
      />
      <Route
        path="/system/inventory"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <InventoryPage />
          </Protected>
        }
      />
      <Route
        path="/admin/analytics"
        element={
          <Protected roles={["HOUSING_ADMIN", "SYSTEM_ADMIN"]}>
            <AdminAnalyticsPage />
          </Protected>
        }
      />
      <Route
        path="/admin/audit"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <AdminAuditPage />
          </Protected>
        }
      />
      <Route
        path="/admin/notifications"
        element={
          <Protected roles={["HOUSING_ADMIN", "SYSTEM_ADMIN"]}>
            <NotificationsPage />
          </Protected>
        }
      />

      <Route
        path="/system/dashboard"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <SystemAdminDashboardPage />
          </Protected>
        }
      />
      <Route
        path="/system/operations"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <AdminOperationsPage />
          </Protected>
        }
      />
      <Route
        path="/system/integrations"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <AdminIntegrationsPage />
          </Protected>
        }
      />
      <Route
        path="/system/analytics"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <AdminAnalyticsPage />
          </Protected>
        }
      />
      <Route
        path="/system/audit"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <AdminAuditPage />
          </Protected>
        }
      />
      <Route
        path="/system/notifications"
        element={
          <Protected roles={["SYSTEM_ADMIN"]}>
            <NotificationsPage />
          </Protected>
        }
      />

      <Route
        path="/worker/dashboard"
        element={
          <Protected roles={["MAINTENANCE_WORKER"]}>
            <WorkerDashboardPage />
          </Protected>
        }
      />
      <Route
        path="/worker/tasks"
        element={
          <Protected roles={["MAINTENANCE_WORKER"]}>
            <WorkerTasksPage />
          </Protected>
        }
      />
      <Route
        path="/worker/tasks/:id"
        element={
          <Protected roles={["MAINTENANCE_WORKER"]}>
            <WorkerTaskDetailPage />
          </Protected>
        }
      />
      <Route
        path="/worker/schedule"
        element={
          <Protected roles={["MAINTENANCE_WORKER"]}>
            <WorkerTasksPage mode="schedule" />
          </Protected>
        }
      />
      <Route
        path="/worker/history"
        element={
          <Protected roles={["MAINTENANCE_WORKER"]}>
            <WorkerTasksPage mode="history" />
          </Protected>
        }
      />
      <Route
        path="/worker/notifications"
        element={
          <Protected roles={["MAINTENANCE_WORKER"]}>
            <NotificationsPage />
          </Protected>
        }
      />

      <Route
        path="/help"
        element={
          <Protected>
            <HelpPage />
          </Protected>
        }
      />
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
