import { useEffect, useState, type FormEvent } from 'react';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';

export function LoginPage() {
  const { accessError } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (accessError) toast.error(accessError);
  }, [accessError, toast]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (signInError) toast.error(signInError.code === 'invalid_credentials' ? 'Correo o clave incorrectos.' : 'No se pudo entrar. Intenta de nuevo.');
    setSending(false);
  };

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={(event) => void submit(event)}>
        <p className="brand">
          FIT<span className="accent">CORE</span>
        </p>
        <h1>Personal del gimnasio</h1>
        <label className="field">
          <span>Correo</span>
          <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="field">
          <span>Clave</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <button type="submit" className="button" disabled={sending}>
          {sending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
