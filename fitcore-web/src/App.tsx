import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { useSession } from './lib/session';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { ClientPage } from './pages/ClientPage';
import { ClientsPage } from './pages/ClientsPage';
import { EvaluationPage } from './pages/EvaluationPage';
import { PlanEditorPage } from './pages/PlanEditorPage';
import { ProfilePage } from './pages/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { NewClientPage } from './pages/NewClientPage';
import { StaffPage } from './pages/StaffPage';

export function App() {
  const { loading, session, profile, accessError } = useSession();

  if (loading || (session && !profile && !accessError)) return <p className="center muted">Cargando…</p>;
  if (!profile) return <LoginPage />;
  if (profile.debe_cambiar_clave) return <ChangePasswordPage />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/clientes" replace />} />
        <Route path="clientes" element={<ClientsPage />} />
        <Route path="clientes/nuevo" element={<NewClientPage />} />
        <Route path="clientes/:id" element={<ClientPage />} />
        <Route path="clientes/:id/evaluacion" element={<EvaluationPage />} />
        <Route path="clientes/:id/plan/:lugar" element={<PlanEditorPage />} />
        <Route path="perfil" element={<ProfilePage />} />
        {profile.rol === 'admin' && <Route path="personal" element={<StaffPage />} />}
        <Route path="*" element={<Navigate to="/clientes" replace />} />
      </Route>
    </Routes>
  );
}
