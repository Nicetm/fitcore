import { useState } from 'react';

interface TemporaryPasswordProps {
  title: string;
  /** Con qué entra la persona: RUT (clientes) o correo (personal). */
  login: string;
  password: string;
  note: string;
  onClose: () => void;
}

/** Clave temporal recién generada: se muestra una sola vez para entregarla a la persona. */
export function TemporaryPassword({ title, login, password, note, onClose }: TemporaryPasswordProps) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(password);
    setCopied(true);
  };

  return (
    <div className="dialog-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="dialog">
        <h2>{title}</h2>
        <dl className="details">
          <div>
            <dt>Usuario</dt>
            <dd>{login}</dd>
          </div>
          <div>
            <dt>Clave temporal</dt>
            <dd className="password">{password}</dd>
          </div>
        </dl>
        <p className="muted small">{note}</p>
        <p className="muted small">Esta clave no se vuelve a mostrar. Entrégala ahora.</p>
        <div className="actions">
          <button type="button" className="button secondary" onClick={() => void copy()}>
            {copied ? 'Copiada' : 'Copiar clave'}
          </button>
          <button type="button" className="button" onClick={onClose}>
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
