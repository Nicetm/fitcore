import { PLAN_LABELS, type MembershipPlan } from '@fitcore/shared/membership';
import { money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { PaymentSettings } from '../components/PaymentSettings';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';

const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[];
const monthName = new Intl.DateTimeFormat('es-CL', { month: 'long', timeZone: 'UTC' });
const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];

interface Payment {
  plan: MembershipPlan | 'acompanamiento';
  monto: number;
  /** «AAAA-MM-DD» del inicio del período pagado. */
  fecha: string;
  /** Solo membresías; `null` si se registró antes de guardar la forma de pago. */
  formaPago: PaymentMethod | null;
}

interface MonthRow {
  month: number;
  byPlan: Record<MembershipPlan, number>;
  companionship: number;
  count: number;
  total: number;
}

function emptyMonth(month: number): MonthRow {
  return { month, byPlan: { mensual: 0, semestral: 0, anual: 0 }, companionship: 0, count: 0, total: 0 };
}

/**
 * Ingresos del gimnasio por mes (solo administradores): membresías por plan y acompañamientos pagados,
 * según el mes en que parte cada período pagado.
 */
export function FinancePage() {
  const toast = useToast();
  const [payments, setPayments] = useState<Payment[]>();
  const [year, setYear] = useState(new Date().getFullYear());

  useEffect(() => {
    Promise.all([
      supabase
        .from('membresias')
        .select('plan, monto, inicio, forma_pago')
        .returns<{ plan: MembershipPlan; monto: number; inicio: string; forma_pago: PaymentMethod | null }[]>(),
      supabase.from('acompanamientos').select('monto, inicio').eq('tipo', 'pagado').returns<{ monto: number | null; inicio: string }[]>(),
    ]).then(([memberships, companionships]) => {
      const failed = memberships.error ?? companionships.error;
      if (failed) {
        toast.error(errorMessage(failed));
        return;
      }
      setPayments([
        ...(memberships.data ?? []).map((row) => ({ plan: row.plan, monto: row.monto, fecha: row.inicio, formaPago: row.forma_pago })),
        ...(companionships.data ?? []).map((row) => ({ plan: 'acompanamiento' as const, monto: row.monto ?? 0, fecha: row.inicio, formaPago: null })),
      ]);
    });
  }, [toast]);

  const years = useMemo(() => {
    const found = new Set((payments ?? []).map((payment) => Number(payment.fecha.slice(0, 4))));
    found.add(new Date().getFullYear());
    return [...found].sort((a, b) => b - a);
  }, [payments]);

  const months = useMemo(() => {
    const rows = Array.from({ length: 12 }, (_, index) => emptyMonth(index));
    for (const payment of payments ?? []) {
      if (Number(payment.fecha.slice(0, 4)) !== year) continue;
      const row = rows[Number(payment.fecha.slice(5, 7)) - 1];
      if (payment.plan === 'acompanamiento') row.companionship += payment.monto;
      else row.byPlan[payment.plan] += payment.monto;
      row.count += 1;
      row.total += payment.monto;
    }
    return rows;
  }, [payments, year]);

  /** Membresías del año por forma de pago (los acompañamientos no la registran). */
  const byMethod = useMemo(() => {
    const totals = new Map<PaymentMethod, number>();
    for (const payment of payments ?? []) {
      if (payment.formaPago === null || Number(payment.fecha.slice(0, 4)) !== year) continue;
      totals.set(payment.formaPago, (totals.get(payment.formaPago) ?? 0) + payment.monto);
    }
    return totals;
  }, [payments, year]);

  if (!payments) return <p className="muted">Cargando…</p>;

  const total = months.reduce((sum, row) => sum + row.total, 0);
  const count = months.reduce((sum, row) => sum + row.count, 0);
  const activeMonths = months.filter((row) => row.total > 0).length;

  return (
    <section>
      <PageHeader
        title="Ingresos"
        subtitle="Membresías y acompañamientos pagados, según el mes en que parte cada período."
        actions={
          <select value={year} onChange={(event) => setYear(Number(event.target.value))} aria-label="Año">
            {years.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        }
      />

      <div className="stat-row">
        <div className="stat">
          <span className="muted small">Total {year}</span>
          <strong className="stat-value">{money.format(total)}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Pagos registrados</span>
          <strong className="stat-value">{count}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Promedio por mes con ingresos</span>
          <strong className="stat-value">{money.format(activeMonths === 0 ? 0 : total / activeMonths)}</strong>
        </div>
      </div>

      <div className="card table-card">
        <table className="table finance-table">
          <thead>
            <tr>
              <th>Mes</th>
              {PLANS.map((plan) => (
                <th key={plan}>{PLAN_LABELS[plan]}</th>
              ))}
              <th>Acompañamiento</th>
              <th>Pagos</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {months.map((row) => (
              <tr key={row.month} className={row.total === 0 ? 'is-empty' : undefined}>
                <td>{monthName.format(Date.UTC(year, row.month, 1))}</td>
                {PLANS.map((plan) => (
                  <td key={plan}>{money.format(row.byPlan[plan])}</td>
                ))}
                <td>{money.format(row.companionship)}</td>
                <td>{row.count}</td>
                <td>
                  <strong>{money.format(row.total)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="section-heading">Membresías por forma de pago · {year}</h2>
      <div className="stat-row">
        {PAYMENT_METHODS.map((method) => (
          <div key={method} className="stat">
            <span className="muted small">{PAYMENT_METHOD_LABELS[method]}</span>
            <strong className="stat-value">{money.format(byMethod.get(method) ?? 0)}</strong>
          </div>
        ))}
      </div>

      <h2 className="section-heading">Precios y datos de pago</h2>
      <PaymentSettings />
    </section>
  );
}
