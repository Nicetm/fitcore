import type { ReactNode } from 'react';
import { useBack } from './useBack';

interface SheetProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

/** Hoja inferior modal; tocar fuera la cierra. */
export function Sheet({ title, eyebrow, subtitle, onClose, children }: SheetProps) {
  useBack(onClose);

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grabber" />
        {eyebrow && <p className="eyebrow accent">{eyebrow}</p>}
        <h2 className="sheet-title">{title}</h2>
        {subtitle && <p className="muted small sheet-subtitle">{subtitle}</p>}
        {children}
      </section>
    </>
  );
}
