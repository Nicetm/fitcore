import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ChangePasswordScreen } from '../ui/ChangePasswordScreen';
import { LoadingScreen } from '../ui/Logo';
import { LoginScreen } from '../ui/LoginScreen';
import { MembershipBlockedScreen, RenewalNoticeSheet } from '../ui/MembershipScreens';
import { AccountError, dismissRenewalNotice, loadAccount, shouldShowRenewalNotice, signOut, type Account } from './account';
import { disablePush } from './notifications';

type GateState =
  | { kind: 'loading' }
  | { kind: 'signed-out'; error?: string }
  | { kind: 'ready'; account: Account };

interface AccountContextValue {
  account: Account;
  signOut: () => void;
  /** Refleja en pantalla el nombre que el cliente acaba de guardar. */
  rename: (name: string) => void;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount fuera de AccountGate');
  return value;
}

/**
 * Antes de mostrar la app: sesión con RUT, clave propia y membresía vigente.
 * Con la membresía vencida la app se bloquea; los datos no se borran.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>({ kind: 'loading' });
  const [notice, setNotice] = useState(false);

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

  const leave = useCallback(() => {
    void disablePush()
      .then(signOut)
      .then(() => setState({ kind: 'signed-out' }));
  }, []);

  const rename = useCallback((name: string) => {
    setState((current) => (current.kind === 'ready' ? { kind: 'ready', account: { ...current.account, name } } : current));
  }, []);

  if (state.kind === 'loading') return <LoadingScreen />;
  if (state.kind === 'signed-out') return <LoginScreen initialError={state.error} onSignedIn={() => void refresh()} />;

  const { account } = state;
  if (account.mustChangePassword) return <ChangePasswordScreen onDone={() => void refresh()} onSignOut={leave} />;
  if (account.membership.kind === 'vencida' || account.membership.kind === 'sin-membresia') {
    return <MembershipBlockedScreen lastDay={account.lastDay} onRetry={() => void refresh()} onSignOut={leave} />;
  }

  return (
    <AccountContext.Provider value={{ account, signOut: leave, rename }}>
      {children}
      {notice && account.lastDay && (
        <RenewalNoticeSheet
          lastDay={account.lastDay}
          onClose={() => {
            dismissRenewalNotice();
            setNotice(false);
          }}
        />
      )}
    </AccountContext.Provider>
  );
}
