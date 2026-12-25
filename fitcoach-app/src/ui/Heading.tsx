import type { ReactNode } from 'react';

/** Título de una pantalla de primer ingreso, con una línea de apoyo opcional. */
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="row-stack onboarding-heading">
      <h1 className="title">{title}</h1>
      {children && <p className="muted small">{children}</p>}
    </header>
  );
}
