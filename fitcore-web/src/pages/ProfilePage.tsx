import { passwordProblem } from '@fitcore/shared/password';
import { formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AvailabilityCard } from '../components/AvailabilityCard';
import { PageHeader } from '../components/PageHeader';
import { useProfile, useSession } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import { ROLE_LABELS } from '../lib/types';

/** Datos propios de la persona del personal: nombre, WhatsApp, clave y, el trainer, su disponibilidad. */
export function ProfilePage() {
  const profile = useProfile();
  const { session, reloadProfile, signOut } = useSession();
  const toast = useToast();
  const [nombre, setNombre] = useState(profile.nombre);
  const [telefono, setTelefono] = useState('');
  const [savingData, setSavingData] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const isTrainer = profile.rol === 'trainer';

  useEffect(() => {
    supabase
      .from('perfiles')
      .select('telefono')
      .eq('id', profile.id)
      .single<{ telefono: string | null }>()
      .then(({ data, error }) => {
        if (error) toast.error(errorMessage(error));
        else setTelefono(formatPhoneInput(data.telefono ?? ''));
      });
  }, [profile.id, toast]);

  const saveData = async (event: FormEvent) => {
    event.preventDefault();
    const phone = telefono.trim() === '' ? null : normalizePhone(telefono);
    if (phone === undefined) {
      toast.error(INVALID_PHONE_MESSAGE);
      return;
    }
    setSavingData(true);
    const { error } = await supabase.rpc('actualizar_mi_perfil', { p_nombre: nombre, p_telefono: phone });
    setSavingData(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    await reloadProfile();
    toast.success('Tus datos quedaron guardados.');
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password) ?? (password !== confirmation ? 'Las claves no coinciden.' : null);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPassword(false);
    if (error) {
      toast.error(error.code === 'same_password' ? 'La clave nueva debe ser distinta de la actual.' : errorMessage(error));
      return;
    }
    setPassword('');
    setConfirmation('');
    toast.success('Clave cambiada. Úsala la próxima vez que entres.');
  };

  return (
    <section>
      <PageHeader
        title="Mi perfil"
        subtitle={`${ROLE_LABELS[profile.rol]} · ${session?.user.email ?? ''}`}
        actions={
          <button type="button" className="button secondary" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        }
      />

      <div className={isTrainer ? 'profile-grid with-availability' : 'profile-grid'}>
        <ProfileColumn stacked={isTrainer}>
          <form className="card form-card" onSubmit={(event) => void saveData(event)}>
            <h2>Mis datos</h2>
            <label className="field">
              <span>Nombre completo</span>
              <input value={nombre} onChange={(event) => setNombre(event.target.value)} required />
            </label>
            <label className="field">
              <span>WhatsApp</span>
              <input
                type="tel"
                value={telefono}
                maxLength={PHONE_INPUT_MAX_LENGTH}
                onChange={(event) => setTelefono(formatPhoneInput(event.target.value))}
                placeholder="+56 9 1234 5678"
              />
              {isTrainer && <small className="muted">Tus alumnos te escriben a este número desde la app.</small>}
            </label>
            <label className="field">
              <span>Correo de ingreso</span>
              <input value={session?.user.email ?? ''} disabled />
              <small className="muted">
                {profile.rol === 'admin' ? 'Se cambia en Personal, con el lápiz de tu fila.' : 'Para cambiarlo, pídeselo al administrador.'}
              </small>
            </label>
            <div className="actions">
              <button type="submit" className="button" disabled={savingData}>
                {savingData ? 'Guardando…' : 'Guardar datos'}
              </button>
            </div>
          </form>

          <form className="card form-card" onSubmit={(event) => void savePassword(event)}>
            <h2>Cambiar clave</h2>
            <label className="field">
              <span>Clave nueva</span>
              <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <small className="muted">Al menos 8 caracteres, con letras y números.</small>
            </label>
            <label className="field">
              <span>Repite la clave</span>
              <input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
            </label>
            <div className="actions">
              <button type="submit" className="button" disabled={savingPassword}>
                {savingPassword ? 'Guardando…' : 'Cambiar clave'}
              </button>
            </div>
          </form>
        </ProfileColumn>

        {isTrainer && <AvailabilityCard trainerId={profile.id} />}
      </div>
    </section>
  );
}

/** El trainer tiene sus datos y su clave uno sobre otro, junto a la disponibilidad; el resto, lado a lado. */
function ProfileColumn({ stacked, children }: { stacked: boolean; children: ReactNode }) {
  return stacked ? <div className="profile-column">{children}</div> : <>{children}</>;
}
