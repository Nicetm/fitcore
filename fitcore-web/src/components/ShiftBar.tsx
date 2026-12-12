import { formatShortDate, todayInChile } from '@fitcore/shared/membership';
import { MANUAL_PAYMENT_METHODS, money, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@fitcore/shared/payments';
import { useState, type FormEvent } from 'react';
import { timeOnDay, type CashMovement, type Shift } from '../lib/pos';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Sale } from '../lib/types';
import { Dialog } from './Dialog';
import { Icon } from './Icon';

/** Abrir la caja: el turno parte con el efectivo que hay en el cajón para dar vuelto. */
export function OpenShiftCard({ onOpened }: { onOpened: () => void }) {
  const [fondo, setFondo] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('abrir_turno', { p_fondo: Number(fondo) });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Caja abierta.');
    onOpened();
  };

  return (
    <form className="card form-card open-shift" onSubmit={(event) => void submit(event)}>
      <h2>La caja está cerrada</h2>
      <p className="muted">Cuenta el efectivo que hay en el cajón para dar vuelto y ábrela. Queda abierta para todos los que atienden hasta que alguien la cierre.</p>
      <label className="field">
        <span>Efectivo inicial (CLP)</span>
        <input type="number" min={0} step={1} value={fondo} onChange={(event) => setFondo(event.target.value)} required autoFocus />
      </label>
      <div className="actions">
        <button type="submit" className="button with-icon" disabled={saving}>
          <Icon name="cash" />
          {saving ? 'Abriendo…' : 'Abrir caja'}
        </button>
      </div>
    </form>
  );
}

interface ShiftBarProps {
  shift: Shift;
  sales: Sale[];
  movements: CashMovement[];
  onChanged: () => void;
}

/**
 * Barra de la caja abierta: quién la abrió y cuánto se lleva vendido. No muestra el efectivo que debería
 * haber: recepción lo cuenta a ciegas al cerrar y la diferencia la revisa el admin.
 */
export function ShiftBar({ shift, sales, movements, onChanged }: ShiftBarProps) {
  const [dialog, setDialog] = useState<'movimiento' | 'cierre' | 'detalle'>();
  const valid = sales.filter((sale) => sale.anulada_en === null);
  const total = valid.reduce((sum, sale) => sum + sale.total, 0);

  /** Una caja abierta desde otro día junta las ventas de varios días en un solo cuadre. */
  const openSince = todayInChile(new Date(shift.abierto_en));
  const stale = openSince !== todayInChile();

  return (
    <>
      {stale && (
        <p className="notice notice-warning notice-actions">
          <span>
            La caja está abierta desde el {formatShortDate(openSince)}. Ciérrala y cuenta el efectivo antes de seguir: cada día debe tener su propio cuadre.
          </span>
          <button type="button" className="button" onClick={() => setDialog('cierre')}>
            Cerrar caja
          </button>
        </p>
      )}
      <div className="shift-bar">
        <span className="shift-status">
          <span className="live-dot" aria-hidden="true" />
          Caja abierta por {shift.abierto_por.split(' ')[0]} · {timeOnDay(shift.abierto_en)}
        </span>
        <button type="button" className="shift-figure" onClick={() => setDialog('detalle')} title="Ver lo vendido en esta caja">
          <span className="muted small">Vendido</span>
          <strong>{money.format(total)}</strong>
        </button>
        <span className="shift-actions">
          <button type="button" className="button secondary" onClick={() => setDialog('movimiento')}>
            Ingreso o retiro
          </button>
          <button type="button" className="button secondary" onClick={() => setDialog('cierre')}>
            Cerrar caja
          </button>
        </span>
      </div>

      {dialog === 'detalle' && <ShiftDetailDialog shift={shift} sales={valid} movements={movements} onClose={() => setDialog(undefined)} />}
      {dialog === 'movimiento' && (
        <MovementDialog
          onClose={() => setDialog(undefined)}
          onDone={() => {
            setDialog(undefined);
            onChanged();
          }}
        />
      )}
      {dialog === 'cierre' && (
        <CloseShiftDialog
          onClose={() => setDialog(undefined)}
          onDone={() => {
            setDialog(undefined);
            onChanged();
          }}
        />
      )}
    </>
  );
}

/** Lo vendido en la caja abierta, por forma de pago (para revisar vouchers y transferencias), y los ingresos y retiros. */
function ShiftDetailDialog({ shift, sales, movements, onClose }: { shift: Shift; sales: Sale[]; movements: CashMovement[]; onClose: () => void }) {
  const byMethod = new Map<PaymentMethod, number>();
  for (const payment of sales.flatMap((sale) => sale.venta_pagos)) byMethod.set(payment.forma, (byMethod.get(payment.forma) ?? 0) + payment.monto);

  return (
    <Dialog
      title="Esta caja"
      onClose={onClose}
      actions={
        <button type="button" className="button secondary" onClick={onClose}>
          Cerrar
        </button>
      }
    >
      <dl className="details">
        <div>
          <dt>Efectivo inicial</dt>
          <dd>{money.format(shift.fondo_inicial)}</dd>
        </div>
        {MANUAL_PAYMENT_METHODS.map((method) => (
          <div key={method}>
            <dt>Ventas con {PAYMENT_METHOD_LABELS[method].toLowerCase()}</dt>
            <dd>{money.format(byMethod.get(method) ?? 0)}</dd>
          </div>
        ))}
        {movements.map((movement) => (
          <div key={movement.id}>
            <dt>
              {movement.tipo === 'ingreso' ? 'Ingreso' : 'Retiro'} · {movement.motivo}
            </dt>
            <dd>
              {movement.tipo === 'ingreso' ? '+' : '−'}
              {money.format(movement.monto)}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

function MovementDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [tipo, setTipo] = useState<'ingreso' | 'retiro'>('retiro');
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('registrar_movimiento_caja', { p_tipo: tipo, p_monto: Number(monto), p_motivo: motivo });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(tipo === 'ingreso' ? 'Ingreso registrado.' : 'Retiro registrado.');
    onDone();
  };

  return (
    <Dialog
      title="Ingreso o retiro de efectivo"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="cash-movement" className="button" disabled={saving}>
            {saving ? 'Guardando…' : 'Registrar'}
          </button>
        </>
      }
    >
      <form id="cash-movement" className="form-card" onSubmit={(event) => void submit(event)}>
        <div className="segmented">
          <button type="button" className={tipo === 'retiro' ? 'is-on' : ''} onClick={() => setTipo('retiro')}>
            Retiro
          </button>
          <button type="button" className={tipo === 'ingreso' ? 'is-on' : ''} onClick={() => setTipo('ingreso')}>
            Ingreso
          </button>
        </div>
        <label className="field">
          <span>Monto (CLP)</span>
          <input type="number" min={1} step={1} value={monto} onChange={(event) => setMonto(event.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Motivo</span>
          <input
            value={motivo}
            onChange={(event) => setMotivo(event.target.value)}
            placeholder={tipo === 'retiro' ? 'Compra de artículos de aseo' : 'Cambio en monedas'}
            required
          />
        </label>
      </form>
    </Dialog>
  );
}

/** Arqueo ciego: se anota lo contado sin saber cuánto debería haber. */
function CloseShiftDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [contado, setContado] = useState('');
  const [notas, setNotas] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('cerrar_turno', { p_contado: Number(contado), p_notas: notas });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Caja cerrada. El administrador revisa el cuadre.');
    onDone();
  };

  return (
    <Dialog
      title="Cerrar caja"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="close-shift" className="button" disabled={saving || contado === ''}>
            {saving ? 'Cerrando…' : 'Cerrar caja'}
          </button>
        </>
      }
    >
      <form id="close-shift" className="form-card" onSubmit={(event) => void submit(event)}>
        <p>Cuenta todo el efectivo del cajón, incluido el inicial, y anota el total.</p>
        <label className="field">
          <span>Efectivo contado (CLP)</span>
          <input type="number" min={0} step={1} value={contado} onChange={(event) => setContado(event.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Notas (opcional)</span>
          <textarea
            rows={2}
            value={notas}
            onChange={(event) => setNotas(event.target.value)}
            placeholder="Algo que el administrador deba saber: un billete dudoso, un vuelto mal dado…"
          />
        </label>
      </form>
    </Dialog>
  );
}
