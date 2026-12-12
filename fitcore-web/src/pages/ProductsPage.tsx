import { money } from '@fitcore/shared/payments';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DataTable } from '../components/DataTable';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { IconButton } from '../components/IconButton';
import { PageHeader } from '../components/PageHeader';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Product } from '../lib/types';

/** Desde cuántas unidades se avisa que hay que reponer. */
const LOW_STOCK = 5;

type Draft = { id: number | null; nombre: string; codigo: string; precio: string; stock: string; controlaStock: boolean; activo: boolean };

const EMPTY_DRAFT: Draft = { id: null, nombre: '', codigo: '', precio: '', stock: '', controlaStock: true, activo: true };

const toDraft = (product: Product): Draft => ({
  id: product.id,
  nombre: product.nombre,
  codigo: product.codigo ?? '',
  precio: String(product.precio),
  stock: product.stock === null ? '' : String(product.stock),
  controlaStock: product.stock !== null,
  activo: product.activo,
});

function StockBadge({ stock }: { stock: number | null }) {
  if (stock === null) return <span className="muted">No se controla</span>;
  if (stock === 0) return <span className="badge danger">Agotado</span>;
  if (stock <= LOW_STOCK) return <span className="badge warning">Quedan {stock}</span>;
  return <span>{stock}</span>;
}

/** Inventario (solo admin): lo que se vende en la caja, su precio, código de barras y stock. */
export function ProductsPage() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[]>();
  const [editing, setEditing] = useState<Draft>();
  const [restocking, setRestocking] = useState<Product>();

  const reload = useCallback(() => {
    supabase
      .from('productos')
      .select('id, nombre, codigo, precio, stock, activo')
      .order('nombre')
      .returns<Product[]>()
      .then(({ data, error }) => (error ? toast.error(errorMessage(error)) : setProducts(data)));
  }, [toast]);

  useEffect(reload, [reload]);

  if (!products) return <p className="muted">Cargando…</p>;

  const onSale = products.filter((product) => product.activo);
  const low = onSale.filter((product) => product.stock !== null && product.stock > 0 && product.stock <= LOW_STOCK);
  const out = onSale.filter((product) => product.stock === 0);
  const done = () => {
    setEditing(undefined);
    setRestocking(undefined);
    reload();
  };

  return (
    <section>
      <PageHeader
        title="Productos"
        subtitle="Lo que se vende en la caja además de los planes: pase diario, bebidas, suplementos…"
        actions={
          <button type="button" className="button with-icon" onClick={() => setEditing(EMPTY_DRAFT)}>
            <Icon name="plus" />
            Nuevo producto
          </button>
        }
      />

      <div className="stat-row">
        <div className="stat">
          <span className="muted small">A la venta</span>
          <strong className="stat-value">{onSale.length}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Por reponer (quedan {LOW_STOCK} o menos)</span>
          <strong className="stat-value">{low.length}</strong>
        </div>
        <div className="stat">
          <span className="muted small">Agotados</span>
          <strong className="stat-value">{out.length}</strong>
        </div>
      </div>

      {products.length === 0 ? (
        <p className="muted">Aún no hay productos. Agrega el primero con «Nuevo producto».</p>
      ) : (
        <div className="card table-card">
          <DataTable
            rows={products}
            rowKey={(product) => product.id}
            initialSort={{ column: 'nombre', direction: 'asc' }}
            columns={[
              { key: 'nombre', header: 'Producto', sortValue: (product) => product.nombre, render: (product) => <strong>{product.nombre}</strong> },
              { key: 'codigo', header: 'Código de barras', sortValue: (product) => product.codigo, render: (product) => <span className="muted">{product.codigo ?? '—'}</span> },
              { key: 'precio', header: 'Precio', sortValue: (product) => product.precio, render: (product) => money.format(product.precio) },
              { key: 'stock', header: 'Stock', sortValue: (product) => product.stock, render: (product) => <StockBadge stock={product.stock} /> },
              {
                key: 'activo',
                header: 'Estado',
                sortValue: (product) => (product.activo ? 0 : 1),
                render: (product) => (product.activo ? 'A la venta' : <span className="muted">Oculto en la caja</span>),
              },
              {
                key: 'acciones',
                header: '',
                className: 'actions-cell',
                render: (product) => (
                  <span className="row-actions">
                    {product.stock !== null && <IconButton icon="restock" label="Reponer stock" onClick={() => setRestocking(product)} />}
                    <IconButton icon="edit" label="Editar producto" onClick={() => setEditing(toDraft(product))} />
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {editing && <ProductDialog initial={editing} onClose={() => setEditing(undefined)} onDone={done} />}
      {restocking && <RestockDialog product={restocking} onClose={() => setRestocking(undefined)} onDone={done} />}
    </section>
  );
}

function ProductDialog({ initial, onClose, onDone }: { initial: Draft; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('guardar_producto', {
      p_producto: draft.id,
      p_nombre: draft.nombre,
      p_codigo: draft.codigo,
      p_precio: Number(draft.precio),
      p_stock: draft.controlaStock ? Number(draft.stock || 0) : null,
      p_activo: draft.activo,
    });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Producto guardado.');
    onDone();
  };

  return (
    <Dialog
      title={draft.id === null ? 'Nuevo producto' : 'Editar producto'}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="product-form" className="button" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="product-form" className="form-card" onSubmit={(event) => void save(event)}>
        <label className="field">
          <span>Nombre</span>
          <input value={draft.nombre} onChange={(event) => setDraft({ ...draft, nombre: event.target.value })} required autoFocus />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Precio (CLP)</span>
            <input type="number" min={1} step={1} value={draft.precio} onChange={(event) => setDraft({ ...draft, precio: event.target.value })} required />
          </label>
          <label className="field">
            <span>Código de barras</span>
            <input value={draft.codigo} onChange={(event) => setDraft({ ...draft, codigo: event.target.value })} placeholder="Escanéalo con el lector" />
          </label>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={draft.controlaStock} onChange={(event) => setDraft({ ...draft, controlaStock: event.target.checked })} />
          <span>Controlar stock (desmárcalo para el pase diario u otros servicios)</span>
        </label>
        {draft.controlaStock && (
          <label className="field">
            <span>Unidades en bodega</span>
            <input type="number" min={0} step={1} value={draft.stock} onChange={(event) => setDraft({ ...draft, stock: event.target.value })} required />
          </label>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={draft.activo} onChange={(event) => setDraft({ ...draft, activo: event.target.checked })} />
          <span>A la venta en la caja</span>
        </label>
      </form>
    </Dialog>
  );
}

function RestockDialog({ product, onClose, onDone }: { product: Product; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [cantidad, setCantidad] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc('reponer_stock', { p_producto: product.id, p_cantidad: Number(cantidad) });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(`Stock de ${product.nombre} actualizado.`);
    onDone();
  };

  return (
    <Dialog
      title={`Reponer ${product.nombre}`}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form="restock-form" className="button" disabled={saving || cantidad === ''}>
            {saving ? 'Guardando…' : 'Sumar al stock'}
          </button>
        </>
      }
    >
      <form id="restock-form" className="form-card" onSubmit={(event) => void save(event)}>
        <p>
          Hoy quedan <strong>{product.stock}</strong>.
          {cantidad !== '' && Number(cantidad) > 0 && (
            <>
              {' '}
              Quedarán <strong>{(product.stock ?? 0) + Number(cantidad)}</strong>.
            </>
          )}
        </p>
        <label className="field">
          <span>¿Cuántas unidades llegaron?</span>
          <input type="number" min={1} step={1} value={cantidad} onChange={(event) => setCantidad(event.target.value)} required autoFocus />
        </label>
      </form>
    </Dialog>
  );
}
