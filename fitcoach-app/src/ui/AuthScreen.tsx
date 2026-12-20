import { Logo } from '@fitcore/brand/Logo';
import { normalizeEmail } from '@fitcore/shared/email';
import { passwordProblem } from '@fitcore/shared/password';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useState, type FormEvent } from 'react';
import {
  cloudErrorMessage,
  createEmailAccount,
  isSignInCanceled,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  type CloudUser,
} from '../cloud';
import type { CloudAccount } from '../useCloudAccount';

type Mode = 'entrar' | 'crear';

/** Primera vez en el teléfono: entrar o crear la cuenta de FitCoach, con Google o con correo y clave. */
export function AuthScreen({ account }: { account: CloudAccount }) {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeated, setRepeated] = useState('');
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [working, setWorking] = useState(false);
  const creating = mode === 'crear';

  const run = async (signIn: () => Promise<CloudUser>) => {
    setWorking(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await account.enter(signIn);
    } catch (caught) {
      if (!isSignInCanceled(caught)) setError(cloudErrorMessage(caught));
      setWorking(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeEmail(email);
    if (!normalized) {
      setError('Escribe un correo válido.');
      return;
    }
    if (creating) {
      const problem = passwordProblem(password) ?? (password === repeated ? null : 'Las claves no coinciden.');
      if (problem) {
        setError(problem);
        return;
      }
      void run(() => createEmailAccount(normalized, password));
    } else {
      void run(() => signInWithEmail(normalized, password));
    }
  };

  const resetPassword = async () => {
    const normalized = normalizeEmail(email);
    if (!normalized) {
      setError('Escribe tu correo arriba y vuelve a tocar «¿Olvidaste tu clave?».');
      return;
    }
    setError(undefined);
    try {
      await sendPasswordReset(normalized);
      setNotice(`Te enviamos un correo a ${normalized} para elegir una clave nueva.`);
    } catch (caught) {
      setError(cloudErrorMessage(caught));
    }
  };

  return (
    <form className="screen auth" onSubmit={submit}>
      <div className="cover">
        <Logo size={180} name="FitCoach" />
        <p className="brand">
          FIT<span className="accent">COACH</span>
        </p>
      </div>
      <p className="muted small auth-intro">Entra para guardar tu plan y tus entrenamientos en tu cuenta. Si cambias de teléfono, no pierdes nada.</p>

      <ActionButton icon="user" label="Continuar con Google" disabled={working} onClick={() => void run(signInWithGoogle)} />

      <p className="muted small auth-divider">o con tu correo</p>

      <label className="field">
        <span className="eyebrow">Correo</span>
        <input className="text-field" type="email" inputMode="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label className="field">
        <span className="eyebrow">Clave</span>
        <input
          className="text-field"
          type="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {creating && (
        <label className="field">
          <span className="eyebrow">Repite la clave</span>
          <input className="text-field" type="password" autoComplete="new-password" value={repeated} onChange={(event) => setRepeated(event.target.value)} />
        </label>
      )}

      {error && <p className="banner">{error}</p>}
      {notice && <p className="banner">{notice}</p>}

      <ActionButton
        type="submit"
        variant="ghost"
        icon={creating ? 'check' : 'arrow-right'}
        label={working ? 'Entrando…' : creating ? 'Crear cuenta' : 'Entrar con correo'}
        disabled={working || email === '' || password === ''}
      />
      <div className="auth-links">
        <button type="button" className="link-button" onClick={() => setMode(creating ? 'entrar' : 'crear')}>
          {creating ? 'Ya tengo cuenta' : 'Crear una cuenta'}
        </button>
        {!creating && (
          <button type="button" className="link-button" onClick={() => void resetPassword()}>
            ¿Olvidaste tu clave?
          </button>
        )}
      </div>
    </form>
  );
}
