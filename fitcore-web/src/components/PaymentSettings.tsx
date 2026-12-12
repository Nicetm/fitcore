import { PLAN_LABELS, type MembershipPlan } from '@fitcore/shared/membership';
import { money } from '@fitcore/shared/payments';
import { formatRut, formatRutInput } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { loadCompanionPrice, loadPlanPrices, type PlanPrices } from '../lib/prices';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Product } from '../lib/types';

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
      <ProductsCard />
    </div>
  );
}

type ProductDraft = { id: number | null; nombre: string; codigo: string; precio: string; stock: string; activo: boolean };

const toDraft = (product: Product): ProductDraft => ({
  id: product.id,
  nombre: product.nombre,
  codigo: product.codigo ?? '',
  precio: String(product.precio),
  stock: product.stock === null ? '' : String(product.stock),
  activo: product.activo,
});

/** Lo que se vende en la caja además de planes y acompañamiento: pase diario, bebidas, suplementos… */
function ProductsCard() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>();
  const [draft, setDraft] = useState<ProductDraft>();
  const [saving, setSaving] = useState(false);

  const reload = useCallback(() => {
    supabase
      .from('productos')
      .select('id, nombre, codigo, precio, stock, activo')
      .order('nombre')
      .returns<Product[]>()
      .then(({ data, error }) => (error ? toast.error(errorMessage(error)) : setProducts(data)));
  }, [toast]);

  useEffect(reload, [reload]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    const { error } = await supabase.rpc('guardar_producto', {
      p_producto: draft.id,
      p_nombre: draft.nombre,
      p_codigo: draft.codigo,
      p_precio: Number(draft.precio),
      p_stock: draft.stock === '' ? null : Number(draft.stock),
      p_activo: draft.activo,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Producto guardado.');
    setDraft(undefined);
    reload();
  };

  return (
    <article className="card form-card products-card">
      <div className="card-header">
        <h2>Productos de la caja</h2>
        {!draft && (
          <button type="button" className="link" onClick={() => setDraft({ id: null, nombre: '', codigo: '', precio: '', stock: '', activo: true })}>
            Agregar producto
          </button>
        )}
      </div>
      <p className="muted small">Se venden en la caja junto con los planes. Sin stock indicado, no se controla (por ejemplo, el pase diario).</p>
      {draft && (
        <form className="grid-4 product-form" onSubmit={(event) => void save(event)}>
          <label className="field">
            <span>Nombre</span>
            <input value={draft.nombre} onChange={(event) => setDraft({ ...draft, nombre: event.target.value })} required />
          </label>
          <label className="field">
            <span>Código de barras</span>
            <input value={draft.codigo} onChange={(event) => setDraft({ ...draft, codigo: event.target.value })} placeholder="Escanéalo aquí" />
          </label>
          <label className="field">
            <span>Precio (CLP)</span>
            <input type="number" min={1} step={1} value={draft.precio} onChange={(event) => setDraft({ ...draft, precio: event.target.value })} required />
          </label>
          <label className="field">
            <span>Stock</span>
            <input type="number" min={0} step={1} value={draft.stock} onChange={(event) => setDraft({ ...draft, stock: event.target.value })} placeholder="Sin control" />
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={draft.activo} onChange={(event) => setDraft({ ...draft, activo: event.target.checked })} />
            <span>A la venta</span>
          </label>
          <div className="actions span-all">
            <button type="button" className="button secondary" onClick={() => setDraft(undefined)}>
              Cancelar
            </button>
            <button type="submit" className="button" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar producto'}
            </button>
          </div>
        </form>
      )}
      {products && products.length > 0 && (
        <table className="table compact history-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Código</th>
              <th>Precio</th>
              <th>Stock</th>
              <th>Estado</th>
              <th aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <td>{product.nombre}</td>
                <td className="muted">{product.codigo ?? '—'}</td>
                <td>{money.format(product.precio)}</td>
                <td>{product.stock ?? '—'}</td>
                <td>{product.activo ? 'A la venta' : 'Oculto'}</td>
                <td>
                  <button type="button" className="link" onClick={() => setDraft(toDraft(product))}>
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </article>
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
      <p className="muted small">Se muestran en la app al renovar y completan el monto al registrar un pago.</p>
      {PLANS.map((plan) => (
        <label key={plan} className="field">
          <span>
            {PLAN_LABELS[plan]}
            {prices.plans[plan] !== undefined && <span className="muted"> · actual {money.format(prices.plans[plan])}</span>}
          </span>
          <input
            type="number"
            min={1}
            step={1}
            value={values[plan]}
            onChange={(event) => setValues((current) => ({ ...current, [plan]: event.target.value }))}
            required
          />
        </label>
      ))}
      <label className="field">
        <span>
          Acompañamiento personal (mes)
          {prices.companion !== undefined && <span className="muted"> · actual {money.format(prices.companion)}</span>}
        </span>
        <input type="number" min={1} step={1} value={companion} onChange={(event) => setCompanion(event.target.value)} required />
        <small className="muted">Se suma al plan cuando el cliente lo contrata al renovar desde la app.</small>
      </label>
      <div className="actions">
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar precios'}
        </button>
      </div>
    </form>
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
