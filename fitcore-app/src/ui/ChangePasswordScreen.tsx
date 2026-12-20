import { passwordProblem } from '@fitcore/shared/password';
import { useState, type FormEvent } from 'react';
import { AccountError, changePassword } from '../account/account';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Logo } from '@fitcore/brand/Logo';

interface ChangePasswordScreenProps {
  onDone: () => void;
  onSignOut: () => void;
}

/** Primer ingreso (o clave restablecida): se reemplaza la clave temporal del gimnasio. */
export function ChangePasswordScreen({ onDone, onSignOut }: ChangePasswordScreenProps) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirmation) {
      setError('Las claves no coinciden.');
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await changePassword(password);
      onDone();
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'No se pudo guardar la clave. Intenta de nuevo.');
      setSending(false);
    }
  };

  return (
    <form className="screen account" onSubmit={(event) => void submit(event)}>
      <div className="account-brand">
        <Logo size={180} name="FitCore" />
      </div>
      <div className="account-heading">
        <h1 className="title">Crea tu clave</h1>
        <p className="muted small">Reemplaza la clave que te entregó el gimnasio por una que solo tú conozcas.</p>
      </div>
      <label className="account-field">
        <span className="eyebrow">Nueva clave</span>
        <input className="text-field" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </label>
      <label className="account-field">
        <span className="eyebrow">Repite la clave</span>
        <input className="text-field" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
      </label>
      {error && <p className="account-error">{error}</p>}
      <ActionButton type="submit" icon="check" label={sending ? 'Guardando…' : 'Guardar clave'} disabled={sending} />
      <button type="button" className="link-button account-note" onClick={onSignOut}>
        Cerrar sesión
      </button>
    </form>
  );
}
