import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { ForceChangePasswordPage } from './pages/ForceChangePasswordPage';
import { HomePage } from './pages/HomePage';
import { ChecklistPage } from './pages/ChecklistPage';
import { TreatmentPage } from './pages/TreatmentPage';
import { WaterTruckPage } from './pages/WaterTruckPage';
import { ChlorinePage } from './pages/ChlorinePage';
import { HistoryReportsPage } from './pages/HistoryReportsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { UsersPage } from './pages/UsersPage';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Carregando sistema...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (user.mustChangePassword) {
    return <ForceChangePasswordPage />;
  }

  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        {user.permissions.operate && (
          <>
            <Route path="/checklist" element={<ChecklistPage />} />
            <Route path="/tratamento" element={<TreatmentPage />} />
            <Route path="/abastecimento" element={<WaterTruckPage />} />
            <Route path="/cloro" element={<ChlorinePage />} />
          </>
        )}
        {user.permissions.viewHistory && (
          <Route path="/historico" element={<HistoryReportsPage />} />
        )}
        {user.permissions.manageEmployees && (
          <Route path="/colaboradores" element={<EmployeesPage />} />
        )}
        {user.permissions.manageUsers && <Route path="/usuarios" element={<UsersPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
