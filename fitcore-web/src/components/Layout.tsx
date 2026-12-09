import { NavLink, Outlet } from 'react-router';
import { useProfile, useSession } from '../lib/session';

const ROLE_LABELS = { admin: 'Administrador', trainer: 'Personal trainer', cliente: 'Cliente' } as const;

export function Layout() {
  const profile = useProfile();
  const { signOut } = useSession();

  return (
    <div className="layout">
      <aside className="sidebar">
        <p className="brand">
          FIT<span className="accent">CORE</span>
        </p>
        <nav className="nav">
          <NavLink to="/clientes">{profile.rol === 'trainer' ? 'Mis alumnos' : 'Clientes'}</NavLink>
          {profile.rol === 'admin' && <NavLink to="/personal">Personal</NavLink>}
        </nav>
        <div className="sidebar-user">
          <strong>{profile.nombre}</strong>
          <span className="muted small">{ROLE_LABELS[profile.rol]}</span>
          <button type="button" className="link" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
