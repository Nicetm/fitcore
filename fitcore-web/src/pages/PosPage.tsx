import { describeSlots, formatHour, sameSlot, type WeeklySlot } from '@fitcore/shared/companionship';
import {
  formatLongDate,
  formatShortDate,
  membershipStatus,
  PLAN_LABELS,
  planLastDay,
  renewalStart,
  RENEWAL_NOTICE_DAYS,
  todayInChile,
  type MembershipPlan,
} from '@fitcore/shared/membership';
import { MANUAL_PAYMENT_METHODS, money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { WEEKDAY_LABELS, WEEKDAYS } from '@fitcore/shared/plan';
import { formatRut, normalizeRut } from '@fitcore/shared/rut';
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Icon, type IconName } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { OpenShiftCard, ShiftBar } from '../components/ShiftBar';
import { StatusMessage } from '../components/StatusMessage';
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
const METHOD_ICONS: Record<PaymentMethod, IconName> = { efectivo: 'cash', debito: 'card', credito: 'card', transferencia: 'bank', en_linea: 'card' };
/** Billetes con que se suele pagar: se ofrecen los que alcanzan para el total. */
const BILLS = [1000, 2000, 5000, 10000, 20000];

function matches(client: ClientRow, query: string): boolean {
  const rut = normalizeRut(query);
  if (rut) return client.rut === rut;
  const text = query.toLowerCase();
  return client.nombre.toLowerCase().includes(text) || client.rut.replace('-', '').startsWith(text.replace(/[.-]/g, ''));
}

/** Montos rápidos para «paga con»: el justo y los billetes o redondeos que alcanzan. */
function cashOptions(total: number): number[] {
  const options = new Set<number>([total]);
  for (const step of BILLS) options.add(Math.ceil(total / step) * step);
  return [...options].filter((amount) => amount >= total).sort((a, b) => a - b).slice(0, 4);
}

interface Done {
  sale: number;
  client?: ClientRow;
  total: number;
  change: number;
  lastDay: string | null;
}

interface Catalog {
  clients: ClientRow[];
  products: Product[];
  transfer?: TransferAccount;
}

/** Punto de venta del mesón: a la izquierda lo que se vende, a la derecha la venta y el cobro. */
export function PosPage() {
  const profile = useProfile();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const { reload: reloadNotices } = useNotices();
  const [shift, setShift] = useState<{ shift?: Shift; sales: Sale[]; movements: CashMovement[] }>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [done, setDone] = useState<Done>();

  const reloadShift = useCallback(() => {
    loadShift().then(setShift, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);
  const reloadCatalog = useCallback(() => {
    loadCatalog().then(setCatalog, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  useEffect(reloadShift, [reloadShift]);
  useEffect(reloadCatalog, [reloadCatalog]);

  if (!shift || !catalog) return <StatusMessage text="Cargando…" />;

  const clientId = searchParams.get('cliente');
  const client = catalog.clients.find((candidate) => candidate.id === clientId);
  const selectClient = (id: string | null) => {
    setDone(undefined);
    setSearchParams(id ? { cliente: id } : {});
  };

  return (
    <section>
      <PageHeader title="Caja" subtitle={`Atiende ${profile.nombre.split(' ')[0]}`} />
      {!shift.shift ? (
        <OpenShiftCard onOpened={reloadShift} />
      ) : (
        <>
          <ShiftBar shift={shift.shift} sales={shift.sales} movements={shift.movements} onChanged={reloadShift} />
          <SaleScreen
            key={`${clientId ?? 'sin-cliente'}-${done?.sale ?? 'nueva'}`}
            isAdmin={profile.rol === 'admin'}
            catalog={catalog}
            client={client}
            done={done}
            onSelectClient={selectClient}
            onSold={(result) => {
              setDone(result);
              reloadShift();
              reloadCatalog();
              reloadNotices();
            }}
            onNext={() => selectClient(null)}
          />
        </>
      )}
    </section>
  );
}

interface SaleScreenProps {
  isAdmin: boolean;
  catalog: Catalog;
  client?: ClientRow;
  done?: Done;
  onSelectClient: (id: string | null) => void;
  onSold: (done: Done) => void;
  onNext: () => void;
}

function SaleScreen({ isAdmin, catalog, client, done, onSelectClient, onSold, onNext }: SaleScreenProps) {
  const toast = useToast();
  const planPrices = usePlanPrices();
  const companionPrice = useCompanionPrice();
  const [context, setContext] = useState<ClientContext>();
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [method, setMethod] = useState<PaymentMethod>('efectivo');
  const [received, setReceived] = useState<number>();
  const [voucher, setVoucher] = useState('');
  const [receipt, setReceipt] = useState('');
  /** Segunda forma de pago, si el cliente paga con dos. */
  const [split, setSplit] = useState<{ method: PaymentMethod; amount: number }>();
  const [sending, setSending] = useState(false);

  // Lo que pidió por la app queda cargado en la venta: así no se pierde el trainer ni su horario.
  useEffect(() => {
    if (!client) return;
    loadClientContext(client.id).then((loaded) => {
      setContext(loaded);
      const request = loaded.request;
      if (!request) return;
      const next: SaleLine[] = [{ kind: 'plan', plan: request.plan, discount: 0 }];
      if (request.trainerId && request.slots.length > 0) next.push({ kind: 'acompanamiento', trainerId: request.trainerId, slots: request.slots, discount: 0 });
      setLines(next);
      if (request.medio === 'transferencia') setMethod('transferencia');
    }, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [client, toast]);

  const priceOf = (line: SaleLine): number => {
    switch (line.kind) {
      case 'plan':
        return planPrices[line.plan] ?? 0;
      case 'acompanamiento':
        return companionPrice ?? 0;
      case 'producto':
        return (catalog.products.find((product) => product.id === line.productId)?.precio ?? 0) * line.quantity;
    }
  };

  const total = lines.reduce((sum, line) => sum + priceOf(line) - line.discount, 0);
  const plan = lines.find((line): line is Extract<SaleLine, { kind: 'plan' }> => line.kind === 'plan');
  const companion = lines.find((line): line is Extract<SaleLine, { kind: 'acompanamiento' }> => line.kind === 'acompanamiento');
  const mainAmount = total - (split?.amount ?? 0);
  const change = method === 'efectivo' && received !== undefined ? received - mainAmount : 0;
  const companionReady = !companion || (companion.trainerId !== '' && companion.slots.length > 0);
  const canCharge =
    lines.length > 0 &&
    total > 0 &&
    mainAmount > 0 &&
    (!split || split.amount > 0) &&
    companionReady &&
    (method !== 'efectivo' || received === undefined || received >= mainAmount) &&
    !sending;

  const setPlan = (value: MembershipPlan) =>
    setLines((current) => (plan ? current.map((line) => (line.kind === 'plan' ? { ...line, plan: value } : line)) : [{ kind: 'plan', plan: value, discount: 0 }, ...current]));

  const addProduct = (product: Product) =>
    setLines((current) => {
      const existing = current.find((line) => line.kind === 'producto' && line.productId === product.id);
      if (!existing) return [...current, { kind: 'producto', productId: product.id, quantity: 1, discount: 0 }];
      return current.map((line) => (line === existing && line.kind === 'producto' ? { ...line, quantity: line.quantity + 1 } : line));
    });

  const updateLine = (index: number, line: SaleLine | null) =>
    setLines((current) => (line ? current.map((item, position) => (position === index ? line : item)) : current.filter((_, position) => position !== index)));

  const charge = async () => {
    const payments: SalePayment[] = [
      {
        forma: method,
        monto: mainAmount,
        recibido: method === 'efectivo' ? (received ?? mainAmount) : undefined,
        voucher: method === 'debito' || method === 'credito' ? voucher : undefined,
      },
      ...(split ? [{ forma: split.method, monto: split.amount }] : []),
    ];
    setSending(true);
    try {
      const result = await registerSale(client?.id ?? null, lines, payments, receipt);
      onSold({ sale: result.venta, client, total, change: Math.max(change, 0), lastDay: plan ? result.vence : null });
    } catch (caught) {
      toast.error(errorMessage(caught));
      if (client) loadClientContext(client.id).then(setContext, () => undefined);
    } finally {
      setSending(false);
    }
  };

  const status = client ? membershipStatus(client.vence) : undefined;
  const hasTimeLeft = status?.kind === 'vigente' && status.daysLeft > RENEWAL_NOTICE_DAYS;
  const start = client ? renewalStart(client.vence) : todayInChile();

  return (
    <div className="pos">
      <div className="pos-catalog">
        <section className="card pos-block">
          {client ? (
            <ClientCard client={client} context={context} onChange={() => onSelectClient(null)} />
          ) : (
            <ClientSearch clients={catalog.clients} onSelect={onSelectClient} />
          )}
        </section>

        <section className="card pos-block">
          <h2 className="pos-block-title">Plan</h2>
          {!client && <p className="muted small">Busca al cliente para renovar su plan.</p>}
          {client && hasTimeLeft && client.vence && (
            <p className="notice notice-warning">
              Ya tiene plan hasta el {formatLongDate(client.vence)}. Si renueva ahora, el nuevo plan parte el {formatLongDate(start)}.
            </p>
          )}
          <div className="tile-grid">
            {PLANS.map((value) => (
              <button
                key={value}
                type="button"
                className={plan?.plan === value ? 'tile is-on' : 'tile'}
                disabled={!client || planPrices[value] === undefined}
                aria-pressed={plan?.plan === value}
                onClick={() => (plan?.plan === value ? setLines((current) => current.filter((line) => line.kind !== 'plan')) : setPlan(value))}
              >
                <span className="tile-title">{PLAN_LABELS[value]}</span>
                <span className="tile-price">{money.format(planPrices[value] ?? 0)}</span>
                {client && <span className="muted small">hasta el {formatShortDate(planLastDay(value, start))}</span>}
              </button>
            ))}
          </div>
        </section>

        {client && context?.companion && companionPrice !== undefined && (
          <section className="card pos-block">
            <div className="pos-block-head">
              <h2 className="pos-block-title">Personal trainer</h2>
              {companion ? (
                <button type="button" className="link" onClick={() => setLines((current) => current.filter((line) => line.kind !== 'acompanamiento'))}>
                  Quitar
                </button>
              ) : (
                <button
                  type="button"
                  className="button secondary with-icon"
                  onClick={() => setLines((current) => [...current, { kind: 'acompanamiento', trainerId: '', slots: [], discount: 0 }])}
                >
                  <Icon name="plus" />
                  Agregar · {money.format(companionPrice)} al mes
                </button>
              )}
            </div>
            {companion && (
              <CompanionPicker
                companion={context.companion}
                trainerId={companion.trainerId}
                slots={companion.slots}
                onChange={(trainerId, slots) =>
                  setLines((current) => current.map((line) => (line.kind === 'acompanamiento' ? { ...line, trainerId, slots } : line)))
                }
              />
            )}
          </section>
        )}

        <section className="card pos-block">
          <h2 className="pos-block-title">Productos y pases</h2>
          <ProductPicker products={catalog.products} lines={lines} onAdd={addProduct} />
        </section>
      </div>

      <aside className="card pos-ticket">
        {done ? (
          <SaleDone done={done} onNext={onNext} />
        ) : (
          <>
            <h2 className="pos-block-title">Venta {client ? `a ${client.nombre.split(' ')[0]}` : 'sin cliente'}</h2>
            {lines.length === 0 ? (
              <p className="muted ticket-empty">Toca un plan o un producto para agregarlo.</p>
            ) : (
              <ul className="ticket-lines">
                {lines.map((line, index) => (
                  <TicketLine
                    key={`${line.kind}-${line.kind === 'producto' ? line.productId : index}`}
                    line={line}
                    price={priceOf(line)}
                    isAdmin={isAdmin}
                    products={catalog.products}
                    companion={context?.companion}
                    start={start}
                    onChange={(next) => updateLine(index, next)}
                  />
                ))}
              </ul>
            )}

            <p className="ticket-total">
              <span>Total</span>
              <strong>{money.format(total)}</strong>
            </p>

            <div className="method-grid" role="group" aria-label="Forma de pago">
              {MANUAL_PAYMENT_METHODS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={method === value ? 'method is-on' : 'method'}
                  aria-pressed={method === value}
                  onClick={() => {
                    setMethod(value);
                    setReceived(undefined);
                  }}
                >
                  <Icon name={METHOD_ICONS[value]} size={20} />
                  {PAYMENT_METHOD_LABELS[value]}
                </button>
              ))}
            </div>

            {method === 'efectivo' && mainAmount > 0 && (
              <div className="cash">
                <span className="muted small">¿Con cuánto paga?</span>
                <div className="chips">
                  {cashOptions(mainAmount).map((amount) => (
                    <button key={amount} type="button" className={received === amount ? 'chip is-on' : 'chip'} onClick={() => setReceived(amount)}>
                      {amount === mainAmount ? 'Justo' : money.format(amount)}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={mainAmount}
                  step={100}
                  placeholder="Otro monto"
                  value={received !== undefined && !cashOptions(mainAmount).includes(received) ? received : ''}
                  onChange={(event) => setReceived(event.target.value === '' ? undefined : Number(event.target.value))}
                  aria-label="Con cuánto paga"
                />
                {received !== undefined && received < mainAmount && <p className="error">No alcanza: faltan {money.format(mainAmount - received)}.</p>}
                {change > 0 && (
                  <p className="change">
                    <span>Vuelto</span>
                    <strong>{money.format(change)}</strong>
                  </p>
                )}
              </div>
            )}
            {(method === 'debito' || method === 'credito') && (
              <label className="field">
                <span>N° de voucher (opcional)</span>
                <input value={voucher} onChange={(event) => setVoucher(event.target.value)} inputMode="numeric" />
              </label>
            )}
            {method === 'transferencia' && catalog.transfer && (
              <p className="notice small">
                {catalog.transfer.banco} · {catalog.transfer.tipo_cuenta} {catalog.transfer.numero_cuenta} · {catalog.transfer.titular} (
                {formatRut(catalog.transfer.rut_titular)}). Cobra cuando veas la plata en la cuenta.
              </p>
            )}

            {split ? (
              <div className="split">
                <span className="muted small">Y el resto con</span>
                <select value={split.method} onChange={(event) => setSplit({ ...split, method: event.target.value as PaymentMethod })} aria-label="Segunda forma de pago">
                  {MANUAL_PAYMENT_METHODS.filter((value) => value !== method).map((value) => (
                    <option key={value} value={value}>
                      {PAYMENT_METHOD_LABELS[value]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={total - 1}
                  value={split.amount || ''}
                  onChange={(event) => setSplit({ ...split, amount: Number(event.target.value) })}
                  aria-label="Monto con la segunda forma"
                  placeholder="Monto"
                />
                <button type="button" className="link" onClick={() => setSplit(undefined)}>
                  Quitar
                </button>
              </div>
            ) : (
              total > 0 && (
                <button type="button" className="link-muted" onClick={() => setSplit({ method: method === 'efectivo' ? 'debito' : 'efectivo', amount: 0 })}>
                  Paga con dos formas
                </button>
              )
            )}

            {(method === 'efectivo' || method === 'transferencia') && (
              <label className="field receipt">
                <span>N° de boleta (si la emitiste)</span>
                <input value={receipt} onChange={(event) => setReceipt(event.target.value)} inputMode="numeric" />
              </label>
            )}

            <button type="button" className="button charge" disabled={!canCharge} onClick={() => void charge()}>
              {sending ? 'Cobrando…' : `Cobrar ${money.format(total)}`}
            </button>
            {companion && !companionReady && <p className="muted small">Falta elegir al trainer y su horario.</p>}
          </>
        )}
      </aside>
    </div>
  );
}

function ClientSearch({ clients, onSelect }: { clients: ClientRow[]; onSelect: (id: string | null) => void }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => (query.trim() === '' ? [] : clients.filter((client) => matches(client, query.trim())).slice(0, MAX_RESULTS)), [clients, query]);

  return (
    <div className="pos-search">
      <label className="search-field">
        <Icon name="search" />
        <input placeholder="Busca al cliente por RUT o nombre" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus aria-label="Buscar cliente" />
      </label>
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
      {query.trim() === '' && <p className="muted small">Sin cliente solo se venden productos y pases.</p>}
    </div>
  );
}

function ClientCard({ client, context, onChange }: { client: ClientRow; context?: ClientContext; onChange: () => void }) {
  const status = membershipStatus(client.vence);
  return (
    <div className="pos-client">
      <div className="pos-client-head">
        <span className="avatar" aria-hidden="true">
          <Icon name="user" />
        </span>
        <span className="pos-client-name">
          <strong>{client.nombre}</strong>
          <span className="muted small">
            {formatRut(client.rut)} · trainer {client.trainer_nombre ?? 'sin asignar'}
          </span>
        </span>
        <button type="button" className="link" onClick={onChange}>
          Cambiar
        </button>
      </div>
      <p className="membership-current">
        <MembershipBadge lastDay={client.vence} />
        <span>
          {client.plan && client.vence ? (
            <>
              Plan {PLAN_LABELS[client.plan].toLowerCase()} · {status.kind === 'vencida' ? 'venció el' : 'puede entrenar hasta el'} <strong>{formatLongDate(client.vence)}</strong>
            </>
          ) : (
            'Sin plan'
          )}
        </span>
      </p>
      {context?.request && (
        <p className="notice">
          <strong className="block">
            Avisó por la app ({formatShortDate(todayInChile(new Date(context.request.creadaEn)))}) que {context.request.medio === 'transferencia' ? 'transfirió' : 'viene a pagar'}
          </strong>
          Plan {PLAN_LABELS[context.request.plan].toLowerCase()}
          {context.request.slots.length > 0 && ` + personal trainer (${describeSlots(context.request.slots)})`}. Ya está cargado en la venta.
        </p>
      )}
    </div>
  );
}

interface TicketLineProps {
  line: SaleLine;
  price: number;
  isAdmin: boolean;
  products: Product[];
  companion?: ClientContext['companion'];
  start: string;
  onChange: (line: SaleLine | null) => void;
}

function TicketLine({ line, price, isAdmin, products, companion, start, onChange }: TicketLineProps) {
  const [discounting, setDiscounting] = useState(line.discount > 0);
  const title =
    line.kind === 'plan'
      ? `Plan ${PLAN_LABELS[line.plan].toLowerCase()}`
      : line.kind === 'acompanamiento'
        ? `Personal trainer${companion?.trainers.find((trainer) => trainer.id === line.trainerId) ? ` · ${companion.trainers.find((trainer) => trainer.id === line.trainerId)?.name}` : ''}`
        : (products.find((product) => product.id === line.productId)?.nombre ?? 'Producto');
  const detail =
    line.kind === 'plan'
      ? `${formatShortDate(start)} al ${formatShortDate(planLastDay(line.plan, start))}`
      : line.kind === 'acompanamiento'
        ? line.slots.length > 0
          ? describeSlots(line.slots)
          : 'Elige trainer y horario'
        : undefined;

  return (
    <li className="ticket-line">
      <div className="ticket-line-main">
        <strong>{title}</strong>
        {detail && <span className="muted small">{detail}</span>}
        {line.kind === 'producto' && (
          <span className="stepper">
            <IconButton icon="minus" label="Uno menos" disabled={line.quantity <= 1} onClick={() => onChange({ ...line, quantity: line.quantity - 1 })} />
            <span>{line.quantity}</span>
            <IconButton icon="plus" label="Uno más" onClick={() => onChange({ ...line, quantity: line.quantity + 1 })} />
          </span>
        )}
        {isAdmin &&
          (discounting ? (
            <label className="discount">
              <span className="muted small">Descuento</span>
              <input type="number" min={0} max={price} step={100} value={line.discount || ''} onChange={(event) => onChange({ ...line, discount: Math.min(price, Math.max(0, Number(event.target.value))) })} autoFocus />
            </label>
          ) : (
            <button type="button" className="link-muted" onClick={() => setDiscounting(true)}>
              Descuento
            </button>
          ))}
      </div>
      <div className="ticket-line-side">
        <strong>{money.format(price - line.discount)}</strong>
        {line.discount > 0 && <s className="muted small">{money.format(price)}</s>}
        <IconButton icon="close" label="Quitar de la venta" onClick={() => onChange(null)} />
      </div>
    </li>
  );
}

interface CompanionPickerProps {
  companion: NonNullable<ClientContext['companion']>;
  trainerId: string;
  slots: WeeklySlot[];
  onChange: (trainerId: string, slots: WeeklySlot[]) => void;
}

/** Trainer y un horario por día (se repite cada semana), entre los que nadie tomó. */
function CompanionPicker({ companion, trainerId, slots, onChange }: CompanionPickerProps) {
  const trainer = companion.trainers.find((candidate) => candidate.id === trainerId);
  const pick = (slot: WeeklySlot) => {
    const sameDay = slots.find((current) => current.day === slot.day);
    const others = slots.filter((current) => current.day !== slot.day);
    onChange(trainerId, sameDay && sameSlot(sameDay, slot) ? others : [...others, slot]);
  };

  return (
    <div className="pos-companion">
      <p className="muted small">
        Un mes: del {formatShortDate(companion.start)} al {formatShortDate(companion.end)}.
      </p>
      <div className="chips">
        {companion.trainers.map((candidate) => {
          const free = candidate.slots.filter((slot) => !slot.taken).length;
          return (
            <button
              key={candidate.id}
              type="button"
              className={candidate.id === trainerId ? 'chip is-on' : 'chip'}
              disabled={free === 0}
              title={free === 0 ? 'Sin horarios libres' : `${free} horarios libres`}
              onClick={() => onChange(candidate.id, [])}
            >
              {candidate.name}
            </button>
          );
        })}
      </div>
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
        </div>
      )}
    </div>
  );
}

/**
 * Productos en tarjetas. El buscador sirve para el lector de código de barras: el lector escribe el
 * código y presiona Enter, y el producto se agrega solo.
 */
function ProductPicker({ products, lines, onAdd }: { products: Product[]; lines: SaleLine[]; onAdd: (product: Product) => void }) {
  const [query, setQuery] = useState('');
  const text = query.trim().toLowerCase();
  const visible = text === '' ? products : products.filter((product) => product.nombre.toLowerCase().includes(text) || product.codigo === query.trim());
  const inSale = (product: Product) => lines.find((line) => line.kind === 'producto' && line.productId === product.id);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const byCode = products.find((product) => product.codigo === query.trim());
    const match = byCode ?? (visible.length === 1 ? visible[0] : undefined);
    if (match && match.stock !== 0) {
      onAdd(match);
      setQuery('');
    }
  };

  return (
    <>
      <label className="search-field">
        <Icon name="search" />
        <input placeholder="Escanea el código o busca un producto" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={onKeyDown} aria-label="Buscar producto" />
      </label>
      <div className="tile-grid products">
        {visible.map((product) => {
          const line = inSale(product);
          return (
            <button key={product.id} type="button" className={line ? 'tile is-on' : 'tile'} disabled={product.stock === 0} onClick={() => onAdd(product)}>
              {line && line.kind === 'producto' && <span className="tile-count">{line.quantity}</span>}
              <span className="tile-title">{product.nombre}</span>
              <span className="tile-price">{money.format(product.precio)}</span>
              {product.stock !== null && <span className="muted small">{product.stock === 0 ? 'Agotado' : `Quedan ${product.stock}`}</span>}
            </button>
          );
        })}
        {visible.length === 0 && <p className="muted small">No hay productos con «{query.trim()}».</p>}
      </div>
    </>
  );
}

function SaleDone({ done, onNext }: { done: Done; onNext: () => void }) {
  return (
    <div className="sale-done">
      <span className="sale-done-icon" aria-hidden="true">
        <Icon name="check" size={28} />
      </span>
      <h2>Venta registrada</h2>
      {done.change > 0 ? (
        <p className="change big">
          <span>Vuelto</span>
          <strong>{money.format(done.change)}</strong>
        </p>
      ) : (
        <p className="muted">Total {money.format(done.total)}</p>
      )}
      {done.client && done.lastDay && (
        <p>
          {done.client.nombre.split(' ')[0]} puede entrenar hasta el <strong>{formatLongDate(done.lastDay)}</strong>.
        </p>
      )}
      <button type="button" className="button charge with-icon" onClick={onNext}>
        <Icon name="plus" />
        Nueva venta
      </button>
    </div>
  );
}
