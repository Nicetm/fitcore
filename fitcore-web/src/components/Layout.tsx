import { NavLink, Outlet } from 'react-router';
import { NoticesProvider } from '../lib/notices';
import { useProfile, useSession } from '../lib/session';
import { Brand } from './Brand';
import { Icon, type IconName } from './Icon';
import { NoticesButton } from './NoticesButton';

const ROLE_LABELS = { admin: 'Administrador', trainer: 'Personal trainer', cliente: 'Cliente' } as const;

export function Layout() {
  const profile = useProfile();
  const { signOut } = useSession();
  const links: { to: string; icon: IconName; label: string }[] = [
    { to: '/inicio', icon: 'home', label: 'Inicio' },
    { to: '/clientes', icon: 'users', label: profile.rol === 'trainer' ? 'Mis alumnos' : 'Clientes' },
    ...(profile.rol === 'admin'
      ? [
          { to: '/personal', icon: 'badge' as const, label: 'Personal' },
          { to: '/ingresos', icon: 'chart' as const, label: 'Ingresos' },
        ]
      : []),
  ];

  return (
    <NoticesProvider>
      <div className="layout">
        <aside className="sidebar">
          <Brand compact />
          <nav className="nav">
            {links.map(({ to, icon, label }) => (
              <NavLink key={to} to={to} title={label} aria-label={label}>
                <Icon name={icon} />
                <span>{label}</span>
              </NavLink>
            ))}
            <NoticesButton />
          </nav>
          <div className="sidebar-user">
            <NavLink to="/perfil" className="sidebar-profile" title="Mi perfil: editar mis datos y mi clave">
              <span className="avatar" aria-hidden="true">
                <Icon name="user" />
              </span>
              <span>
                <strong className="block">{profile.nombre}</strong>
                <span className="muted small">{ROLE_LABELS[profile.rol]}</span>
              </span>
            </NavLink>
            <button type="button" className="link" onClick={() => void signOut()}>
              Cerrar sesión
            </button>
          </div>
        </aside>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </NoticesProvider>
  );
}
