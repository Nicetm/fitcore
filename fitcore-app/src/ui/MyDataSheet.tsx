import { normalizeEmail } from '@fitcore/shared/email';
import { formatPhone, normalizePhone } from '@fitcore/shared/phone';
import { useState, type FormEvent } from 'react';
import { AccountError } from '../account/account';
import { saveMyContact, type MyData } from '../account/myData';
import { ActionButton } from './ActionButton';
import { Sheet } from './Sheet';

interface MyDataSheetProps {
  data: MyData;
  onSaved: (data: MyData) => void;
  onClose: () => void;
}

/** Edición del correo (por donde se recupera la clave) y del teléfono del cliente. */
export function MyDataSheet({ data, onSaved, onClose }: MyDataSheetProps) {
  const [email, setEmail] = useState(data.email ?? '');
  const [phone, setPhone] = useState(data.phone ? formatPhone(normalizePhone(data.phone) ?? data.phone) : '');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      setError('Correo inválido. Revisa que esté bien escrito.');
      return;
    }
    const normalizedPhone = phone.trim() === '' ? null : normalizePhone(phone);
    if (normalizedPhone === undefined) {
      setError('Teléfono inválido. Escríbelo como +56 9 1234 5678.');
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      await saveMyContact(normalizedEmail, normalizedPhone);
      onSaved({ ...data, email: normalizedEmail, phone: normalizedPhone });
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'No se pudieron guardar tus datos. Intenta de nuevo.');
      setSaving(false);
    }
  };

  return (
    <Sheet title="Editar mis datos" subtitle="A este correo te llega el código si olvidas tu clave." onClose={onClose}>
      <form className="sheet-form" onSubmit={(event) => void submit(event)}>
        <label className="account-field">
          <span className="eyebrow">Correo</span>
          <input className="text-field" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="account-field">
          <span className="eyebrow">Teléfono</span>
          <input className="text-field" type="tel" autoComplete="tel" placeholder="+56 9 1234 5678" value={phone} onChange={(event) => setPhone(event.target.value)} />
        </label>
        {error && <p className="account-error">{error}</p>}
        <div className="sheet-actions">
          <ActionButton type="submit" icon="check" label={saving ? 'Guardando…' : 'Guardar'} disabled={saving} />
        </div>
      </form>
    </Sheet>
  );
}
