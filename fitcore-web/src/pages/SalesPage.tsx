import { formatLongDate, todayInChile } from '@fitcore/shared/membership';
import { money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { DataTable } from '../components/DataTable';
import { Dialog } from '../components/Dialog';
import { IconButton } from '../components/IconButton';
import { PageHeader } from '../components/PageHeader';
import { SALE_SELECT, timeOnDay } from '../lib/pos';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Sale } from '../lib/types';

const time = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit' });
const DAY_MS = 86_400_000;
/** Siempre en el mismo orden, también las que suman cero, para comparar un día con otro. */
const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[];

interface ShiftRow {
  id: number;
  abierto_por: string;
  cerrado_por: string | null;
  abierto_en: string;
  cerrado_en: string | null;
  fondo_inicial: number;
  efectivo_esperado: number | null;
  efectivo_contado: number | null;
  notas: string | null;
}

/** Contado menos esperado; `null` mientras la caja no se cierra. */
function cashDifference(shift: ShiftRow): number | null {
  return shift.efectivo_contado === null || shift.efectivo_esperado === null ? null : shift.efectivo_contado - shift.efectivo_esperado;
}

function DifferenceBadge({ difference }: { difference: number | null }) {
  if (difference === null) return '—';
  if (difference === 0) return <span className="badge ok">Cuadra</span>;
  return (
    <span className="badge danger">
      {difference > 0 ? '+' : '−'}
      {money.format(Math.abs(difference))}
    </span>
  );
}

/** Códigos de voucher de los pagos con tarjeta, en el orden en que se pagó; `null` si no hay. */
function vouchers(sale: Sale): string | null {
  const codes = sale.venta_pagos.flatMap((payment) => (payment.voucher ? [payment.voucher] : []));
  return codes.length > 0 ? codes.join(' · ') : null;
}

interface DayData {
  sales: Sale[];
  shifts: ShiftRow[];
  names: Map<string, string>;
}

/** Ventas y turnos de un día en Chile. Se pide un margen de un día a cada lado y se filtra por fecha local. */
async function loadDay(day: string): Promise<DayData> {
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString();
  const to = new Date(Date.parse(`${day}T00:00:00Z`) + 2 * DAY_MS).toISOString();
  const [sales, shifts, people] = await Promise.all([
    supabase.from('ventas').select(SALE_SELECT).gte('creada_en', from).lt('creada_en', to).order('creada_en', { ascending: false }).returns<Sale[]>(),
    /** Los turnos que estuvieron abiertos ese día, también el que se abrió antes y sigue abierto o cerró después. */
    supabase
      .from('turnos_caja')
      .select('id, abierto_por, cerrado_por, abierto_en, cerrado_en, fondo_inicial, efectivo_esperado, efectivo_contado, notas')
      .lt('abierto_en', to)
      .or(`cerrado_en.is.null,cerrado_en.gte."${from}"`)
      .order('abierto_en')
      .returns<ShiftRow[]>(),
    supabase.from('perfiles').select('id, nombre').returns<{ id: string; nombre: string }[]>(),
  ]);
  const failed = sales.error ?? shifts.error ?? people.error;
  if (failed) throw failed;
  const onDay = (timestamp: string) => todayInChile(new Date(timestamp)) === day;
  return {
    sales: (sales.data ?? []).filter((sale) => onDay(sale.creada_en)),
    shifts: (shifts.data ?? []).filter(
      (shift) => todayInChile(new Date(shift.abierto_en)) <= day && (shift.cerrado_en === null || todayInChile(new Date(shift.cerrado_en)) >= day),
    ),
    names: new Map((people.data ?? []).map((person) => [person.id, person.nombre])),
  };
}

/** Admin: lo vendido cada día, los cuadres de caja y la anulación de ventas mal registradas. */
export function SalesPage() {
  const toast = useToast();
  const [day, setDay] = useState(todayInChile());
  const [data, setData] = useState<DayData>();
  const [cancelling, setCancelling] = useState<Sale>();

  const reload = useCallback(() => {
    loadDay(day).then(setData, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [day, toast]);

  useEffect(reload, [reload]);

  const totals = useMemo(() => {
    const valid = (data?.sales ?? []).filter((sale) => sale.anulada_en === null);
    const byMethod = new Map<PaymentMethod, number>();
    for (const payment of valid.flatMap((sale) => sale.venta_pagos)) byMethod.set(payment.forma, (byMethod.get(payment.forma) ?? 0) + payment.monto);
    return { total: valid.reduce((sum, sale) => sum + sale.total, 0), count: valid.length, byMethod };
  }, [data]);

  if (!data) return <p className="muted">Cargando…</p>;
  const name = (id: string | null) => (id ? (data.names.get(id) ?? '—') : '—');
  const attendedBy = (sale: Sale) => (sale.canal === 'en_linea' ? 'App' : sale.turno_id === null ? `${name(sale.cajero)} (sin caja)` : name(sale.cajero));

  return (
    <section>
      <PageHeader
        title="Ventas"
        subtitle={formatLongDate(day)}
        actions={<input type="date" value={day} max={todayInChile()} onChange={(event) => event.target.value && setDay(event.target.value)} aria-label="Día" />}
      />

      <div className="stat-row">
        <div className="stat">
          <span className="muted small">Vendido</span>
          <strong className="stat-value">{money.format(totals.total)}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Ventas</span>
          <strong className="stat-value">{totals.count}</strong>
        </div>
        {PAYMENT_METHODS.map((method) => (
          <div key={method} className="stat">
            <span className="muted small">{PAYMENT_METHOD_LABELS[method]}</span>
            <strong className="stat-value">{money.format(totals.byMethod.get(method) ?? 0)}</strong>
          </div>
        ))}
      </div>

      <h2 className="section-heading">Cuadres de caja</h2>
      {data.shifts.length === 0 ? (
        <p className="muted">No hubo caja abierta este día.</p>
      ) : (
        <div className="card table-card">
          <DataTable
            rows={data.shifts}
            rowKey={(shift) => shift.id}
            initialSort={{ column: 'horario', direction: 'asc' }}
            columns={[
              { key: 'abrio', header: 'Abrió', sortValue: (shift) => name(shift.abierto_por), render: (shift) => name(shift.abierto_por) },
              {
                key: 'cerro',
                header: 'Cerró',
                sortValue: (shift) => (shift.cerrado_por ? name(shift.cerrado_por) : null),
                render: (shift) => (shift.cerrado_por ? name(shift.cerrado_por) : <span className="badge ok">Abierta</span>),
              },
              {
                key: 'horario',
                header: 'Horario',
                sortValue: (shift) => shift.abierto_en,
                render: (shift) => `${timeOnDay(shift.abierto_en, day)} – ${shift.cerrado_en ? timeOnDay(shift.cerrado_en, day) : 'sigue abierta'}`,
              },
              { key: 'fondo', header: 'Efectivo inicial', sortValue: (shift) => shift.fondo_inicial, render: (shift) => money.format(shift.fondo_inicial) },
              {
                key: 'esperado',
                header: 'Efectivo esperado',
                sortValue: (shift) => shift.efectivo_esperado,
                render: (shift) => (shift.efectivo_esperado === null ? '—' : money.format(shift.efectivo_esperado)),
              },
              {
                key: 'contado',
                header: 'Contado',
                sortValue: (shift) => shift.efectivo_contado,
                render: (shift) => (shift.efectivo_contado === null ? '—' : money.format(shift.efectivo_contado)),
              },
              { key: 'diferencia', header: 'Diferencia', sortValue: cashDifference, render: (shift) => <DifferenceBadge difference={cashDifference(shift)} /> },
              { key: 'notas', header: 'Notas', className: 'muted small', render: (shift) => shift.notas ?? '' },
            ]}
          />
        </div>
      )}

      <h2 className="section-heading">Ventas</h2>
      {data.sales.length === 0 ? (
        <p className="muted">Sin ventas este día.</p>
      ) : (
        <div className="card table-card">
          <DataTable
            rows={data.sales}
            rowKey={(sale) => sale.id}
            initialSort={{ column: 'hora', direction: 'desc' }}
            rowClassName={(sale) => (sale.anulada_en ? 'is-cancelled' : undefined)}
            columns={[
              { key: 'hora', header: 'Hora', sortValue: (sale) => sale.creada_en, render: (sale) => time.format(new Date(sale.creada_en)) },
              {
                key: 'cliente',
                header: 'Cliente',
                sortValue: (sale) => (sale.cliente_id ? name(sale.cliente_id) : null),
                render: (sale) =>
                  sale.cliente_id ? <Link to={`/clientes/${sale.cliente_id}`}>{name(sale.cliente_id)}</Link> : <span className="muted">Sin cliente</span>,
              },
              {
                key: 'detalle',
                header: 'Detalle',
                render: (sale) => (
                  <>
                    {sale.venta_items.map((item, index) => (
                      <span key={index} className="block small">
                        {item.cantidad > 1 ? `${item.cantidad} × ` : ''}
                        {item.descripcion}
                        {item.descuento > 0 && <span className="muted"> · descuento {money.format(item.descuento)}</span>}
                      </span>
                    ))}
                    {sale.anulada_en && <span className="block small error">Anulada: {sale.motivo_anulacion}</span>}
                  </>
                ),
              },
              {
                key: 'pago',
                header: 'Pago',
                className: 'small',
                sortValue: (sale) => sale.venta_pagos.map((payment) => PAYMENT_METHOD_LABELS[payment.forma]).join(' + '),
                render: (sale) =>
                  sale.venta_pagos.map((payment, index) => (
                    <span key={index} className="block">
                      {PAYMENT_METHOD_LABELS[payment.forma]} {sale.venta_pagos.length > 1 && money.format(payment.monto)}
                    </span>
                  )),
              },
              { key: 'voucher', header: 'Voucher', className: 'small', sortValue: vouchers, render: (sale) => vouchers(sale) ?? '—' },
              { key: 'boleta', header: 'Boleta', className: 'small', sortValue: (sale) => sale.boleta, render: (sale) => sale.boleta ?? '—' },
              { key: 'atendio', header: 'Atendió', className: 'small', sortValue: attendedBy, render: attendedBy },
              { key: 'total', header: 'Total', sortValue: (sale) => sale.total, render: (sale) => <strong>{money.format(sale.total)}</strong> },
              {
                key: 'acciones',
                header: '',
                className: 'actions-cell',
                render: (sale) =>
                  !sale.anulada_en && sale.canal === 'caja' && <IconButton icon="close" label="Anular venta" danger onClick={() => setCancelling(sale)} />,
              },
            ]}
          />
        </div>
      )}

      {cancelling && (
        <CancelSaleDialog
          sale={cancelling}
          onClose={() => setCancelling(undefined)}
          onDone={() => {
            setCancelling(undefined);
            reload();
          }}
        />
      )}
    </section>
  );
}

function CancelSaleDialog({ sale, onClose, onDone }: { sale: Sale; onClose: () => void; onDone: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('anular_venta', { p_venta: sale.id, p_motivo: motivo });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Venta anulada.');
    onDone();
  };

  return (
    <Dialog
      title={`Anular venta #${sale.id}`}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="cancel-sale" className="button danger" disabled={saving}>
            {saving ? 'Anulando…' : `Anular ${money.format(sale.total)}`}
          </button>
        </>
      }
    >
      <form id="cancel-sale" className="form-card" onSubmit={(event) => void submit(event)}>
        <p>
          Se deshace lo vendido: el plan y el acompañamiento dejan de valer y los productos vuelven al stock. Si fue en efectivo, devuelve la plata al
          cliente. Para corregir un error, anula y registra la venta de nuevo en la caja.
        </p>
        <label className="field">
          <span>Motivo</span>
          <input value={motivo} onChange={(event) => setMotivo(event.target.value)} placeholder="Se registró el plan equivocado" required autoFocus />
        </label>
      </form>
    </Dialog>
  );
}
