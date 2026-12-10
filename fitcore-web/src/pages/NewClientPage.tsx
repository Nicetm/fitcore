import { PLAN_LABELS, todayInChile, type MembershipPlan } from '@fitcore/shared/membership';
import { formatRut, formatRutInput, normalizeRut } from '@fitcore/shared/rut';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { useProfile } from '../lib/session';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import type { StaffMember } from '../lib/types';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];

const CONSENT_TEXT =
  'El cliente autoriza al gimnasio a registrar y usar sus datos de salud (peso, composición corporal, lesiones y molestias) ' +
  'para planificar y hacer seguimiento de su entrenamiento. Puede revocar esta autorización cuando quiera.';

interface Created {
  id: string;
  rut: string;
  claveTemporal: string;
}

export function NewClientPage() {
  const profile = useProfile();
  const navigate = useNavigate();
  const [trainers, setTrainers] = useState<StaffMember[]>([]);
  const [rut, setRut] = useState('');
  const [nombre, setNombre] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [plan, setPlan] = useState<MembershipPlan>('mensual');
  const [inicio, setInicio] = useState(todayInChile());
  const [monto, setMonto] = useState('');
  const [trainerId, setTrainerId] = useState(profile.rol === 'trainer' ? profile.id : '');
  const [consentimiento, setConsentimiento] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<Created>();

  useEffect(() => {
    if (profile.rol !== 'admin') return;
    supabase
      .from('perfiles')
      .select('id, nombre, rol, activo')
      .eq('rol', 'trainer')
      .eq('activo', true)
      .order('nombre')
      .returns<StaffMember[]>()
      .then(({ data }) => setTrainers(data ?? []));
  }, [profile.rol]);

  const normalizedRut = normalizeRut(rut);
  const rutInvalid = rut.trim() !== '' && !normalizedRut;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!normalizedRut) {
      setError('RUT inválido. Revisa el dígito verificador.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const result = await invoke<Created>('crear-cliente', {
        rut: normalizedRut,
        nombre,
        fechaNacimiento: fechaNacimiento || null,
        telefono,
        correo,
        plan,
        inicio,
        monto: Number(monto),
        trainerId,
        consentimiento,
      });
      setCreated(result);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <header className="page-header">
        <div>
          <Link to="/clientes" className="muted small">
            ‹ Clientes
          </Link>
          <h1>Nuevo cliente</h1>
        </div>
      </header>

      <form className="card form" onSubmit={(event) => void submit(event)}>
        <fieldset>
          <legend>Datos personales</legend>
          <div className="grid-2">
            <label className="field">
              <span>RUT</span>
              <input
                value={rut}
                maxLength={12}
                onChange={(event) => setRut(formatRutInput(event.target.value))}
                placeholder="12.345.678-5"
                aria-invalid={rutInvalid}
                required
              />
              {rutInvalid && <small className="error">RUT inválido</small>}
            </label>
            <label className="field">
              <span>Nombre completo</span>
              <input value={nombre} onChange={(event) => setNombre(event.target.value)} required />
            </label>
            <label className="field">
              <span>Fecha de nacimiento</span>
              <input type="date" value={fechaNacimiento} onChange={(event) => setFechaNacimiento(event.target.value)} />
            </label>
            <label className="field">
              <span>Teléfono</span>
              <input type="tel" value={telefono} onChange={(event) => setTelefono(event.target.value)} placeholder="+56 9 1234 5678" />
            </label>
            <label className="field">
              <span>Correo</span>
              <input type="email" value={correo} onChange={(event) => setCorreo(event.target.value)} required />
              <small className="muted">Le llega el código si olvida su clave.</small>
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Membresía</legend>
          <div className="grid-3">
            <label className="field">
              <span>Plan</span>
              <select value={plan} onChange={(event) => setPlan(event.target.value as MembershipPlan)}>
                {PLANS.map((value) => (
                  <option key={value} value={value}>
                    {PLAN_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Inicio</span>
              <input type="date" value={inicio} onChange={(event) => setInicio(event.target.value)} required />
            </label>
            <label className="field">
              <span>Monto pagado (CLP)</span>
              <input type="number" min={0} step={1} value={monto} onChange={(event) => setMonto(event.target.value)} required />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Personal trainer</legend>
          {profile.rol === 'trainer' ? (
            <p>Quedará asignado a ti, con el primer mes de acompañamiento incluido.</p>
          ) : (
            <label className="field">
              <span>Trainer asignado</span>
              <select value={trainerId} onChange={(event) => setTrainerId(event.target.value)} required>
                <option value="" disabled>
                  Elige un trainer
                </option>
                {trainers.map((trainer) => (
                  <option key={trainer.id} value={trainer.id}>
                    {trainer.nombre}
                  </option>
                ))}
              </select>
              {trainers.length === 0 && <small className="muted">No hay trainers activos. Créalos en Personal.</small>}
            </label>
          )}
        </fieldset>

        <label className="checkbox">
          <input type="checkbox" checked={consentimiento} onChange={(event) => setConsentimiento(event.target.checked)} required />
          <span>{CONSENT_TEXT}</span>
        </label>

        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="submit" className="button" disabled={sending || !consentimiento}>
            {sending ? 'Creando…' : 'Crear cliente'}
          </button>
        </div>
      </form>

      {created && (
        <TemporaryPassword
          title="Cliente creado"
          login={`RUT ${formatRut(created.rut)}`}
          password={created.claveTemporal}
          note="El cliente descarga la app FitCore, entra con su RUT y esta clave, y crea una propia al primer ingreso."
          onClose={() => navigate(`/clientes/${created.id}`, { replace: true })}
        />
      )}
    </section>
  );
}
