import { passwordProblem } from '@fitcore/shared/password';
import { formatRutInput } from '@fitcore/shared/rut';
import { useState, type FormEvent } from 'react';
import { AccountError, requestRecoveryCode, resetPasswordWithCode } from '../account/account';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Icon } from '@fitcore/brand/Icons';
import { Logo } from '@fitcore/brand/Logo';
import { useBack } from '@fitcore/training/ui/useBack';

const CODE_LENGTH = 6;

interface ForgotPasswordScreenProps {
  initialRut: string;
  onBack: () => void;
  /** La clave se cambió y la sesión quedó iniciada. */
  onDone: () => void;
}

/** Recuperar la clave: se pide un código al correo registrado y con él se crea una clave nueva. */
export function ForgotPasswordScreen({ initialRut, onBack, onDone }: ForgotPasswordScreenProps) {
  const [rut, setRut] = useState(initialRut);
  const [destination, setDestination] = useState<string>();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  useBack(onBack);

  const run = async (action: () => Promise<void>) => {
    setSending(true);
    setError(undefined);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'No se pudo completar. Intenta de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const sendCode = (event?: FormEvent) => {
    event?.preventDefault();
    void run(async () => setDestination(await requestRecoveryCode(rut)));
  };

  const savePassword = (event: FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirmation) return setError('Las claves no coinciden.');
    void run(async () => {
      await resetPasswordWithCode(rut, code, password);
      onDone();
    });
  };

  return (
    <form className="screen account" onSubmit={destination ? savePassword : sendCode}>
      <button type="button" className="icon-button account-back" aria-label="Volver al ingreso" onClick={onBack}>
        <Icon name="back" size="md" />
      </button>
      <div className="account-brand">
        <Logo size={180} name="FitCore" />
      </div>
      <div className="account-heading">
        <h1 className="title">Recuperar clave</h1>
        <p className="muted small">
          {destination
            ? `Te enviamos un código de ${CODE_LENGTH} dígitos a ${destination}. Escríbelo y crea tu clave nueva.`
            : 'Te enviaremos un código al correo que registraste en el gimnasio.'}
        </p>
      </div>

      {destination ? (
        <>
          <label className="account-field">
            <span className="eyebrow">Código</span>
            <input
              className="text-field"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              required
            />
          </label>
          <label className="account-field">
            <span className="eyebrow">Clave nueva</span>
            <input className="text-field" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <label className="account-field">
            <span className="eyebrow">Repite la clave</span>
            <input className="text-field" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
          </label>
        </>
      ) : (
        <label className="account-field">
          <span className="eyebrow">RUT</span>
          <input
            className="text-field"
            autoComplete="username"
            placeholder="12.345.678-5"
            maxLength={12}
            value={rut}
            onChange={(event) => setRut(formatRutInput(event.target.value))}
            required
          />
        </label>
      )}

      {error && <p className="account-error">{error}</p>}
      <ActionButton
        type="submit"
        icon={destination ? 'check' : 'mail'}
        label={sending ? 'Enviando…' : destination ? 'Guardar clave nueva' : 'Enviar código'}
        disabled={sending || (destination !== undefined && code.length !== CODE_LENGTH)}
      />
      {destination && (
        <button type="button" className="link-button account-note" disabled={sending} onClick={() => sendCode()}>
          Enviar otro código
        </button>
      )}
    </form>
  );
}
