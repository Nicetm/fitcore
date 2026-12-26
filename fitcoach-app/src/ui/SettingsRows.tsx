import { Icon, type IconName } from '@fitcore/brand/Icons';
import type { ReactNode } from 'react';

/** Piezas comunes de Perfil y Ajustes: secciones con título y filas con ícono. */
export function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="field">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

interface ToggleRowProps {
  icon: IconName;
  title: string;
  detail?: string;
  on: boolean;
  onToggle: () => void;
}

export function ToggleRow({ icon, title, detail, on, onToggle }: ToggleRowProps) {
  return (
    <button type="button" className={on ? 'row-card toggle-row is-on' : 'row-card toggle-row'} aria-pressed={on} onClick={onToggle}>
      <span className="thumb" aria-hidden="true">
        <Icon name={icon} size="md" />
      </span>
      <span className="row-main row-stack">
        <span className="item-text">{title}</span>
        {detail && <span className="muted small">{detail}</span>}
      </span>
      <span className="switch" aria-hidden="true" />
    </button>
  );
}

/** Fila con un control propio a la derecha (p. ej. kg / lb). */
export function ControlRow({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="row-card">
      <span className="thumb" aria-hidden="true">
        <Icon name={icon} size="md" />
      </span>
      <span className="row-main item-text">{title}</span>
      {children}
    </div>
  );
}

export function InfoRow({ icon, action, children }: { icon: IconName; action?: { label: string; onClick: () => void }; children: ReactNode }) {
  return (
    <div className="row-card">
      <span className="thumb" aria-hidden="true">
        <Icon name={icon} size="md" />
      </span>
      <span className="row-main row-stack">{children}</span>
      {action && (
        <button type="button" className="text-button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
