import { describeSlots, type WeeklySlot } from '@fitcore/shared/companionship';
import { formatShortDate, planLastDay, todayInChile, type SalePlan } from '@fitcore/shared/membership';
import { MANUAL_PAYMENT_METHODS, money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { formatPhoneInput, INVALID_PHONE_MESSAGE, normalizePhone, PHONE_INPUT_MAX_LENGTH } from '@fitcore/shared/phone';
import { formatRut, formatRutInput, normalizeRut } from '@fitcore/shared/rut';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CompanionPicker } from '../components/CompanionPicker';
import { PageHeader } from '../components/PageHeader';
import { PlanTile } from '../components/PlanTile';
import { TemporaryPassword } from '../components/TemporaryPassword';
import { loadSignupSchedule, type CompanionSchedule } from '../lib/pos';
import { usePlansForSale } from '../lib/prices';
import { errorMessage, invoke, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { StaffMember } from '../lib/types';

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
  const plans = usePlansForSale();
  const [chosenPlanId, setChosenPlanId] = useState<number>();
  const [inicio, setInicio] = useState(todayInChile());
  const [formaPago, setFormaPago] = useState<PaymentMethod>('efectivo');
  /** Trainer elegido de la lista cuando no hay mes incluido (solo le arma el plan). */
  const [planOnlyTrainerId, setPlanOnlyTrainerId] = useState('');
  const [schedule, setSchedule] = useState<CompanionSchedule>();
  const [companion, setCompanion] = useState<{ trainerId: string; slots: WeeklySlot[] }>({ trainerId: '', slots: [] });
  /** El cliente no quiere el mes de acompañamiento incluido (solo el plan). */
  const [declined, setDeclined] = useState(false);
  const [consentimiento, setConsentimiento] = useState(false);
  const [sending, setSending] = useState(false);
  const toast = useToast();
  const [created, setCreated] = useState<Created>();

  // Los horarios libres dependen del mes: al cambiar la fecha de inicio se vuelven a consultar y la elección parte de cero.
  useEffect(() => {
    let current = true;
    setCompanion({ trainerId: '', slots: [] });
    loadSignupSchedule(inicio).then(
      (loaded) => current && setSchedule(loaded),
      (caught: unknown) => current && toast.error(errorMessage(caught)),
    );
    return () => {
      current = false;
    };
  }, [inicio, toast]);

  // Con un solo plan a la venta no hay nada que elegir.
  const plan = plans?.find((candidate) => candidate.id === chosenPlanId) ?? (plans?.length === 1 ? plans[0] : undefined);
  const coachIncluded = plan?.coach_primer_mes ?? false;
  /** Sin mes incluido: el plan no lo trae o el cliente no lo quiere. */
  const planOnly = !coachIncluded || declined;

  /** Un solo trainer por cliente: el que lo acompaña es el mismo que le arma el plan. */
  const trainerId = planOnly ? planOnlyTrainerId : companion.trainerId;
  const companionTrainer = schedule?.trainers.find((trainer) => trainer.id === companion.trainerId);
  const trainerReady = planOnly ? planOnlyTrainerId !== '' : companion.trainerId !== '' && companion.slots.length > 0;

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
    if (!plan) {
      toast.error('Elige el plan.');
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
        planId: plan.id,
        inicio,
        formaPago,
        trainerId,
        consentimiento,
        bloques: planOnly ? null : companion.slots.map((slot) => ({ dia: slot.day, hora: slot.hour })),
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

      <div className="form-with-summary">
        {/* Tres tarjetas en el orden en que se atiende: quién es, qué plan lleva y con qué trainer. */}
        <form id={FORM_ID} className="form-steps" onSubmit={(event) => void submit(event)}>
          <article className="card">
            <h2>Cliente</h2>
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
              <label className="field span-2">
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
                <input type="email" value={correo} onChange={(event) => setCorreo(event.target.value)} placeholder="nombre@correo.cl" required />
              </label>
            </div>
          </article>

          <article className="card">
            <div className="card-header">
              <h2>Plan</h2>
              <label className="inline-field">
                <span className="muted small">Parte el</span>
                <input type="date" value={inicio} onChange={(event) => setInicio(event.target.value)} required />
              </label>
            </div>
            {plans?.length === 0 && <p className="muted small">No hay planes a la venta. El admin los arma en Configuración.</p>}
            <div className="tile-grid tile-grid-3">
              {plans?.map((value) => (
                <PlanTile key={value.id} plan={value} start={inicio} signup selected={plan?.id === value.id} onSelect={() => setChosenPlanId(value.id)} />
              ))}
            </div>
          </article>

          <article className="card">
            <div className="card-header">
              <h2>Personal trainer</h2>
              {coachIncluded && (
                <label className="checkbox">
                  <input type="checkbox" checked={declined} onChange={(event) => setDeclined(event.target.checked)} />
                  <span className="small">No quiere el mes incluido</span>
                </label>
              )}
            </div>
            <p className="muted small hint-below">
              Su trainer le arma el plan en la app
              {planOnly ? '.' : ' y lo acompaña en el gimnasio el primer mes, en los horarios que elija.'}
              {plan && !coachIncluded && ` El plan ${plan.nombre} no trae el primer mes con coach.`}
            </p>
            {planOnly ? (
              <div className="grid-3">
                <label className="field">
                  <span>Trainer</span>
                  <select value={planOnlyTrainerId} onChange={(event) => setPlanOnlyTrainerId(event.target.value)} required>
                    <option value="" disabled>
                      Elige un trainer
                    </option>
                    {trainers.map((trainer) => (
                      <option key={trainer.id} value={trainer.id}>
                        {trainer.nombre}
                      </option>
                    ))}
                  </select>
                  {trainers.length === 0 && <small className="muted">No hay trainers activos. Pídele al administrador que los cree.</small>}
                </label>
              </div>
            ) : schedule ? (
              <CompanionPicker
                schedule={schedule}
                trainerId={companion.trainerId}
                slots={companion.slots}
                onChange={(nextTrainer, slots) => setCompanion({ trainerId: nextTrainer, slots })}
              />
            ) : (
              <p className="muted small">Ningún trainer ha publicado horarios. Pídele al administrador que los revise, o marca que no lo quiere.</p>
            )}
          </article>
        </form>

        <SignupSummary
          firstName={nombre.trim().split(' ')[0]}
          plan={plan}
          inicio={inicio}
          companion={planOnly ? null : { trainer: companionTrainer?.name, slots: companion.slots, end: schedule?.end }}
          method={formaPago}
          onMethod={setFormaPago}
          consented={consentimiento}
          onConsent={setConsentimiento}
          sending={sending}
          missing={[
            !plan && 'Falta elegir el plan.',
            !trainerReady && (planOnly ? 'Falta elegir el trainer.' : 'Falta elegir el trainer y su horario.'),
            !consentimiento && 'Falta la autorización de datos de salud.',
          ]}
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
  /** `undefined` mientras carga el catálogo o si falta elegirlo. */
  plan?: SalePlan;
  inicio: string;
  /** El mes incluido elegido hasta ahora; `null` si el cliente no lo quiere. */
  companion: { trainer?: string; slots: WeeklySlot[]; end?: string } | null;
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
  /** Autorización de datos de salud: se confirma con el cliente justo antes de cobrar. */
  consented: boolean;
  onConsent: (consented: boolean) => void;
  sending: boolean;
  /** Lo que falta para cobrar; los `false` no cuentan. */
  missing: (string | false)[];
}

/** Como el ticket de la caja: lo que se cobra y cómo, a la vista mientras se llenan los datos. */
function SignupSummary({ firstName, plan, inicio, companion, method, onMethod, consented, onConsent, sending, missing }: SignupSummaryProps) {
  const price = plan?.precio;
  const amount = price === undefined ? '—' : money.format(price);
  const pending = missing.filter((item): item is string => item !== false);
  return (
    <aside className="card pos-ticket">
      <h2 className="pos-block-title">Inscripción{firstName ? ` de ${firstName}` : ''}</h2>
      {plan && (
        <div className="ticket-line">
          <div className="ticket-line-main">
            <strong>Plan {plan.nombre}</strong>
            <span className="muted small">
              {formatShortDate(inicio)} al {formatShortDate(planLastDay(plan.meses, inicio))}
            </span>
          </div>
          <strong>{amount}</strong>
        </div>
      )}
      {companion && (
        <div className="ticket-line">
          <div className="ticket-line-main">
            <strong>Acompañamiento{companion.trainer ? ` con ${companion.trainer}` : ''}</strong>
            <span className="muted small">
              {companion.slots.length > 0 ? describeSlots(companion.slots) : 'Elige trainer y horario'}
              {companion.end && ` · hasta el ${formatShortDate(companion.end)}`}
            </span>
          </div>
          <strong>Incluido</strong>
        </div>
      )}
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
      <label className="checkbox">
        <input type="checkbox" form={FORM_ID} checked={consented} onChange={(event) => onConsent(event.target.checked)} required />
        <span className="small">{CONSENT_TEXT}</span>
      </label>
      <button type="submit" form={FORM_ID} className="button charge" disabled={sending || pending.length > 0 || price === undefined}>
        {sending ? 'Inscribiendo…' : `Inscribir y cobrar ${price === undefined ? '' : amount}`}
      </button>
      {pending.map((item) => (
        <p key={item} className="muted small">
          {item}
        </p>
      ))}
      <p className="muted small">El precio es el de la lista vigente.</p>
    </aside>
  );
}
