import { canPickSlot, formatHour, MAX_COMPANION_DAYS, sameSlot, toggleSlot, type WeeklySlot } from '@fitcore/shared/companionship';
import { formatLongDate, formatMonths, type SalePlan } from '@fitcore/shared/membership';
import { money, RENEWAL_CHANNEL_LABELS, type RenewalChannel } from '@fitcore/shared/payments';
import { WEEKDAY_LABELS, WEEKDAYS } from '@fitcore/shared/plan';
import { formatRut } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState } from 'react';
import { AccountError } from '../account/account';
import {
  loadRenewalOptions,
  requestRenewal,
  startOnlinePayment,
  type CompanionChoice,
  type CompanionOptions,
  type CompanionTrainer,
  type RenewalOptions,
} from '../account/payments';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Icon } from '@fitcore/brand/Icons';
import { Sheet } from '@fitcore/training/ui/Sheet';

type Method = 'en_linea' | RenewalChannel;

const METHODS: { method: Method; title: string; detail: string }[] = [
  { method: 'en_linea', title: 'Pagar en línea', detail: 'Débito, crédito o transferencia con Flow. Tu plan se renueva al instante.' },
  { method: 'transferencia', title: 'Transferencia', detail: 'Transfiere a la cuenta del gimnasio y avísanos desde aquí.' },
  { method: 'en_gimnasio', title: 'En el gimnasio', detail: 'Paga en recepción con efectivo o tarjeta.' },
];

interface RenewSheetProps {
  clientId: string;
  /** Último día vigente; la renovación parte el día siguiente si aún no vence. */
  lastDay: string | null;
  /** Vuelve a leer la membresía (después de pagar en línea). */
  onPaid: () => void;
  onClose: () => void;
}

type Step = { kind: 'choose' } | { kind: 'waiting-payment' } | { kind: 'requested'; channel: RenewalChannel };

/** Renovación desde la app: plan con su precio, acompañamiento personal opcional y forma de pago. */
export function RenewSheet({ clientId, lastDay, onPaid, onClose }: RenewSheetProps) {
  const [options, setOptions] = useState<RenewalOptions>();
  const [plan, setPlan] = useState<SalePlan>();
  const [withCompanion, setWithCompanion] = useState(false);
  const [trainerId, setTrainerId] = useState<string>();
  const [slots, setSlots] = useState<WeeklySlot[]>([]);
  const [method, setMethod] = useState<Method>();
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    try {
      const loaded = await loadRenewalOptions(clientId);
      setOptions(loaded);
      return loaded;
    } catch (caught) {
      setError(errorText(caught));
      return undefined;
    }
  }, [clientId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const companion: CompanionChoice | undefined = withCompanion && trainerId && slots.length > 0 ? { trainerId, slots } : undefined;

  /** Si otro alumno tomó un horario elegido, se vuelve a leer la disponibilidad y se quita de la selección. */
  const refreshSlots = async () => {
    const loaded = await reload();
    const taken = loaded?.companion?.trainers.find((candidate) => candidate.id === trainerId)?.slots.filter((slot) => slot.taken) ?? [];
    setSlots((current) => current.filter((slot) => !taken.some((candidate) => sameSlot(candidate, slot))));
  };

  const run = async (action: () => Promise<void>) => {
    setSending(true);
    setError(undefined);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
      if (companion) await refreshSlots();
    } finally {
      setSending(false);
    }
  };

  const payOnline = (selected: SalePlan) =>
    run(async () => {
      const url = await startOnlinePayment(selected.id, companion);
      window.open(url, '_blank');
      setStep({ kind: 'waiting-payment' });
    });

  const notify = (selected: SalePlan, channel: RenewalChannel) =>
    run(async () => {
      await requestRenewal(selected.id, channel, companion);
      setStep({ kind: 'requested', channel });
    });

  if (step.kind === 'waiting-payment') {
    return (
      <Sheet title="Completa el pago" subtitle="Se abrió la página de pago de Flow. Cuando termines, vuelve a la app." onClose={onClose}>
        <div className="sheet-actions">
          <ActionButton icon="refresh" label="Ya pagué, revisar" onClick={onPaid} />
        </div>
      </Sheet>
    );
  }

  if (step.kind === 'requested') {
    return (
      <Sheet title="Aviso enviado" onClose={onClose}>
        <p className="muted small">
          {step.channel === 'transferencia'
            ? 'El gimnasio registrará tu renovación al recibir la transferencia.'
            : 'Paga en la recepción del gimnasio y ahí registran tu renovación.'}
          {companion && ' Tus horarios quedan reservados por 48 horas para que alcances a pagar.'}
        </p>
        <div className="sheet-actions">
          <ActionButton icon="check" label="Entendido" onClick={onClose} />
        </div>
      </Sheet>
    );
  }

  const plans = options?.plans ?? [];
  const subtitle = lastDay ? `Si renuevas antes de que venza, el nuevo período parte el día siguiente al ${formatLongDate(lastDay)}.` : undefined;
  const companionReady = !withCompanion || companion !== undefined;
  const total = (plan?.precio ?? 0) + (companion && options?.companion ? options.companion.price : 0);
  const trainer = options?.companion?.trainers.find((candidate) => candidate.id === trainerId);

  return (
    <Sheet title="Renovar plan" subtitle={subtitle} onClose={onClose}>
      {options?.request && (
        <p className="banner sheet-banner">
          Ya avisaste que renovarás el plan {options.request.planName}
          {options.request.withCompanion && ' con acompañamiento'} ({RENEWAL_CHANNEL_LABELS[options.request.channel].toLowerCase()}). Si eliges otra opción,
          reemplaza ese aviso.
        </p>
      )}

      {options && plans.length === 0 && <p className="muted small">El gimnasio aún no publica sus planes. Consulta en la recepción.</p>}

      {plans.length > 0 && (
        <>
          <p className="eyebrow sheet-label">Plan</p>
          <div className="menu-list">
            {plans.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                className={candidate.id === plan?.id ? 'menu-item is-on' : 'menu-item'}
                aria-pressed={candidate.id === plan?.id}
                onClick={() => {
                  setPlan(candidate);
                  setError(undefined);
                }}
              >
                <span className="item-text">{candidate.nombre}</span>
                <span className="muted small">
                  {money.format(candidate.precio)} · {formatMonths(candidate.meses)}
                </span>
                {candidate.descripcion && <span className="muted small">{candidate.descripcion}</span>}
                {candidate.incluye.length > 0 && <span className="muted small">{candidate.incluye.join(' · ')}</span>}
              </button>
            ))}
          </div>
        </>
      )}

      {plan && options?.companion && (
        <CompanionPicker
          options={options.companion}
          enabled={withCompanion}
          trainer={trainer}
          slots={slots}
          onToggle={() => {
            setWithCompanion((current) => !current);
            setError(undefined);
          }}
          onTrainer={(id) => {
            setTrainerId(id);
            setSlots([]);
            setError(undefined);
          }}
          onSlots={(next) => {
            setSlots(next);
            setError(undefined);
          }}
        />
      )}

      {plan && companionReady && (
        <>
          <p className="eyebrow sheet-label">Forma de pago</p>
          <div className="menu-list">
            {METHODS.filter((option) => option.method !== 'transferencia' || options?.transfer).map((option) => (
              <button
                key={option.method}
                type="button"
                className={option.method === method ? 'menu-item is-on' : 'menu-item'}
                aria-pressed={option.method === method}
                onClick={() => {
                  setMethod(option.method);
                  setError(undefined);
                }}
              >
                <span className="item-text">{option.title}</span>
                <span className="muted small">{option.detail}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {plan && companionReady && method === 'transferencia' && options?.transfer && (
        <div className="info-list">
          <InfoRow label="Banco" value={options.transfer.bank} />
          <InfoRow label="Cuenta" value={`${options.transfer.accountType} ${options.transfer.accountNumber}`} />
          <InfoRow label="Titular" value={options.transfer.holder} />
          <InfoRow label="RUT" value={formatRut(options.transfer.holderRut)} />
          <InfoRow label="Correo" value={options.transfer.email} />
          <InfoRow label="Monto" value={money.format(total)} />
        </div>
      )}

      {error && <p className="account-error">{error}</p>}

      {plan && companionReady && method && (
        <div className="sheet-actions">
          {method === 'en_linea' && (
            <ActionButton
              icon="arrow-right"
              label={sending ? 'Abriendo…' : `Ir a pagar ${money.format(total)}`}
              disabled={sending}
              onClick={() => void payOnline(plan)}
            />
          )}
          {method === 'transferencia' && (
            <ActionButton icon="check" label={sending ? 'Enviando…' : 'Avisar que transferí'} disabled={sending} onClick={() => void notify(plan, 'transferencia')} />
          )}
          {method === 'en_gimnasio' && (
            <ActionButton icon="check" label={sending ? 'Enviando…' : 'Avisar al gimnasio'} disabled={sending} onClick={() => void notify(plan, 'en_gimnasio')} />
          )}
        </div>
      )}
    </Sheet>
  );
}

interface CompanionPickerProps {
  options: CompanionOptions;
  enabled: boolean;
  trainer?: CompanionTrainer;
  slots: WeeklySlot[];
  onToggle: () => void;
  /** `undefined`: vuelve a la lista para elegir otro coach. */
  onTrainer: (id: string | undefined) => void;
  onSlots: (slots: WeeklySlot[]) => void;
}

/** Acompañamiento en el gimnasio: coach y hasta tres días por semana, entre los bloques que el coach publicó y nadie tomó. */
function CompanionPicker({ options, enabled, trainer, slots, onToggle, onTrainer, onSlots }: CompanionPickerProps) {
  return (
    <>
      <p className="eyebrow sheet-label">Acompañamiento con coach</p>
      <button type="button" className={enabled ? 'row-card toggle-row is-on' : 'row-card toggle-row'} aria-pressed={enabled} onClick={onToggle}>
        <span className="thumb" aria-hidden="true">
          <Icon name="user" size="md" />
        </span>
        <span className="row-main row-stack">
          <span className="item-text">Entrenar con un coach en el gimnasio</span>
          <span className="muted small">
            {money.format(options.price)} · del {formatLongDate(options.start)} al {formatLongDate(options.end)}
          </span>
        </span>
        <span className="switch" aria-hidden="true" />
      </button>

      {/* Todos los coaches quedan a la vista; los horarios del elegido se abren bajo su nombre, no al final de la lista. */}
      {enabled && (
        <>
          <p className="eyebrow sheet-label">Elige a tu coach</p>
          <div className="menu-list">
            {options.trainers.map((candidate) => {
              const free = candidate.slots.filter((slot) => !slot.taken).length;
              const open = candidate.id === trainer?.id;
              return (
                <div key={candidate.id} className={open ? 'coach-option is-open' : 'coach-option'}>
                  <button
                    type="button"
                    className={open ? 'menu-item is-on' : 'menu-item'}
                    aria-expanded={open}
                    disabled={free === 0}
                    onClick={() => onTrainer(open ? undefined : candidate.id)}
                  >
                    <span className="item-text">{candidate.name}</span>
                    <span className="muted small">{free === 0 ? 'Sin horarios libres este mes' : `${free} ${free === 1 ? 'horario libre' : 'horarios libres'}`}</span>
                  </button>
                  {open && <CoachSlots coach={candidate} slots={slots} onSlots={onSlots} />}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/** Horarios publicados por un coach, para elegir hasta tres días; los que tomó otro alumno se ven tachados. */
function CoachSlots({ coach, slots, onSlots }: { coach: CompanionTrainer; slots: WeeklySlot[]; onSlots: (slots: WeeklySlot[]) => void }) {
  return (
    <div className="coach-slots">
      <p className="muted small">
        Hasta {MAX_COMPANION_DAYS} días por semana · {slots.length} de {MAX_COMPANION_DAYS}
      </p>
      <div className="slot-days">
        {WEEKDAYS.filter((day) => coach.slots.some((slot) => slot.day === day)).map((day) => (
          <div key={day} className="slot-day">
            <span className="muted small slot-day-name">{WEEKDAY_LABELS[day]}</span>
            <div className="chips">
              {coach.slots
                .filter((slot) => slot.day === day)
                .map((slot) => {
                  const on = slots.some((current) => sameSlot(current, slot));
                  return (
                    <button
                      key={slot.hour}
                      type="button"
                      className={on ? 'mini-button is-selected' : 'mini-button'}
                      aria-pressed={on}
                      aria-label={`${WEEKDAY_LABELS[day]} ${formatHour(slot.hour)}${slot.taken ? ', tomado' : ''}`}
                      disabled={slot.taken || !canPickSlot(slots, slot)}
                      onClick={() => onSlots(toggleSlot(slots, slot))}
                    >
                      {slot.taken ? <s>{formatHour(slot.hour)}</s> : formatHour(slot.hour)}
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
      {slots.length === 0 && <p className="muted small">Elige al menos un horario.</p>}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-row">
      <span className="muted small">{label}</span>
      <span className="item-text">{value}</span>
    </div>
  );
}

function errorText(error: unknown): string {
  return error instanceof AccountError ? error.message : 'Ocurrió un error. Intenta de nuevo.';
}
