import { NavLink, Outlet } from 'react-router';
import { NoticesProvider } from '../lib/notices';
import { useProfile, useSession } from '../lib/session';
import { ROLE_LABELS, type Role } from '../lib/types';
import { Brand } from './Brand';
import { Icon, type IconName } from './Icon';
import { NoticesButton } from './NoticesButton';

type NavItem = { to: string; icon: IconName; label: string };

/** Navegación por perfil: recepción trabaja en la caja; el admin, en lo comercial; el trainer, con sus alumnos. */
function navigation(rol: Role): NavItem[] {
  const home: NavItem = { to: '/inicio', icon: 'home', label: 'Inicio' };
  const cashier: NavItem = { to: '/caja', icon: 'cash', label: 'Caja' };
  const clients: NavItem = { to: '/clientes', icon: 'users', label: 'Clientes' };
  switch (rol) {
    case 'admin':
      return [
        home,
        cashier,
        { to: '/ventas', icon: 'receipt', label: 'Ventas' },
        { to: '/productos', icon: 'box', label: 'Productos' },
        clients,
        { to: '/personal', icon: 'badge', label: 'Personal' },
        { to: '/ingresos', icon: 'chart', label: 'Ingresos' },
        { to: '/configuracion', icon: 'settings', label: 'Configuración' },
      ];
    case 'recepcion':
      return [cashier, clients];
    default:
      return [home, { ...clients, label: 'Mis alumnos' }];
  }
}

export function Layout() {
  const profile = useProfile();
  const { signOut } = useSession();
  const links = navigation(profile.rol);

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
