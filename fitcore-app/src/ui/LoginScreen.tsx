import { formatRut, normalizeRut } from '@fitcore/shared/rut';
import { useState, type FormEvent } from 'react';
import { AccountError, signInWithRut } from '../account/account';
import { Logo } from './Logo';

interface LoginScreenProps {
  initialError?: string;
  onSignedIn: () => void;
}

/** Ingreso con el RUT y la clave que entrega el gimnasio. */
export function LoginScreen({ initialError, onSignedIn }: LoginScreenProps) {
  const [rut, setRut] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError(undefined);
    try {
      await signInWithRut(rut, password);
      onSignedIn();
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'No se pudo entrar. Intenta de nuevo.');
      setSending(false);
    }
  };

  const formatOnBlur = () => {
    const normalized = normalizeRut(rut);
    if (normalized) setRut(formatRut(normalized));
  };

  return (
    <form className="screen account" onSubmit={(event) => void submit(event)}>
      <div className="account-brand">
        <Logo size={72} />
        <p className="brand">
          FIT<span className="accent">CORE</span>
        </p>
      </div>
      <label className="account-field">
        <span className="eyebrow">RUT</span>
        <input
          className="text-field"
          inputMode="text"
          autoComplete="username"
          placeholder="12.345.678-5"
          value={rut}
          onChange={(event) => setRut(event.target.value)}
          onBlur={formatOnBlur}
          required
        />
      </label>
      <label className="account-field">
        <span className="eyebrow">Clave</span>
        <input className="text-field" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </label>
      {error && <p className="account-error">{error}</p>}
      <button type="submit" className="button button-primary button-block" disabled={sending}>
        {sending ? 'Entrando…' : 'Entrar'}
      </button>
      <p className="muted small account-note">¿Olvidaste tu clave? Pídele una nueva a tu trainer en el gimnasio.</p>
    </form>
  );
}
