import { formatShortDate, PLAN_LABELS, planLastDay, todayInChile, type MembershipPlan } from '@fitcore/shared/membership';
import { MANUAL_PAYMENT_METHODS, money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { formatRut, formatRutInput, normalizeRut } from '@fitcore/shared/rut';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { usePlanPrices } from '../lib/prices';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { StaffMember } from '../lib/types';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];

const FORM_ID = 'signup-form';

const CONSENT_TEXT =
  'El cliente autoriza al gimnasio a registrar y usar sus datos de salud (peso, composición corporal, lesiones y molestias) ' +
  'para planificar y hacer seguimiento de su entrenamiento. Puede revocar esta autorización cuando quiera.';

interface Created {
  id: string;
  rut: string;
  claveTemporal: string;
}

/** Inscripción en el mesón (solo recepción): es una venta del plan al precio de la lista, en la caja abierta. */
export function NewClientPage() {
  const navigate = useNavigate();
  const [trainers, setTrainers] = useState<StaffMember[]>([]);
  const [rut, setRut] = useState('');
  const [nombre, setNombre] = useState('');
  const [fechaNacimiento, setFechaNacimiento] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [plan, setPlan] = useState<MembershipPlan>('mensual');
  const [inicio, setInicio] = useState(todayInChile());
  const [formaPago, setFormaPago] = useState<PaymentMethod>('efectivo');
  const prices = usePlanPrices();
  const [trainerId, setTrainerId] = useState('');
  const [consentimiento, setConsentimiento] = useState(false);
  const [sending, setSending] = useState(false);
  const toast = useToast();
  const [created, setCreated] = useState<Created>();

  useEffect(() => {
    supabase
      .from('perfiles')
      .select('id, nombre, rol, activo')
      .eq('rol', 'trainer')
      .eq('activo', true)
      .order('nombre')
      .returns<StaffMember[]>()
      .then(({ data, error }) => (error ? toast.error(errorMessage(error)) : setTrainers(data)));
  }, [toast]);

  const normalizedRut = normalizeRut(rut);
  const rutInvalid = rut.trim() !== '' && !normalizedRut;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!normalizedRut) {
      toast.error('RUT inválido. Revisa el dígito verificador.');
      return;
    }
    const phone = telefono.trim() === '' ? null : normalizePhone(telefono);
    if (phone === undefined) {
      toast.error(INVALID_PHONE_MESSAGE);
      return;
    }
    setSending(true);
    try {
      const result = await invoke<Created>('crear-cliente', {
        rut: normalizedRut,
        nombre,
        fechaNacimiento: fechaNacimiento || null,
        telefono: phone,
        correo,
        plan,
        inicio,
        formaPago,
        trainerId,
        consentimiento,
      });
      setCreated(result);
    } catch (caught) {
      toast.error(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <PageHeader title="Nuevo cliente" back={{ to: '/clientes', label: 'Clientes' }} />

      <div className="signup">
        <form id={FORM_ID} className="card form-card signup-form" onSubmit={(event) => void submit(event)}>
          <fieldset>
            <legend>Datos personales</legend>
            <div className="grid-3">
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
                <input
                  type="tel"
                  value={telefono}
                  maxLength={PHONE_INPUT_MAX_LENGTH}
                  onChange={(event) => setTelefono(formatPhoneInput(event.target.value))}
                  placeholder="+56 9 1234 5678"
                />
              </label>
              <label className="field">
                <span>Correo</span>
                <input type="email" value={correo} onChange={(event) => setCorreo(event.target.value)} required />
                <small className="muted">Le llega el código si olvida su clave.</small>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Plan</legend>
            <div className="tile-grid">
              {PLANS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={plan === value ? 'tile is-on' : 'tile'}
                  aria-pressed={plan === value}
                  disabled={prices[value] === undefined}
                  onClick={() => setPlan(value)}
                >
                  <span className="tile-title">{PLAN_LABELS[value]}</span>
                  <span className="tile-price">{money.format(prices[value] ?? 0)}</span>
                  <span className="muted small">hasta el {formatShortDate(planLastDay(value, inicio))}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid-3">
            <label className="field">
              <span>Parte el</span>
              <input type="date" value={inicio} onChange={(event) => setInicio(event.target.value)} required />
            </label>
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
              <small className="muted">{trainers.length === 0 ? 'No hay trainers activos. Pídele al administrador que los cree.' : 'Le arma su plan en la app.'}</small>
            </label>
          </div>

          <label className="checkbox">
            <input type="checkbox" checked={consentimiento} onChange={(event) => setConsentimiento(event.target.checked)} required />
            <span>{CONSENT_TEXT}</span>
          </label>
        </form>

        <SignupSummary
          firstName={nombre.trim().split(' ')[0]}
          plan={plan}
          inicio={inicio}
          price={prices[plan]}
          method={formaPago}
          onMethod={setFormaPago}
          sending={sending}
          consented={consentimiento}
        />
      </div>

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

interface SignupSummaryProps {
  firstName: string;
  plan: MembershipPlan;
  inicio: string;
  /** `undefined` mientras carga la lista o si el plan no tiene precio. */
  price?: number;
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
  sending: boolean;
  consented: boolean;
}

/** Como el ticket de la caja: lo que se cobra y cómo, a la vista mientras se llenan los datos. */
function SignupSummary({ firstName, plan, inicio, price, method, onMethod, sending, consented }: SignupSummaryProps) {
  const amount = price === undefined ? '—' : money.format(price);
  return (
    <aside className="card pos-ticket">
      <h2 className="pos-block-title">Inscripción{firstName ? ` de ${firstName}` : ''}</h2>
      <div className="ticket-line">
        <div className="ticket-line-main">
          <strong>Plan {PLAN_LABELS[plan].toLowerCase()}</strong>
          <span className="muted small">
            {formatShortDate(inicio)} al {formatShortDate(planLastDay(plan, inicio))}
          </span>
        </div>
        <strong>{amount}</strong>
      </div>
      <p className="ticket-total">
        <span>Total</span>
        <strong>{amount}</strong>
      </p>
      <div className="method-grid" role="group" aria-label="Forma de pago">
        {MANUAL_PAYMENT_METHODS.map((value) => (
          <button key={value} type="button" className={method === value ? 'method is-on' : 'method'} aria-pressed={method === value} onClick={() => onMethod(value)}>
            {PAYMENT_METHOD_LABELS[value]}
          </button>
        ))}
      </div>
      <button type="submit" form={FORM_ID} className="button charge" disabled={sending || !consented || price === undefined}>
        {sending ? 'Inscribiendo…' : `Inscribir y cobrar ${price === undefined ? '' : amount}`}
      </button>
      {!consented && <p className="muted small">Falta que el cliente autorice el uso de sus datos de salud.</p>}
      <p className="muted small">El precio es el de la lista vigente. Incluye el primer mes de acompañamiento con el trainer asignado.</p>
    </aside>
  );
}
