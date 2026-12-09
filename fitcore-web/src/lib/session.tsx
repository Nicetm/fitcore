import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import type { Profile } from './types';

interface SessionState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  /** Error al entrar (por ejemplo, una cuenta de cliente en la web del personal). */
  accessError: string | null;
  reloadProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

const CLIENT_ACCOUNT_ERROR = 'Esta web es para el personal del gimnasio. Los clientes entran desde la app FitCore.';
const INACTIVE_ERROR = 'Tu cuenta está desactivada. Consulta con el administrador.';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);

  const loadProfile = useCallback(async (current: Session | null) => {
    if (!current) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase
      .from('perfiles')
      .select('id, rol, nombre, activo, debe_cambiar_clave')
      .eq('id', current.user.id)
      .maybeSingle<Profile>();
    const denied = error || !data ? 'No se encontró tu perfil en el gimnasio.' : data.rol === 'cliente' ? CLIENT_ACCOUNT_ERROR : !data.activo ? INACTIVE_ERROR : null;
    if (denied) {
      setAccessError(denied);
      setProfile(null);
      await supabase.auth.signOut();
      return;
    }
    setAccessError(null);
    setProfile(data);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      // Se difiere: no se debe llamar a Supabase dentro del callback de autenticación.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(() => void loadProfile(next), 0);
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile]);

  const value: SessionState = {
    loading,
    session,
    profile,
    accessError,
    reloadProfile: () => loadProfile(session),
    signOut: async () => {
      await supabase.auth.signOut();
    },
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession fuera de SessionProvider');
  return value;
}

/** Perfil del personal con sesión iniciada (las páginas internas solo se muestran con perfil). */
export function useProfile(): Profile {
  const { profile } = useSession();
  if (!profile) throw new Error('useProfile sin sesión');
  return profile;
}
