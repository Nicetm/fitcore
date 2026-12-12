import { todayInChile } from '@fitcore/shared/membership';
import { money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { PaymentSettings } from '../components/PaymentSettings';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { SaleItemKind } from '../lib/types';

const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[];
const monthName = new Intl.DateTimeFormat('es-CL', { month: 'long', timeZone: 'UTC' });

const KINDS: { kind: SaleItemKind; label: string }[] = [
  { kind: 'plan', label: 'Planes' },
  { kind: 'acompanamiento', label: 'Acompañamiento' },
  { kind: 'producto', label: 'Productos y pases' },
];

interface SaleRow {
  creada_en: string;
  venta_items: { tipo: SaleItemKind; monto: number }[];
  venta_pagos: { forma: PaymentMethod; monto: number }[];
}

interface MonthRow {
  month: number;
  byKind: Record<SaleItemKind, number>;
  count: number;
  total: number;
}

function emptyMonth(month: number): MonthRow {
  return { month, byKind: { plan: 0, acompanamiento: 0, producto: 0 }, count: 0, total: 0 };
}

/** Ingresos del gimnasio por mes (solo admin): todas las ventas no anuladas, según el día en que se pagaron. */
export function FinancePage() {
  const toast = useToast();
  const [sales, setSales] = useState<(SaleRow & { day: string })[]>();
  const [year, setYear] = useState(new Date().getFullYear());

  useEffect(() => {
    supabase
      .from('ventas')
      .select('creada_en, venta_items(tipo, monto), venta_pagos(forma, monto)')
      .is('anulada_en', null)
      .returns<SaleRow[]>()
      .then(({ data, error }) => {
        if (error) toast.error(errorMessage(error));
        else setSales(data.map((sale) => ({ ...sale, day: todayInChile(new Date(sale.creada_en)) })));
      });
  }, [toast]);

  const years = useMemo(() => {
    const found = new Set((sales ?? []).map((sale) => Number(sale.day.slice(0, 4))));
    found.add(new Date().getFullYear());
    return [...found].sort((a, b) => b - a);
  }, [sales]);

  const yearSales = useMemo(() => (sales ?? []).filter((sale) => Number(sale.day.slice(0, 4)) === year), [sales, year]);

  const months = useMemo(() => {
    const rows = Array.from({ length: 12 }, (_, index) => emptyMonth(index));
    for (const sale of yearSales) {
      const row = rows[Number(sale.day.slice(5, 7)) - 1];
      for (const item of sale.venta_items) row.byKind[item.tipo] += item.monto;
      row.count += 1;
      row.total += sale.venta_items.reduce((sum, item) => sum + item.monto, 0);
    }
    return rows;
  }, [yearSales]);

  const byMethod = useMemo(() => {
    const totals = new Map<PaymentMethod, number>();
    for (const payment of yearSales.flatMap((sale) => sale.venta_pagos)) totals.set(payment.forma, (totals.get(payment.forma) ?? 0) + payment.monto);
    return totals;
  }, [yearSales]);

  if (!sales) return <p className="muted">Cargando…</p>;

  const total = months.reduce((sum, row) => sum + row.total, 0);
  const count = months.reduce((sum, row) => sum + row.count, 0);
  const activeMonths = months.filter((row) => row.total > 0).length;

  return (
    <section>
      <PageHeader
        title="Ingresos"
        subtitle="Todas las ventas (caja, altas y pagos en línea), según el día en que se pagaron. Las anuladas no cuentan."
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
          <span className="muted small">Ventas</span>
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
              {KINDS.map(({ kind, label }) => (
                <th key={kind}>{label}</th>
              ))}
              <th>Ventas</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {months.map((row) => (
              <tr key={row.month} className={row.total === 0 ? 'is-empty' : undefined}>
                <td>{monthName.format(Date.UTC(year, row.month, 1))}</td>
                {KINDS.map(({ kind }) => (
                  <td key={kind}>{money.format(row.byKind[kind])}</td>
                ))}
                <td>{row.count}</td>
                <td>
                  <strong>{money.format(row.total)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="section-heading">Por forma de pago · {year}</h2>
      <div className="stat-row">
        {PAYMENT_METHODS.map((method) => (
          <div key={method} className="stat">
            <span className="muted small">{PAYMENT_METHOD_LABELS[method]}</span>
            <strong className="stat-value">{money.format(byMethod.get(method) ?? 0)}</strong>
          </div>
        ))}
      </div>

      <h2 className="section-heading">Precios, productos y datos de pago</h2>
      <PaymentSettings />
    </section>
  );
}
