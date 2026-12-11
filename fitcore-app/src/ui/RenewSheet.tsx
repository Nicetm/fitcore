import { formatLongDate, PLAN_LABELS, type MembershipPlan } from '@fitcore/shared/membership';
import { money, RENEWAL_CHANNEL_LABELS, type RenewalChannel } from '@fitcore/shared/payments';
import { formatRut } from '@fitcore/shared/rut';
import { useEffect, useState } from 'react';
import { AccountError } from '../account/account';
import { loadRenewalOptions, requestRenewal, startOnlinePayment, type RenewalOptions } from '../account/payments';
import { ActionButton } from './ActionButton';
import { Sheet } from './Sheet';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];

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

/** Renovación desde la app: plan con su precio y forma de pago. */
export function RenewSheet({ clientId, lastDay, onPaid, onClose }: RenewSheetProps) {
  const [options, setOptions] = useState<RenewalOptions>();
  const [plan, setPlan] = useState<MembershipPlan>();
  const [method, setMethod] = useState<Method>();
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  useEffect(() => {
    loadRenewalOptions(clientId).then(setOptions, (caught: unknown) => setError(errorText(caught)));
  }, [clientId]);

  const run = async (action: () => Promise<void>) => {
    setSending(true);
    setError(undefined);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setSending(false);
    }
  };

  const payOnline = (selected: MembershipPlan) =>
    run(async () => {
      const url = await startOnlinePayment(selected);
      window.open(url, '_blank');
      setStep({ kind: 'waiting-payment' });
    });

  const notify = (selected: MembershipPlan, channel: RenewalChannel) =>
    run(async () => {
      await requestRenewal(selected, channel);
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
        </p>
        <div className="sheet-actions">
          <ActionButton icon="check" label="Entendido" onClick={onClose} />
        </div>
      </Sheet>
    );
  }

  const prices = options?.prices ?? {};
  const pricedPlans = PLANS.filter((candidate) => prices[candidate] !== undefined);
  const subtitle = lastDay ? `Si renuevas antes de que venza, el nuevo período parte el día siguiente al ${formatLongDate(lastDay)}.` : undefined;

  return (
    <Sheet title="Renovar plan" subtitle={subtitle} onClose={onClose}>
      {options?.request && (
        <p className="banner sheet-banner">
          Ya avisaste que renovarás el plan {PLAN_LABELS[options.request.plan].toLowerCase()} ({RENEWAL_CHANNEL_LABELS[options.request.channel].toLowerCase()}). Si eliges
          otra opción, reemplaza ese aviso.
        </p>
      )}

      {options && pricedPlans.length === 0 && <p className="muted small">El gimnasio aún no publica los precios. Consulta en la recepción.</p>}

      {pricedPlans.length > 0 && (
        <>
          <p className="eyebrow sheet-label">Plan</p>
          <div className="menu-list">
            {pricedPlans.map((candidate) => (
              <button
                key={candidate}
                type="button"
                className={candidate === plan ? 'menu-item is-on' : 'menu-item'}
                aria-pressed={candidate === plan}
                onClick={() => {
                  setPlan(candidate);
                  setError(undefined);
                }}
              >
                <span className="item-text">{PLAN_LABELS[candidate]}</span>
                <span className="muted small">{money.format(prices[candidate] ?? 0)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {plan && (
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

      {plan && method === 'transferencia' && options?.transfer && (
        <div className="info-list">
          <InfoRow label="Banco" value={options.transfer.bank} />
          <InfoRow label="Cuenta" value={`${options.transfer.accountType} ${options.transfer.accountNumber}`} />
          <InfoRow label="Titular" value={options.transfer.holder} />
          <InfoRow label="RUT" value={formatRut(options.transfer.holderRut)} />
          <InfoRow label="Correo" value={options.transfer.email} />
          <InfoRow label="Monto" value={money.format(prices[plan] ?? 0)} />
        </div>
      )}

      {error && <p className="account-error">{error}</p>}

      {plan && method && (
        <div className="sheet-actions">
          {method === 'en_linea' && <ActionButton icon="arrow-right" label={sending ? 'Abriendo…' : 'Ir a pagar'} disabled={sending} onClick={() => void payOnline(plan)} />}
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
