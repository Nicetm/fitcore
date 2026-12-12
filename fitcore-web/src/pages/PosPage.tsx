import { describeSlots, formatHour, sameSlot, type WeeklySlot } from '@fitcore/shared/companionship';
import {
  formatLongDate,
  formatShortDate,
  membershipStatus,
  PLAN_LABELS,
  planLastDay,
  renewalStart,
  todayInChile,
  type MembershipPlan,
} from '@fitcore/shared/membership';
import { MANUAL_PAYMENT_METHODS, money, PAYMENT_METHOD_LABELS, RENEWAL_CHANNEL_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { WEEKDAY_LABELS, WEEKDAYS } from '@fitcore/shared/plan';
import { formatRut, normalizeRut } from '@fitcore/shared/rut';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { OpenShiftCard, ShiftPanel } from '../components/ShiftPanel';
import { useNotices } from '../lib/notices';
import {
  loadCatalog,
  loadClientContext,
  loadShift,
  registerSale,
  type CashMovement,
  type ClientContext,
  type SaleLine,
  type SalePayment,
  type Shift,
  type TransferAccount,
} from '../lib/pos';
import { useCompanionPrice, usePlanPrices } from '../lib/prices';
import { useProfile } from '../lib/session';
import { errorMessage } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { ClientRow, Product, Sale } from '../lib/types';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];
const MAX_RESULTS = 6;

/** Formas que llevan boleta electrónica; con tarjeta el voucher de la máquina vale como boleta (SII). */
const NEEDS_RECEIPT: PaymentMethod[] = ['efectivo', 'transferencia'];

function matches(client: ClientRow, query: string): boolean {
  const rut = normalizeRut(query);
  if (rut) return client.rut === rut;
  const text = query.toLowerCase();
  return client.nombre.toLowerCase().includes(text) || client.rut.replace('-', '').startsWith(text.replace(/[.-]/g, ''));
}

interface Done {
  sale: number;
  client?: ClientRow;
  total: number;
  change: number;
  lastDay: string | null;
}

/** Punto de venta del mesón: cliente, lo que lleva, cómo paga y el cierre de caja. */
export function PosPage() {
  const profile = useProfile();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { reload: reloadNotices } = useNotices();
  const [shift, setShift] = useState<{ shift?: Shift; sales: Sale[]; movements: CashMovement[] }>();
  const [catalog, setCatalog] = useState<{ clients: ClientRow[]; products: Product[]; transfer?: TransferAccount }>();
  const [done, setDone] = useState<Done>();
  const planPrices = usePlanPrices();
  const companionPrice = useCompanionPrice();

  const reloadShift = useCallback(() => {
    loadShift().then(setShift, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  const reloadCatalog = useCallback(() => {
    loadCatalog().then(setCatalog, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  useEffect(reloadShift, [reloadShift]);
  useEffect(reloadCatalog, [reloadCatalog]);

  if (!shift || !catalog) return <p className="muted">Cargando…</p>;

  const clientId = searchParams.get('cliente');
  const client = catalog.clients.find((candidate) => candidate.id === clientId);
  const selectClient = (id: string | null) => {
    setDone(undefined);
    setSearchParams(id ? { cliente: id } : {});
  };

  return (
    <section>
      <PageHeader title="Caja" subtitle={`Atiende ${profile.nombre.split(' ')[0]}.`} />

      {!shift.shift ? (
        <OpenShiftCard onOpened={reloadShift} />
      ) : (
        <div className="pos-layout">
          <div className="pos-main">
            {done ? (
              <SaleDone done={done} onNext={() => selectClient(null)} />
            ) : (
              <SaleForm
                key={clientId ?? 'sin-cliente'}
                isAdmin={profile.rol === 'admin'}
                clients={catalog.clients}
                client={client}
                products={catalog.products}
                transfer={catalog.transfer}
                planPrices={planPrices}
                companionPrice={companionPrice}
                onSelectClient={selectClient}
                onSold={(result) => {
                  setDone(result);
                  reloadShift();
                  reloadCatalog();
                  reloadNotices();
                }}
              />
            )}
          </div>
          <aside className="pos-side">
            <ShiftPanel shift={shift.shift} sales={shift.sales} movements={shift.movements} onChanged={reloadShift} />
          </aside>
        </div>
      )}
    </section>
  );
}

function SaleDone({ done, onNext }: { done: Done; onNext: () => void }) {
  return (
    <article className="card sale-done">
      <span className="sale-done-icon" aria-hidden="true">
        <Icon name="receipt" size={28} />
      </span>
      <h2>Venta #{done.sale} registrada</h2>
      <dl className="details details-grid">
        <div>
          <dt>Total</dt>
          <dd>{money.format(done.total)}</dd>
        </div>
        {done.change > 0 && (
          <div>
            <dt>Vuelto</dt>
            <dd className="accent sale-change">{money.format(done.change)}</dd>
          </div>
        )}
        {done.client && done.lastDay && (
          <div>
            <dt>{done.client.nombre.split(' ')[0]} puede entrenar hasta el</dt>
            <dd>{formatLongDate(done.lastDay)}</dd>
          </div>
        )}
      </dl>
      <div className="actions">
        <button type="button" className="button with-icon" onClick={onNext}>
          <Icon name="plus" />
          Atender a otro cliente
        </button>
      </div>
    </article>
  );
}

interface SaleFormProps {
  isAdmin: boolean;
  clients: ClientRow[];
  client?: ClientRow;
  products: Product[];
  transfer?: TransferAccount;
  planPrices: Partial<Record<MembershipPlan, number>>;
  companionPrice?: number;
  onSelectClient: (id: string | null) => void;
  onSold: (done: Done) => void;
}

function SaleForm({ isAdmin, clients, client, products, transfer, planPrices, companionPrice, onSelectClient, onSold }: SaleFormProps) {
  const toast = useToast();
  const [context, setContext] = useState<ClientContext>();
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [payments, setPayments] = useState<SalePayment[]>([{ forma: 'efectivo', monto: 0 }]);
  const [receipt, setReceipt] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!client) return;
    loadClientContext(client.id).then(setContext, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [client, toast]);

  const priceOf = useCallback(
    (line: SaleLine): number => {
      switch (line.kind) {
        case 'plan':
          return planPrices[line.plan] ?? 0;
        case 'acompanamiento':
          return companionPrice ?? 0;
        case 'producto':
          return (products.find((product) => product.id === line.productId)?.precio ?? 0) * line.quantity;
      }
    },
    [planPrices, companionPrice, products],
  );

  const total = lines.reduce((sum, line) => sum + priceOf(line) - line.discount, 0);
  const paid = payments.reduce((sum, payment) => sum + payment.monto, 0);
  const plan = lines.find((line) => line.kind === 'plan');
  const companion = lines.find((line) => line.kind === 'acompanamiento');

  // Con un solo pago, su monto sigue al total; al dividirlo, cada monto lo ajusta quien cobra.
  useEffect(() => {
    setPayments((current) => (current.length === 1 ? [{ ...current[0], monto: total }] : current));
  }, [total]);

  const setLine = (index: number, line: SaleLine | null) =>
    setLines((current) => (line ? current.map((item, position) => (position === index ? line : item)) : current.filter((_, position) => position !== index)));

  const useRequest = () => {
    if (!context?.request) return;
    const next: SaleLine[] = [{ kind: 'plan', plan: context.request.plan, discount: 0 }];
    if (context.request.trainerId && context.request.slots.length > 0) {
      next.push({ kind: 'acompanamiento', trainerId: context.request.trainerId, slots: context.request.slots, discount: 0 });
    }
    setLines(next);
    setPayments([{ forma: context.request.medio === 'transferencia' ? 'transferencia' : 'efectivo', monto: 0 }]);
  };

  const cash = payments.filter((payment) => payment.forma === 'efectivo');
  const change = cash.reduce((sum, payment) => sum + Math.max(0, (payment.recibido ?? payment.monto) - payment.monto), 0);
  const needsReceipt = payments.some((payment) => NEEDS_RECEIPT.includes(payment.forma));
  const companionReady = !companion || (companion.kind === 'acompanamiento' && companion.trainerId !== '' && companion.slots.length > 0);
  const cashShort = cash.some((payment) => payment.recibido !== undefined && payment.recibido < payment.monto);
  const canSubmit =
    lines.length > 0 &&
    total === paid &&
    payments.every((payment) => payment.monto > 0) &&
    companionReady &&
    !cashShort &&
    (!needsReceipt || receipt.trim() !== '') &&
    !sending;
  const newLastDay = plan && plan.kind === 'plan' && client ? planLastDay(plan.plan, renewalStart(client.vence)) : null;

  const submit = async () => {
    setSending(true);
    try {
      const result = await registerSale(client?.id ?? null, lines, payments, receipt);
      onSold({ sale: result.venta, client, total, change, lastDay: plan ? result.vence : null });
    } catch (caught) {
      toast.error(errorMessage(caught));
      if (client) loadClientContext(client.id).then(setContext, () => undefined);
    } finally {
      setSending(false);
    }
  };

  return (
    <article className="card pos-sale">
      <h2>1. Cliente</h2>
      {client ? (
        <ClientSummary client={client} context={context} onChange={() => onSelectClient(null)} onUseRequest={useRequest} />
      ) : (
        <ClientSearch clients={clients} onSelect={onSelectClient} />
      )}

      <h2>2. Qué lleva</h2>
      <div className="pos-add">
        <button
          type="button"
          className="button secondary with-icon"
          disabled={!client || plan !== undefined}
          title={client ? undefined : 'Elige al cliente para renovar su plan'}
          onClick={() => setLines((current) => [...current, { kind: 'plan', plan: (client?.plan as MembershipPlan | null) ?? 'mensual', discount: 0 }])}
        >
          <Icon name="plus" />
          Renovar plan
        </button>
        <button
          type="button"
          className="button secondary with-icon"
          disabled={!client || companion !== undefined || !context?.companion || companionPrice === undefined}
          title={client ? undefined : 'Elige al cliente para agregar personal trainer'}
          onClick={() => setLines((current) => [...current, { kind: 'acompanamiento', trainerId: '', slots: [], discount: 0 }])}
        >
          <Icon name="plus" />
          Personal trainer
        </button>
        {products.length > 0 && (
          <select
            value=""
            onChange={(event) => {
              const productId = Number(event.target.value);
              setLines((current) => [...current, { kind: 'producto', productId, quantity: 1, discount: 0 }]);
            }}
            aria-label="Agregar producto"
          >
            <option value="" disabled>
              + Producto o pase diario
            </option>
            {products.map((product) => (
              <option key={product.id} value={product.id} disabled={product.stock === 0}>
                {product.nombre} · {money.format(product.precio)}
                {product.stock !== null ? ` · quedan ${product.stock}` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="muted small">Agrega lo que el cliente va a pagar.</p>
      ) : (
        <ul className="pos-lines">
          {lines.map((line, index) => (
            <li key={`${line.kind}-${index}`} className="pos-line">
              <div className="pos-line-main">
                {line.kind === 'plan' && (
                  <>
                    <label className="field">
                      <span>Plan</span>
                      <select value={line.plan} onChange={(event) => setLine(index, { ...line, plan: event.target.value as MembershipPlan })}>
                        {PLANS.map((value) => (
                          <option key={value} value={value}>
                            {PLAN_LABELS[value]} · {money.format(planPrices[value] ?? 0)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {newLastDay && <p className="muted small">Queda pagado hasta el {formatLongDate(newLastDay)}.</p>}
                  </>
                )}
                {line.kind === 'acompanamiento' && context?.companion && (
                  <CompanionLine
                    companion={context.companion}
                    trainerId={line.trainerId}
                    slots={line.slots}
                    onChange={(trainerId, slots) => setLine(index, { ...line, trainerId, slots })}
                  />
                )}
                {line.kind === 'producto' && (
                  <div className="pos-product">
                    <strong>{products.find((product) => product.id === line.productId)?.nombre}</strong>
                    <label className="field pos-quantity">
                      <span>Cantidad</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={line.quantity}
                        onChange={(event) => setLine(index, { ...line, quantity: Math.max(1, Number(event.target.value)) })}
                      />
                    </label>
                  </div>
                )}
                {isAdmin && (
                  <label className="field pos-discount">
                    <span>Descuento (CLP)</span>
                    <input type="number" min={0} step={1} value={line.discount} onChange={(event) => setLine(index, { ...line, discount: Math.max(0, Number(event.target.value)) })} />
                  </label>
                )}
              </div>
              <div className="pos-line-side">
                <strong>{money.format(priceOf(line) - line.discount)}</strong>
                <IconButton icon="trash" label="Quitar de la venta" danger onClick={() => setLine(index, null)} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2>3. Cómo paga</h2>
      <p className="pos-total">
        Total <strong>{money.format(total)}</strong>
      </p>
      <PaymentRows payments={payments} total={total} onChange={setPayments} />
      {payments.some((payment) => payment.forma === 'transferencia') && transfer && (
        <p className="notice">
          Transferir a {transfer.banco}, {transfer.tipo_cuenta.toLowerCase()} {transfer.numero_cuenta}, {transfer.titular} ({formatRut(transfer.rut_titular)}),{' '}
          {transfer.correo}. Registra la venta cuando veas la plata en la cuenta.
        </p>
      )}
      {needsReceipt && (
        <label className="field pos-receipt">
          <span>N° de boleta electrónica</span>
          <input value={receipt} onChange={(event) => setReceipt(event.target.value)} placeholder="Ej. 12345" required />
          <small className="muted">Obligatoria en efectivo y transferencia. Con tarjeta, el voucher de la máquina vale como boleta.</small>
        </label>
      )}
      {total !== paid && lines.length > 0 && <p className="notice notice-warning">Los pagos suman {money.format(paid)}; faltan {money.format(total - paid)}.</p>}

      <div className="actions">
        <button type="button" className="button with-icon" disabled={!canSubmit} onClick={() => void submit()}>
          <Icon name="receipt" />
          {sending ? 'Registrando…' : `Registrar venta de ${money.format(total)}`}
        </button>
      </div>
    </article>
  );
}

function ClientSearch({ clients, onSelect }: { clients: ClientRow[]; onSelect: (id: string | null) => void }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => (query.trim() === '' ? [] : clients.filter((client) => matches(client, query.trim())).slice(0, MAX_RESULTS)), [clients, query]);

  return (
    <div className="pos-search">
      <input className="search" placeholder="RUT o nombre del cliente" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus />
      {results.length > 0 && (
        <ul className="panel-list">
          {results.map((client) => (
            <li key={client.id}>
              <button type="button" className="panel-row pos-result" onClick={() => onSelect(client.id)}>
                <span>
                  <strong className="block">{client.nombre}</strong>
                  <span className="muted small">{formatRut(client.rut)}</span>
                </span>
                <MembershipBadge lastDay={client.vence} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() !== '' && results.length === 0 && (
        <p className="muted small">
          No hay clientes con «{query.trim()}». <Link to="/clientes/nuevo">Inscribir cliente nuevo</Link>
        </p>
      )}
      <p className="muted small">Sin cliente solo se venden productos o pase diario.</p>
    </div>
  );
}

function ClientSummary({ client, context, onChange, onUseRequest }: { client: ClientRow; context?: ClientContext; onChange: () => void; onUseRequest: () => void }) {
  const status = membershipStatus(client.vence);
  return (
    <div className="pos-client">
      <div className="pos-client-head">
        <span>
          <strong className="block">{client.nombre}</strong>
          <span className="muted small">
            RUT {formatRut(client.rut)} · trainer {client.trainer_nombre ?? 'sin asignar'}
          </span>
        </span>
        <button type="button" className="link" onClick={onChange}>
          Cambiar cliente
        </button>
      </div>
      <p className="membership-current">
        <MembershipBadge lastDay={client.vence} />
        <span>
          {client.plan ? (
            <>
              Plan {PLAN_LABELS[client.plan].toLowerCase()} · {status.kind === 'vencida' ? 'venció el' : 'puede entrenar hasta el'}{' '}
              <strong>{client.vence && formatLongDate(client.vence)}</strong>
            </>
          ) : (
            'Sin plan'
          )}
        </span>
      </p>
      {context?.request && (
        <div className="notice notice-actions">
          <span>
            <strong className="block">Avisó por la app que venía a pagar ({formatShortDate(todayInChile(new Date(context.request.creadaEn)))})</strong>
            Plan {PLAN_LABELS[context.request.plan].toLowerCase()}, {RENEWAL_CHANNEL_LABELS[context.request.medio].toLowerCase()}
            {context.request.slots.length > 0 && ` + personal trainer (${describeSlots(context.request.slots)})`}.
          </span>
          <button type="button" className="button" onClick={onUseRequest}>
            Cargar lo que pidió
          </button>
        </div>
      )}
    </div>
  );
}

interface CompanionLineProps {
  companion: NonNullable<ClientContext['companion']>;
  trainerId: string;
  slots: WeeklySlot[];
  onChange: (trainerId: string, slots: WeeklySlot[]) => void;
}

/** Personal trainer: un mes desde que termina el actual, con un horario por día entre los libres. */
function CompanionLine({ companion, trainerId, slots, onChange }: CompanionLineProps) {
  const trainer = companion.trainers.find((candidate) => candidate.id === trainerId);
  const pick = (slot: WeeklySlot) => {
    const sameDay = slots.find((current) => current.day === slot.day);
    const others = slots.filter((current) => current.day !== slot.day);
    onChange(trainerId, sameDay && sameSlot(sameDay, slot) ? others : [...others, slot]);
  };

  return (
    <div className="pos-companion">
      <label className="field">
        <span>
          Personal trainer · {formatShortDate(companion.start)} al {formatShortDate(companion.end)}
        </span>
        <select value={trainerId} onChange={(event) => onChange(event.target.value, [])}>
          <option value="" disabled>
            Elige al trainer
          </option>
          {companion.trainers.map((candidate) => {
            const free = candidate.slots.filter((slot) => !slot.taken).length;
            return (
              <option key={candidate.id} value={candidate.id} disabled={free === 0}>
                {candidate.name} · {free === 0 ? 'sin horarios libres' : `${free} horarios libres`}
              </option>
            );
          })}
        </select>
      </label>
      {trainer && (
        <div className="slot-days">
          {WEEKDAYS.filter((day) => trainer.slots.some((slot) => slot.day === day)).map((day) => (
            <div key={day} className="slot-day">
              <span className="muted small slot-day-name">{WEEKDAY_LABELS[day]}</span>
              <div className="chips">
                {trainer.slots
                  .filter((slot) => slot.day === day)
                  .map((slot) => {
                    const on = slots.some((current) => sameSlot(current, slot));
                    return (
                      <button
                        key={slot.hour}
                        type="button"
                        className={on ? 'chip is-on' : 'chip'}
                        aria-pressed={on}
                        disabled={slot.taken}
                        title={slot.taken ? 'Lo tomó otro alumno' : undefined}
                        onClick={() => pick(slot)}
                      >
                        {slot.taken ? <s>{formatHour(slot.hour)}</s> : formatHour(slot.hour)}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          {slots.length === 0 && <p className="muted small">Elige al menos un horario (uno por día, se repite cada semana).</p>}
        </div>
      )}
    </div>
  );
}

function PaymentRows({ payments, total, onChange }: { payments: SalePayment[]; total: number; onChange: (payments: SalePayment[]) => void }) {
  const update = (index: number, payment: SalePayment) => onChange(payments.map((item, position) => (position === index ? payment : item)));
  const remaining = total - payments.reduce((sum, payment) => sum + payment.monto, 0);

  return (
    <div className="pos-payments">
      {payments.map((payment, index) => (
        <div key={index} className="pos-payment">
          <div className="segmented">
            {MANUAL_PAYMENT_METHODS.map((method) => (
              <button
                key={method}
                type="button"
                className={payment.forma === method ? 'is-on' : ''}
                onClick={() => update(index, { forma: method, monto: payment.monto })}
              >
                {PAYMENT_METHOD_LABELS[method]}
              </button>
            ))}
          </div>
          {payments.length > 1 && (
            <label className="field">
              <span>Monto</span>
              <input type="number" min={1} step={1} value={payment.monto} onChange={(event) => update(index, { ...payment, monto: Number(event.target.value) })} />
            </label>
          )}
          {payment.forma === 'efectivo' && (
            <label className="field">
              <span>Recibido</span>
              <input
                type="number"
                min={payment.monto}
                step={1}
                value={payment.recibido ?? ''}
                placeholder={String(payment.monto)}
                onChange={(event) => update(index, { ...payment, recibido: event.target.value === '' ? undefined : Number(event.target.value) })}
              />
              {payment.recibido !== undefined && payment.recibido >= payment.monto && (
                <strong className="accent pos-change">Vuelto {money.format(payment.recibido - payment.monto)}</strong>
              )}
              {payment.recibido !== undefined && payment.recibido < payment.monto && <small className="error">No alcanza.</small>}
            </label>
          )}
          {(payment.forma === 'debito' || payment.forma === 'credito') && (
            <label className="field">
              <span>N° de voucher</span>
              <input value={payment.voucher ?? ''} onChange={(event) => update(index, { ...payment, voucher: event.target.value })} placeholder="Opcional" />
            </label>
          )}
          {payments.length > 1 && (
            <button type="button" className="link" onClick={() => onChange(payments.filter((_, position) => position !== index))}>
              Quitar
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        className="link"
        disabled={total <= 0}
        onClick={() => onChange([...payments, { forma: 'debito', monto: Math.max(remaining, 0) }])}
      >
        Dividir el pago (parte en efectivo, parte con tarjeta…)
      </button>
    </div>
  );
}
