import { lastRenewalNoticeDay, PLAN_LABELS, todayInChile } from '@fitcore/shared/membership';
import { formatRut, normalizeRut } from '@fitcore/shared/rut';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { nextSort, PAGE_SIZE, Pagination, TableView, type Column, type Sort } from '../components/DataTable';
import { Icon } from '../components/Icon';
import { MembershipBadge } from '../components/MembershipBadge';
import { PageHeader } from '../components/PageHeader';
import { useProfile } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { ClientRow } from '../lib/types';

type Filter = 'todos' | 'por-vencer' | 'vencida';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'por-vencer', label: 'Por vencer' },
  { value: 'vencida', label: 'Vencidos' },
];

interface Counts {
  total: number;
  porVencer: number;
  vencidos: number;
}

interface PageResult {
  clients: ClientRow[];
  /** Cuántos coinciden con la búsqueda y el filtro, en todas las páginas. */
  total: number;
}

/** Escapa los comodines de LIKE para buscar el texto tal cual. */
const likeText = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/**
 * Consulta de `vista_clientes` con el filtro de membresía y la búsqueda, resueltos en la base para que el
 * listado pagine aunque haya miles. Las fechas siguen la misma regla que `membershipStatus`.
 */
function clientsQuery(filter: Filter, search: string, options: { head?: boolean } = {}) {
  const today = todayInChile();
  let query = supabase.from('vista_clientes').select('*', { count: 'exact', head: options.head });
  if (filter === 'por-vencer') query = query.gte('vence', today).lte('vence', lastRenewalNoticeDay(today));
  if (filter === 'vencida') query = query.or(`vence.lt.${today},vence.is.null`);

  const text = search.trim();
  const rut = normalizeRut(text);
  if (rut) return query.eq('rut', rut);
  /** Con números se busca por el comienzo del RUT; sin números, por parte del nombre. */
  const digits = text.replace(/[.\-\s]/g, '');
  if (/\d/.test(digits)) return query.like('rut', `${likeText(digits)}%`);
  if (text) return query.ilike('nombre', `%${likeText(text)}%`);
  return query;
}

async function countOf(filter: Filter): Promise<number> {
  const { count, error } = await clientsQuery(filter, '', { head: true });
  if (error) throw error;
  return count ?? 0;
}

export function ClientsPage() {
  const profile = useProfile();
  const navigate = useNavigate();
  const toast = useToast();
  const [result, setResult] = useState<PageResult>();
  const [counts, setCounts] = useState<Counts>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const [sort, setSort] = useState<Sort>({ column: 'nombre', direction: 'asc' });
  const [page, setPage] = useState(0);

  useEffect(() => {
    Promise.all([countOf('todos'), countOf('por-vencer'), countOf('vencida')]).then(
      ([total, porVencer, vencidos]) => setCounts({ total, porVencer, vencidos }),
      (caught: unknown) => toast.error(errorMessage(caught)),
    );
  }, [toast]);

  useEffect(() => {
    /** Al escribir rápido llegan respuestas fuera de orden: solo vale la de la última consulta. */
    let current = true;
    clientsQuery(filter, query)
      .order(sort.column, { ascending: sort.direction === 'asc', nullsFirst: false })
      .order('id')
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
      .returns<ClientRow[]>()
      .then(({ data, count, error }) => {
        if (!current) return;
        if (error) {
          setLoadFailed(true);
          toast.error(errorMessage(error));
          return;
        }
        setResult({ clients: data, total: count ?? 0 });
      });
    return () => {
      current = false;
    };
  }, [filter, query, sort, page, toast]);

  const emptyText = () => {
    if (!result) return loadFailed ? 'No se pudo cargar la lista.' : 'Cargando…';
    if (counts?.total !== 0) return 'Ningún cliente coincide con la búsqueda.';
    if (profile.rol === 'recepcion') return 'Aún no hay clientes. Inscribe el primero con «Nuevo cliente».';
    return profile.rol === 'trainer' ? 'Aún no tienes alumnos asignados.' : 'Aún no hay clientes. Recepción los inscribe en la caja.';
  };

  const columns: Column<ClientRow>[] = [
    {
      key: 'nombre',
      header: 'Nombre',
      sortable: true,
      render: (client) => (
        <>
          {client.nombre}
          {!client.activo && <span className="badge danger badge-inline">Desactivado</span>}
        </>
      ),
    },
    { key: 'rut', header: 'RUT', sortable: true, render: (client) => formatRut(client.rut) },
    ...(profile.rol === 'admin' ? [{ key: 'trainer_nombre', header: 'Trainer', sortable: true, render: (client: ClientRow) => client.trainer_nombre ?? '—' }] : []),
    { key: 'plan', header: 'Plan', sortable: true, render: (client) => (client.plan ? PLAN_LABELS[client.plan] : '—') },
    { key: 'vence', header: 'Membresía', sortable: true, render: (client) => <MembershipBadge lastDay={client.vence} /> },
  ];

  return (
    <section>
      <PageHeader
        title={profile.rol === 'trainer' ? 'Mis alumnos' : 'Clientes'}
        subtitle={counts && `${counts.total} en total · ${counts.porVencer} por vencer · ${counts.vencidos} vencidos`}
        actions={
          profile.rol === 'recepcion' && (
            <Link to="/clientes/nuevo" className="button with-icon">
              <Icon name="plus" />
              Nuevo cliente
            </Link>
          )
        }
      />

      <div className="toolbar">
        <input
          className="search"
          placeholder="Buscar por nombre o RUT"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
        <div className="segmented">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={filter === value ? 'is-on' : ''}
              onClick={() => {
                setFilter(value);
                setPage(0);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="card table-card">
        <TableView
          empty={emptyText()}
          columns={columns}
          rows={result?.clients ?? []}
          offset={page * PAGE_SIZE}
          rowKey={(client) => client.id}
          sort={sort}
          onSort={(column) => {
            setSort(nextSort(sort, column));
            setPage(0);
          }}
          onRowClick={(client) => navigate(`/clientes/${client.id}`)}
        />
        <Pagination page={page} pageSize={PAGE_SIZE} total={result?.total ?? 0} onPage={setPage} />
      </div>
    </section>
  );
}
