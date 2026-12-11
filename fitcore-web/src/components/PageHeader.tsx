import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';

interface PageHeaderProps {
  title: string;
  /** Página de la que se viene: aparece arriba del título para volver. */
  back?: { to: string; label: string };
  subtitle?: ReactNode;
  actions?: ReactNode;
}

/** Encabezado de página: volver, título, bajada y acciones, separado del contenido por una línea. */
export function PageHeader({ title, back, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-heading">
        {back && (
          <Link to={back.to} className="back-link">
            <Icon name="back" size={16} />
            {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}
