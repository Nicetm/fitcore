import { PLAN_LABELS, type MembershipPlan } from '@fitcore/shared/membership';
import { money } from '@fitcore/shared/payments';
import { formatRut, formatRutInput } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { loadCompanionPrice, loadPlanPrices, type PlanPrices } from '../lib/prices';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';

const PLANS = Object.keys(PLAN_LABELS) as MembershipPlan[];

interface TransferData {
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  titular: string;
  rut_titular: string;
  correo: string;
}

const EMPTY_TRANSFER: TransferData = { banco: '', tipo_cuenta: '', numero_cuenta: '', titular: '', rut_titular: '', correo: '' };

interface Prices {
  plans: PlanPrices;
  companion?: number;
}

async function loadSettings(): Promise<{ prices: Prices; transfer: TransferData }> {
  const [plans, companion, transfer] = await Promise.all([
    loadPlanPrices(),
    loadCompanionPrice(),
    supabase.from('datos_transferencia').select('banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo').maybeSingle<TransferData>(),
  ]);
  if (transfer.error) throw transfer.error;
  return { prices: { plans, companion }, transfer: transfer.data ? { ...transfer.data, rut_titular: formatRut(transfer.data.rut_titular) } : EMPTY_TRANSFER };
}

/** Lo que el cliente ve en la app al renovar: el precio de cada plan y la cuenta para transferir. */
export function PaymentSettings() {
  const toast = useToast();
  const [prices, setPrices] = useState<Prices>();
  const [transfer, setTransfer] = useState<TransferData>();

  const reload = useCallback(() => {
    loadSettings().then(
      (loaded) => {
        setPrices(loaded.prices);
        setTransfer(loaded.transfer);
      },
      (caught: unknown) => toast.error(errorMessage(caught)),
    );
  }, [toast]);

  useEffect(reload, [reload]);

  if (!prices || !transfer) return null;

  return (
    <div className="settings-grid">
      <PricesCard prices={prices} onSaved={reload} />
      <TransferCard initial={transfer} onSaved={reload} />
    </div>
  );
}

function PricesCard({ prices, onSaved }: { prices: Prices; onSaved: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState<Record<MembershipPlan, string>>(() => ({
    mensual: prices.plans.mensual?.toString() ?? '',
    semestral: prices.plans.semestral?.toString() ?? '',
    anual: prices.plans.anual?.toString() ?? '',
  }));
  const [companion, setCompanion] = useState(prices.companion?.toString() ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const results = await Promise.all([
      ...PLANS.map((plan) => supabase.rpc('guardar_precio_plan', { p_plan: plan, p_monto: Number(values[plan]) })),
      supabase.rpc('guardar_precio_acompanamiento', { p_monto: Number(companion) }),
    ]);
    setSaving(false);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      toast.error(errorMessage(failed.error));
      return;
    }
    toast.success('Precios guardados.');
    onSaved();
  };

  return (
    <form className="card form-card" onSubmit={(event) => void save(event)}>
      <h2>Precios</h2>
      <p className="muted small">Son los que cobra la caja y los que ve el cliente en la app al renovar.</p>
      {PLANS.map((plan) => (
        <label key={plan} className="field">
          <span>Plan {PLAN_LABELS[plan].toLowerCase()}</span>
          <input
            type="number"
            min={1}
            step={1}
            value={values[plan]}
            onChange={(event) => setValues((current) => ({ ...current, [plan]: event.target.value }))}
            required
          />
          <PriceHint value={values[plan]} saved={prices.plans[plan]} />
        </label>
      ))}
      <label className="field">
        <span>Acompañamiento personal, por mes</span>
        <input type="number" min={1} step={1} value={companion} onChange={(event) => setCompanion(event.target.value)} required />
        <PriceHint value={companion} saved={prices.companion} />
        <small className="muted">Hasta 3 días por semana. Se cobra aparte del plan, en la caja o desde la app.</small>
      </label>
      <div className="actions">
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar precios'}
        </button>
      </div>
    </form>
  );
}

/** Lo escrito con formato de plata, y si cambia, cuánto era. */
function PriceHint({ value, saved }: { value: string; saved?: number }) {
  const amount = Number(value);
  if (value === '' || !Number.isFinite(amount)) return null;
  return (
    <small className="muted">
      {money.format(amount)}
      {saved !== undefined && saved !== amount && ` · hoy cobra ${money.format(saved)}`}
    </small>
  );
}

function TransferCard({ initial, onSaved }: { initial: TransferData; onSaved: () => void }) {
  const toast = useToast();
  const [data, setData] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = (field: keyof TransferData) => (value: string) => setData((current) => ({ ...current, [field]: value }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('guardar_datos_transferencia', {
      p_banco: data.banco,
      p_tipo_cuenta: data.tipo_cuenta,
      p_numero_cuenta: data.numero_cuenta,
      p_titular: data.titular,
      p_rut_titular: data.rut_titular,
      p_correo: data.correo,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Datos de transferencia guardados.');
    onSaved();
  };

  return (
    <form className="card form-card" onSubmit={(event) => void save(event)}>
      <h2>Datos para transferencia</h2>
      <p className="muted small">Los clientes los ven en la app cuando eligen pagar por transferencia.</p>
      <div className="grid-2">
        <label className="field">
          <span>Banco</span>
          <input value={data.banco} onChange={(event) => set('banco')(event.target.value)} required />
        </label>
        <label className="field">
          <span>Tipo de cuenta</span>
          <input value={data.tipo_cuenta} onChange={(event) => set('tipo_cuenta')(event.target.value)} placeholder="Cuenta corriente" required />
        </label>
        <label className="field">
          <span>Número de cuenta</span>
          <input value={data.numero_cuenta} onChange={(event) => set('numero_cuenta')(event.target.value)} required />
        </label>
        <label className="field">
          <span>Titular</span>
          <input value={data.titular} onChange={(event) => set('titular')(event.target.value)} required />
        </label>
        <label className="field">
          <span>RUT del titular</span>
          <input value={data.rut_titular} maxLength={12} onChange={(event) => set('rut_titular')(formatRutInput(event.target.value))} required />
        </label>
        <label className="field">
          <span>Correo para el comprobante</span>
          <input type="email" value={data.correo} onChange={(event) => set('correo')(event.target.value)} required />
        </label>
      </div>
      <div className="actions">
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar datos'}
        </button>
      </div>
    </form>
  );
}
