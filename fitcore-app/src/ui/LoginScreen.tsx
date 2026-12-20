import { formatRutInput } from '@fitcore/shared/rut';
import { useState, type FormEvent } from 'react';
import { AccountError, signInWithRut } from '../account/account';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { ForgotPasswordScreen } from './ForgotPasswordScreen';
import { Logo } from '@fitcore/brand/Logo';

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
  const [recovering, setRecovering] = useState(false);

  if (recovering) return <ForgotPasswordScreen initialRut={rut} onBack={() => setRecovering(false)} onDone={onSignedIn} />;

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

  return (
    <form className="screen account" onSubmit={(event) => void submit(event)}>
      <div className="account-brand">
        <Logo size={220} name="FitCore" />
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
          maxLength={12}
          onChange={(event) => setRut(formatRutInput(event.target.value))}
          required
        />
      </label>
      <label className="account-field">
        <span className="eyebrow">Clave</span>
        <input className="text-field" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </label>
      {error && <p className="account-error">{error}</p>}
      <ActionButton type="submit" icon="arrow-right" label={sending ? 'Entrando…' : 'Entrar'} disabled={sending} />
      <button type="button" className="link-button account-note" onClick={() => setRecovering(true)}>
        ¿Olvidaste tu clave?
      </button>
    </form>
  );
}
