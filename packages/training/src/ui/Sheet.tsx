import { Icon } from '@fitcore/brand/Icons';
import type { ReactNode } from 'react';
import { ActionButton } from './ActionButton';
import { useBack } from './useBack';

interface SheetProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  onClose: () => void;
  /** Acción principal de la hoja (`width="grow"`), a la izquierda del botón que la cierra. */
  action?: ReactNode;
  /** Texto del botón que cierra la hoja cuando «Cerrar» no dice lo que pasa (p. ej. «Cancelar», «Todavía no»). */
  closeLabel?: string;
  children?: ReactNode;
}

/** Hoja inferior modal; la cierran la X de arriba, el botón de abajo, tocar fuera o el gesto de volver. */
export function Sheet({ title, eyebrow, subtitle, onClose, action, closeLabel = 'Cerrar', children }: SheetProps) {
  useBack(onClose);

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-top">
          <div className="grabber" />
          <button type="button" className="icon-button sheet-close" aria-label={closeLabel} onClick={onClose}>
            <Icon name="close" size="md" />
          </button>
        </div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="sheet-title">{title}</h2>
        {subtitle && <p className="muted small sheet-subtitle">{subtitle}</p>}
        {children}
        <div className="sheet-actions">
          {action}
          <ActionButton variant="ghost" icon="close" label={closeLabel} width={action ? 'auto' : 'block'} onClick={onClose} />
        </div>
      </section>
    </>
  );
}
