import { formatMonths, type SalePlan } from '@fitcore/shared/membership';
import { money } from '@fitcore/shared/payments';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { loadSalePlans } from '../lib/prices';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import { DataTable } from './DataTable';
import { ConfirmDialog, Dialog } from './Dialog';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { PriceHint } from './PriceHint';

const MAX_MONTHS = 24;

interface Draft {
  id: number | null;
  nombre: string;
  descripcion: string;
  precio: string;
  meses: string;
  coachPrimerMes: boolean;
  incluye: string[];
  aLaVenta: boolean;
  /** Precio guardado, para mostrar cuánto cobra hoy si se cambia. */
  savedPrice?: number;
}

const EMPTY_DRAFT: Draft = { id: null, nombre: '', descripcion: '', precio: '', meses: '1', coachPrimerMes: false, incluye: [''], aLaVenta: true };

const toDraft = (plan: SalePlan): Draft => ({
  id: plan.id,
  nombre: plan.nombre,
  descripcion: plan.descripcion ?? '',
  precio: String(plan.precio),
  meses: String(plan.meses),
  coachPrimerMes: plan.coach_primer_mes,
  incluye: plan.incluye.length > 0 ? plan.incluye : [''],
  aLaVenta: plan.a_la_venta,
  savedPrice: plan.precio,
});

/** Catálogo de planes que vende la caja y que el cliente ve en la app (solo admin). */
export function SalePlansCard() {
  const toast = useToast();
  const [plans, setPlans] = useState<SalePlan[]>();
  const [editing, setEditing] = useState<Draft>();
  const [deleting, setDeleting] = useState<SalePlan>();

  const reload = useCallback(() => {
    loadSalePlans().then(setPlans, (caught: unknown) => toast.error(errorMessage(caught)));
  }, [toast]);

  useEffect(reload, [reload]);

  const remove = async (plan: SalePlan) => {
    setDeleting(undefined);
    const { error } = await supabase.rpc('eliminar_plan_venta', { p_plan: plan.id });
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(`Plan ${plan.nombre} borrado.`);
    reload();
  };

  return (
    <article className="card table-card section-card">
      <div className="card-header">
        <h2>Planes de venta</h2>
        <button type="button" className="button with-icon" onClick={() => setEditing(EMPTY_DRAFT)}>
          <Icon name="plus" />
          Nuevo plan
        </button>
      </div>
      <p className="muted small">
        Los que vende la caja y ve el cliente en la app al renovar. Un plan que ya se vendió no se borra: se retira de la venta y los clientes que lo
        tienen lo conservan.
      </p>
      <DataTable
        empty={plans ? 'Aún no hay planes. Crea el primero con «Nuevo plan».' : 'Cargando…'}
        rows={plans ?? []}
        rowKey={(plan) => plan.id}
        initialSort={{ column: 'precio', direction: 'asc' }}
        columns={[
          {
            key: 'nombre',
            header: 'Plan',
            sortValue: (plan) => plan.nombre,
            render: (plan) => (
              <>
                <strong className="block">{plan.nombre}</strong>
                {plan.incluye.length > 0 && <span className="muted small">{plan.incluye.join(' · ')}</span>}
              </>
            ),
          },
          { key: 'meses', header: 'Duración', sortValue: (plan) => plan.meses, render: (plan) => formatMonths(plan.meses) },
          { key: 'precio', header: 'Precio', sortValue: (plan) => plan.precio, render: (plan) => money.format(plan.precio) },
          {
            key: 'coach',
            header: 'Primer mes con coach',
            sortValue: (plan) => (plan.coach_primer_mes ? 0 : 1),
            render: (plan) => (plan.coach_primer_mes ? 'Incluido' : <span className="muted">No</span>),
          },
          {
            key: 'estado',
            header: 'Estado',
            sortValue: (plan) => (plan.a_la_venta ? 0 : 1),
            render: (plan) => (plan.a_la_venta ? 'A la venta' : <span className="muted">Retirado</span>),
          },
          {
            key: 'acciones',
            header: '',
            className: 'actions-cell',
            render: (plan) => (
              <span className="row-actions">
                <IconButton icon="edit" label="Editar plan" onClick={() => setEditing(toDraft(plan))} />
                <IconButton icon="trash" label="Borrar plan" onClick={() => setDeleting(plan)} />
              </span>
            ),
          },
        ]}
      />

      {editing && (
        <PlanDialog
          initial={editing}
          onClose={() => setEditing(undefined)}
          onDone={() => {
            setEditing(undefined);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Borrar el plan ${deleting.nombre}`}
          message="Solo se puede borrar un plan que nunca se vendió. Si ya se vendió, edítalo y desmarca «A la venta»."
          confirmLabel="Borrar"
          danger
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(undefined)}
        />
      )}
    </article>
  );
}

function PlanDialog({ initial, onClose, onDone }: { initial: Draft; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));
  const setItem = (index: number, value: string) => set({ incluye: draft.incluye.map((item, position) => (position === index ? value : item)) });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('guardar_plan_venta', {
      p_plan: draft.id,
      p_nombre: draft.nombre,
      p_descripcion: draft.descripcion,
      p_precio: Number(draft.precio),
      p_meses: Number(draft.meses),
      p_coach_primer_mes: draft.coachPrimerMes,
      p_incluye: draft.incluye,
      p_a_la_venta: draft.aLaVenta,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(`Plan ${draft.nombre.trim()} guardado.`);
    onDone();
  };

  return (
    <Dialog
      title={draft.id === null ? 'Nuevo plan' : `Editar plan ${initial.nombre}`}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="plan-form" className="button" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="plan-form" className="form-card" onSubmit={(event) => void save(event)}>
        <label className="field">
          <span>Nombre</span>
          <input value={draft.nombre} onChange={(event) => set({ nombre: event.target.value })} placeholder="Mensual, Básico, Premium…" required autoFocus />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Precio (CLP)</span>
            <input type="number" min={1} step={1} value={draft.precio} onChange={(event) => set({ precio: event.target.value })} required />
            <PriceHint value={draft.precio} saved={draft.savedPrice} />
          </label>
          <label className="field">
            <span>Duración (meses)</span>
            <input type="number" min={1} max={MAX_MONTHS} step={1} value={draft.meses} onChange={(event) => set({ meses: event.target.value })} required />
            <small className="muted">Vence {draft.meses === '1' ? 'un mes' : `${draft.meses} meses`} después de que parte.</small>
          </label>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={draft.coachPrimerMes} onChange={(event) => set({ coachPrimerMes: event.target.checked })} />
          <span>
            Primer mes acompañado por su trainer, sin costo
            <small className="block muted">Al inscribirlo, recepción le reserva los horarios con su trainer (hasta 3 días por semana).</small>
          </span>
        </label>
        <label className="field">
          <span>Descripción (opcional)</span>
          <textarea rows={2} value={draft.descripcion} onChange={(event) => set({ descripcion: event.target.value })} />
        </label>
        <fieldset className="field">
          <span>Lo que incluye</span>
          <small className="muted">
            Una línea por cosa, en el orden en que se muestra. Es texto para el cliente y la caja: el sistema no lo controla. No pongas aquí el primer
            mes con coach: lo agrega la casilla de arriba, solo al inscribir, porque al renovar no se repite.
          </small>
          {draft.incluye.map((item, index) => (
            <div key={index} className="list-editor-row">
              <input value={item} onChange={(event) => setItem(index, event.target.value)} placeholder="Ej.: 4 clases grupales al mes" aria-label={`Incluye, línea ${index + 1}`} />
              <IconButton
                icon="trash"
                label="Quitar línea"
                disabled={draft.incluye.length === 1 && item === ''}
                onClick={() => set({ incluye: draft.incluye.length === 1 ? [''] : draft.incluye.filter((_, position) => position !== index) })}
              />
            </div>
          ))}
          <button type="button" className="link-muted" onClick={() => set({ incluye: [...draft.incluye, ''] })}>
            Agregar línea
          </button>
        </fieldset>
        <label className="checkbox">
          <input type="checkbox" checked={draft.aLaVenta} onChange={(event) => set({ aLaVenta: event.target.checked })} />
          <span>A la venta en la caja y en la app</span>
        </label>
      </form>
    </Dialog>
  );
}
