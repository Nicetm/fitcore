import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { useSession } from './lib/session';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { ClientPage } from './pages/ClientPage';
import { ClientsPage } from './pages/ClientsPage';
import { DashboardPage } from './pages/DashboardPage';
import { EvaluationPage } from './pages/EvaluationPage';
import { FinancePage } from './pages/FinancePage';
import { LoginPage } from './pages/LoginPage';
import { NewClientPage } from './pages/NewClientPage';
import { PlanEditorPage } from './pages/PlanEditorPage';
import { PosPage } from './pages/PosPage';
import { ProductsPage } from './pages/ProductsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SalesPage } from './pages/SalesPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';

export function App() {
  const { loading, session, profile, accessError } = useSession();

  if (loading || (session && !profile && !accessError)) return <p className="center muted">Cargando…</p>;
  if (!profile) return <LoginPage />;
  if (profile.debe_cambiar_clave) return <ChangePasswordPage />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/inicio" replace />} />
        <Route path="inicio" element={profile.rol === 'recepcion' ? <Navigate to="/caja" replace /> : <DashboardPage />} />
        {/* Vender es de recepción: el admin controla la caja desde Ventas, sin atender. */}
        {profile.rol === 'recepcion' && <Route path="caja" element={<PosPage />} />}
        {profile.rol === 'admin' && <Route path="ventas" element={<SalesPage />} />}
        {profile.rol === 'admin' && <Route path="productos" element={<ProductsPage />} />}
        {profile.rol === 'admin' && <Route path="configuracion" element={<SettingsPage />} />}
        <Route path="clientes" element={<ClientsPage />} />
        {profile.rol === 'recepcion' && <Route path="clientes/nuevo" element={<NewClientPage />} />}
        <Route path="clientes/:id" element={<ClientPage />} />
        {/* Salud y entrenamiento: solo el trainer; el admin lleva la parte comercial. */}
        {profile.rol === 'trainer' && <Route path="clientes/:id/evaluacion" element={<EvaluationPage />} />}
        {profile.rol === 'trainer' && <Route path="clientes/:id/plan/:lugar" element={<PlanEditorPage />} />}
        <Route path="perfil" element={<ProfilePage />} />
        {profile.rol === 'admin' && <Route path="personal" element={<StaffPage />} />}
        {profile.rol === 'admin' && <Route path="ingresos" element={<FinancePage />} />}
        <Route path="*" element={<Navigate to="/inicio" replace />} />
      </Route>
    </Routes>
  );
}
