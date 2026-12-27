import { normalizeEmail } from '@fitcore/shared/email';
import { todayInChile } from '@fitcore/shared/membership';
import { formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { formatRut, formatRutInput, normalizeRut } from '@fitcore/shared/rut';
import { useId, useState, type FormEvent } from 'react';
import { AccountError } from '../account/account';
import { saveMyData, type MyData } from '../account/myData';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';

interface MyDataSheetProps {
  clientId: string;
  data: MyData;
  onSaved: (data: MyData) => void;
  onClose: () => void;
}

/** Edición del nombre, el RUT (usuario de acceso), la fecha de nacimiento, el correo (recuperación de clave) y el teléfono. */
export function MyDataSheet({ clientId, data, onSaved, onClose }: MyDataSheetProps) {
  const [name, setName] = useState(data.name);
  const [rut, setRut] = useState(formatRut(data.rut));
  const [birthDate, setBirthDate] = useState(data.birthDate ?? '');
  const [email, setEmail] = useState(data.email ?? '');
  const [phone, setPhone] = useState(formatPhoneInput(data.phone ?? ''));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const formId = useId();
  const today = todayInChile();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim().replace(/\s+/g, ' ');
    if (trimmedName === '') {
      setError('Escribe tu nombre.');
      return;
    }
    const normalizedRut = normalizeRut(rut);
    if (!normalizedRut) {
      setError('RUT inválido. Revisa el dígito verificador.');
      return;
    }
    if (birthDate > today) {
      setError('La fecha de nacimiento no puede ser posterior a hoy.');
      return;
    }
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      setError('Correo inválido. Revisa que esté bien escrito.');
      return;
    }
    const normalizedPhone = phone.trim() === '' ? null : normalizePhone(phone);
    if (normalizedPhone === undefined) {
      setError(INVALID_PHONE_MESSAGE);
      return;
    }
    const next: MyData = { name: trimmedName, rut: normalizedRut, birthDate: birthDate || null, email: normalizedEmail, phone: normalizedPhone };
    setSaving(true);
    setError(undefined);
    try {
      await saveMyData(clientId, data, next);
      onSaved(next);
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'No se pudieron guardar tus datos. Intenta de nuevo.');
      setSaving(false);
    }
  };

  const rutChanged = normalizeRut(rut) !== null && normalizeRut(rut) !== data.rut;

  return (
    <Sheet
      title="Editar mis datos"
      onClose={onClose}
      action={<ActionButton type="submit" form={formId} icon="check" label={saving ? 'Guardando…' : 'Guardar'} width="grow" disabled={saving} />}
    >
      <form id={formId} className="sheet-form" onSubmit={(event) => void submit(event)}>
        <label className="account-field">
          <span className="eyebrow">Nombre completo</span>
          <input className="text-field" autoComplete="name" autoCapitalize="words" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="account-field">
          <span className="eyebrow">RUT</span>
          <input className="text-field" inputMode="text" placeholder="12.345.678-5" maxLength={12} value={rut} onChange={(event) => setRut(formatRutInput(event.target.value))} required />
          {rutChanged && <span className="muted small">Desde ahora entrarás a la app con este RUT.</span>}
        </label>
        <label className="account-field">
          <span className="eyebrow">Fecha de nacimiento</span>
          <input className="text-field" type="date" max={today} value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />
        </label>
        <label className="account-field">
          <span className="eyebrow">Correo</span>
          <input className="text-field" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <span className="muted small">A este correo te llega el código si olvidas tu clave.</span>
        </label>
        <label className="account-field">
          <span className="eyebrow">Teléfono</span>
          <input className="text-field" type="tel" autoComplete="tel" placeholder="+56 9 1234 5678"
            maxLength={PHONE_INPUT_MAX_LENGTH}
            value={phone}
            onChange={(event) => setPhone(formatPhoneInput(event.target.value))}
          />
        </label>
        {error && <p className="account-error">{error}</p>}
      </form>
    </Sheet>
  );
}
