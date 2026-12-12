import { useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

export type SortDirection = 'asc' | 'desc';

export interface Sort {
  column: string;
  direction: SortDirection;
}

export type SortValue = string | number | null;

export interface Column<T> {
  /** Identifica la columna para ordenar; en el listado de clientes es también la columna de la base. */
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  /** Valor con que se ordena en el navegador. */
  sortValue?: (row: T) => SortValue;
  /** La columna se puede ordenar aunque no tenga `sortValue` (la ordena la base). */
  sortable?: boolean;
  className?: string;
}

/** Filas por página en todas las tablas. */
export const PAGE_SIZE = 10;

const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/** Ascendente o descendente; lo vacío queda siempre al final. */
function compare(a: SortValue, b: SortValue, direction: SortDirection): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const result = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
  return direction === 'asc' ? result : -result;
}

/** Al tocar la misma columna se invierte el orden; una columna nueva parte ascendente. */
export function nextSort(current: Sort, column: string): Sort {
  return current.column === column ? { column, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { column, direction: 'asc' };
}

interface TableViewProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  sort: Sort;
  onSort: (column: string) => void;
  className?: string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  /** Texto centrado bajo los encabezados cuando no hay filas (sin datos, cargando). */
  empty?: string;
  /** Cuántas filas hay en las páginas anteriores, para que el correlativo siga de una página a otra. */
  offset?: number;
}

/**
 * Tabla con encabezados que ordenan al hacer clic y un correlativo en la primera columna.
 * Recibe las filas ya ordenadas y paginadas.
 */
export function TableView<T>({ columns, rows, rowKey, sort, onSort, className = 'table', onRowClick, rowClassName, empty, offset = 0 }: TableViewProps<T>) {
  return (
    <table className={className}>
      <thead>
        <tr>
          <th className="row-number">N°</th>
          {columns.map((column) => {
            const sortable = column.sortable ?? column.sortValue !== undefined;
            const active = sort.column === column.key;
            if (!sortable) {
              return (
                <th key={column.key} className={column.className} aria-label={column.header || 'Acciones'}>
                  {column.header}
                </th>
              );
            }
            return (
              <th key={column.key} className={column.className} aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className={active ? 'sort-header is-active' : 'sort-header'} onClick={() => onSort(column.key)}>
                  {column.header}
                  <Icon name={active ? (sort.direction === 'asc' ? 'arrow-up' : 'arrow-down') : 'sort'} size={14} />
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && empty && (
          <tr className="static-row empty-row">
            <td colSpan={columns.length + 1}>{empty}</td>
          </tr>
        )}
        {rows.map((row, index) => {
          const classes = [onRowClick ? undefined : 'static-row', rowClassName?.(row)].filter(Boolean).join(' ');
          return (
            <tr key={rowKey(row)} className={classes || undefined} onClick={onRowClick && (() => onRowClick(row))}>
              <td className="row-number">{offset + index + 1}</td>
              {columns.map((column) => (
                <td key={column.key} className={column.className}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

interface PaginationProps {
  /** Desde cero. */
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}

/** «11–20 de 312» con anterior y siguiente. Siempre visible si hay filas, aunque quepan en una página. */
export function Pagination({ page, pageSize, total, onPage }: PaginationProps) {
  if (total === 0) return null;
  const lastPage = Math.ceil(total / pageSize) - 1;
  const first = page * pageSize + 1;
  const last = Math.min(total, first + pageSize - 1);
  return (
    <nav className="pagination" aria-label="Páginas">
      <span className="muted small">
        {first}–{last} de {total}
      </span>
      <IconButton icon="back" label="Página anterior" disabled={page === 0} onClick={() => onPage(page - 1)} />
      <span className="small">
        Página {page + 1} de {lastPage + 1}
      </span>
      <IconButton icon="chevron" label="Página siguiente" disabled={page >= lastPage} onClick={() => onPage(page + 1)} />
    </nav>
  );
}

interface DataTableProps<T> extends Omit<TableViewProps<T>, 'sort' | 'onSort' | 'offset'> {
  initialSort: Sort;
}

/** Tabla que ordena y pagina en el navegador: para listados que llegan completos (de un día, de un cliente, del inventario). */
export function DataTable<T>({ rows, columns, initialSort, ...props }: DataTableProps<T>) {
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(0);

  const sortValue = columns.find((item) => item.key === sort.column)?.sortValue;
  const sorted = sortValue ? [...rows].sort((a, b) => compare(sortValue(a), sortValue(b), sort.direction)) : rows;
  /** Si un filtro deja menos filas, se queda en la última página que existe. */
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const offset = current * PAGE_SIZE;

  return (
    <>
      <TableView
        {...props}
        columns={columns}
        rows={sorted.slice(offset, offset + PAGE_SIZE)}
        offset={offset}
        sort={sort}
        onSort={(key) => {
          setSort(nextSort(sort, key));
          setPage(0);
        }}
      />
      <Pagination page={current} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
    </>
  );
}
