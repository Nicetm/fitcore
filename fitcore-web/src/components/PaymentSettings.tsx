import { formatRut, formatRutInput } from '@fitcore/shared/rut';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { loadCompanionPrice } from '../lib/prices';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import { PriceHint } from './PriceHint';

interface TransferData {
  banco: string;
  tipo_cuenta: string;
  numero_cuenta: string;
  titular: string;
  rut_titular: string;
  correo: string;
}

const EMPTY_TRANSFER: TransferData = { banco: '', tipo_cuenta: '', numero_cuenta: '', titular: '', rut_titular: '', correo: '' };

async function loadSettings(): Promise<{ companion?: number; transfer: TransferData }> {
  const [companion, transfer] = await Promise.all([
    loadCompanionPrice(),
    supabase.from('datos_transferencia').select('banco, tipo_cuenta, numero_cuenta, titular, rut_titular, correo').maybeSingle<TransferData>(),
  ]);
  if (transfer.error) throw transfer.error;
  return { companion, transfer: transfer.data ? { ...transfer.data, rut_titular: formatRut(transfer.data.rut_titular) } : EMPTY_TRANSFER };
}

/** El precio del personal trainer y la cuenta donde transfieren los clientes. */
export function PaymentSettings() {
  const toast = useToast();
  const [settings, setSettings] = useState<{ companion?: number; transfer: TransferData }>();

  const reload = useCallback(() => {
    loadSettings().then(setSettings, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  useEffect(reload, [reload]);

  if (!settings) return null;

  return (
    <div className="settings-grid">
      <CompanionPriceCard saved={settings.companion} onSaved={reload} />
      <TransferCard initial={settings.transfer} onSaved={reload} />
    </div>
  );
}

function CompanionPriceCard({ saved, onSaved }: { saved?: number; onSaved: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(saved?.toString() ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('guardar_precio_acompanamiento', { p_monto: Number(value) });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Precio guardado.');
    onSaved();
  };

  return (
    <form className="card form-card" onSubmit={(event) => void save(event)}>
      <h2>Acompañamiento con coach</h2>
      <p className="muted small">Mes de acompañamiento de un coach en el gimnasio, que se compra aparte del plan, en la caja o desde la app.</p>
      <label className="field">
        <span>Precio por mes</span>
        <input type="number" min={1} step={1} value={value} onChange={(event) => setValue(event.target.value)} required />
        <PriceHint value={value} saved={saved} />
        <small className="muted">Hasta 3 días por semana, un horario por día.</small>
      </label>
      <div className="actions">
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar precio'}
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
