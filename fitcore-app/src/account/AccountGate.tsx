import { App } from '@capacitor/app';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ChangePasswordScreen } from '../ui/ChangePasswordScreen';
import { LoadingScreen } from '@fitcore/brand/LoadingScreen';
import { LoginScreen } from '../ui/LoginScreen';
import { MembershipBlockedScreen, RenewalNoticeSheet } from '../ui/MembershipScreens';
import { RenewSheet } from '../ui/RenewSheet';
import { AccountError, dismissRenewalNotice, loadAccount, shouldShowRenewalNotice, signOut, type Account } from './account';
import { disablePush } from './notifications';

/** Enlace con que la página de resultado del pago devuelve al cliente a la app. */
const PAYMENT_RETURN_URL = 'fitcore://pago';

type GateState =
  | { kind: 'loading' }
  | { kind: 'signed-out'; error?: string }
  | { kind: 'ready'; account: Account };

interface AccountContextValue {
  account: Account;
  signOut: () => void;
  /** Refleja en pantalla el nombre que el cliente acaba de guardar. */
  rename: (name: string) => void;
  /** Abre la renovación del plan (precios y formas de pago). */
  openRenewal: () => void;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount fuera de AccountGate');
  return value;
}

/**
 * Antes de mostrar la app: sesión con RUT, clave propia y membresía vigente.
 * Con la membresía vencida la app se bloquea hasta renovar; los datos no se borran.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>({ kind: 'loading' });
  const [notice, setNotice] = useState(false);
  const [renewing, setRenewing] = useState(false);

  const refresh = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const account = await loadAccount();
      setState(account ? { kind: 'ready', account } : { kind: 'signed-out' });
      setNotice(account !== null && shouldShowRenewalNotice(account));
    } catch (error) {
      setState({ kind: 'signed-out', error: error instanceof AccountError ? error.message : 'No se pudo entrar. Intenta de nuevo.' });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Al volver desde la página de resultado del pago en línea, la membresía ya puede estar renovada.
  useEffect(() => {
    const listener = App.addListener('appUrlOpen', ({ url }) => {
      if (!url.startsWith(PAYMENT_RETURN_URL)) return;
      setRenewing(false);
      void refresh();
    });
    return () => void listener.then((handle) => handle.remove());
  }, [refresh]);

  const leave = useCallback(() => {
    void disablePush()
      .then(signOut)
      .then(() => setState({ kind: 'signed-out' }));
  }, []);

  const rename = useCallback((name: string) => {
    setState((current) => (current.kind === 'ready' ? { kind: 'ready', account: { ...current.account, name } } : current));
  }, []);

  const openRenewal = useCallback(() => setRenewing(true), []);

  if (state.kind === 'loading') return <LoadingScreen name="FitCore" />;
  if (state.kind === 'signed-out') return <LoginScreen initialError={state.error} onSignedIn={() => void refresh()} />;

  const { account } = state;
  if (account.mustChangePassword) return <ChangePasswordScreen onDone={() => void refresh()} onSignOut={leave} />;

  const renewSheet = renewing && (
    <RenewSheet
      clientId={account.id}
      lastDay={account.lastDay}
      onPaid={() => {
        setRenewing(false);
        void refresh();
      }}
      onClose={() => setRenewing(false)}
    />
  );

  if (account.membership.kind === 'vencida' || account.membership.kind === 'sin-membresia') {
    return (
      <>
        <MembershipBlockedScreen lastDay={account.lastDay} onRenew={openRenewal} onRetry={() => void refresh()} onSignOut={leave} />
        {renewSheet}
      </>
    );
  }

  return (
    <AccountContext.Provider value={{ account, signOut: leave, rename, openRenewal }}>
      {children}
      {notice && account.lastDay && (
        <RenewalNoticeSheet
          lastDay={account.lastDay}
          onRenew={() => {
            dismissRenewalNotice();
            setNotice(false);
            setRenewing(true);
          }}
          onClose={() => {
            dismissRenewalNotice();
            setNotice(false);
          }}
        />
      )}
      {renewSheet}
    </AccountContext.Provider>
  );
}
