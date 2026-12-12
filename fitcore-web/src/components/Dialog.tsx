import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

interface DialogProps {
  title: string;
  children: ReactNode;
  /** Botones al pie, la acción principal al final. */
  actions: ReactNode;
  onClose: () => void;
  /** Más ancha, para tablas (el detalle de un entrenamiento). */
  wide?: boolean;
}

/** Ventana modal: se cierra con Escape, con la × o tocando fuera. */
export function Dialog({ title, children, actions, onClose, wide = false }: DialogProps) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  // Se monta en <body> para no heredar estilos de donde se abre (p. ej. los enlaces de la barra lateral).
  return createPortal(
    <div className="dialog-backdrop" onClick={onClose}>
      <div className={wide ? 'dialog dialog-wide' : 'dialog'} role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <h2>{title}</h2>
          <button type="button" className="dialog-close" aria-label="Cerrar" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        <footer className="actions">{actions}</footer>
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmDialogProps {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  /** Acción que borra o invalida algo: el botón se marca en rojo. */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmación antes de una acción que no se puede deshacer fácilmente. */
export function ConfirmDialog({ title, message, confirmLabel, danger, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className={danger ? 'button danger' : 'button'} onClick={onConfirm} autoFocus>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="dialog-message">{message}</p>
    </Dialog>
  );
}
