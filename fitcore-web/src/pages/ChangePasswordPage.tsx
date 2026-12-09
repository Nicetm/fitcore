import { useState, type FormEvent } from 'react';
import { useSession } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';

const MIN_LENGTH = 8;

/** Primer ingreso: la clave temporal entregada por el gimnasio se reemplaza por una propia. */
export function ChangePasswordPage() {
  const { reloadProfile, signOut } = useSession();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_LENGTH || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setError(`La clave debe tener al menos ${MIN_LENGTH} caracteres, con letras y números.`);
      return;
    }
    if (password !== confirmation) {
      setError('Las claves no coinciden.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      const { error: flagError } = await supabase.rpc('marcar_clave_cambiada');
      if (flagError) throw flagError;
      await reloadProfile();
    } catch (caught) {
      setError(errorMessage(caught));
      setSending(false);
    }
  };

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={(event) => void submit(event)}>
        <h1>Crea tu clave</h1>
        <p className="muted small">Reemplaza la clave temporal por una que solo tú conozcas.</p>
        <label className="field">
          <span>Nueva clave</span>
          <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <label className="field">
          <span>Repite la clave</span>
          <input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="button" disabled={sending}>
          {sending ? 'Guardando…' : 'Guardar clave'}
        </button>
        <button type="button" className="link" onClick={() => void signOut()}>
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
