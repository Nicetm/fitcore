import { passwordProblem } from '@fitcore/shared/password';
import { useId, useState, type FormEvent } from 'react';
import { AccountError, changePassword } from '../account/account';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';

/** Cambio de clave con la sesión iniciada. */
export function ChangePasswordSheet({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const formId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== confirmation) {
      setError('Las claves no coinciden.');
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      await changePassword(password);
      onDone();
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'No se pudo guardar la clave. Intenta de nuevo.');
      setSaving(false);
    }
  };

  return (
    <Sheet
      title="Cambiar clave"
      onClose={onClose}
      action={<ActionButton type="submit" form={formId} icon="check" label={saving ? 'Guardando…' : 'Guardar clave'} width="grow" disabled={saving} />}
    >
      <form id={formId} className="sheet-form" onSubmit={(event) => void submit(event)}>
        <label className="account-field">
          <span className="eyebrow">Nueva clave</span>
          <input className="text-field" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        <label className="account-field">
          <span className="eyebrow">Repite la clave</span>
          <input className="text-field" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
        </label>
        {error && <p className="account-error">{error}</p>}
      </form>
    </Sheet>
  );
}
