import type { ReactNode } from 'react';
import { useState, useMemo } from 'react';
import { cn } from '@lib/utils/cn';
import { ChevronsUpDown, ChevronUp, ChevronDown, Inbox } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  accessor?: keyof T | ((row: T) => ReactNode);
  cell?: (row: T) => ReactNode;
  sortable?: boolean;
  width?: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

export interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  sortable?: boolean;
  onSort?: (key: string, direction: 'asc' | 'desc') => void;
  selection?: {
    selectedKeys: Set<string>;
    onChange: (keys: Set<string>) => void;
  };
  emptyMessage?: string;
  emptyDescription?: string;
  loading?: boolean;
  rowClassName?: (row: T) => string;
  onRowClick?: (row: T) => void;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
  };
  density?: 'compact' | 'comfortable';
  stickyHeader?: boolean;
}

const sortIcons = {
  none: ChevronsUpDown,
  asc: ChevronUp,
  desc: ChevronDown,
};

function TableHeaderCell<T>({
  column,
  sortDirection,
  onSort,
  density,
}: {
  column: Column<T>;
  sortDirection: 'asc' | 'desc' | 'none';
  onSort?: (key: string) => void;
  density: 'compact' | 'comfortable';
}) {
  const Icon = sortIcons[sortDirection];
  const handleClick = () => column.sortable && onSort?.(column.key);

  const ariaSortMap: Record<'asc' | 'desc' | 'none', 'ascending' | 'descending' | 'none'> = {
    asc: 'ascending',
    desc: 'descending',
    none: 'none',
  };

  return (
    <th
      scope="col"
      style={{ width: column.width, textAlign: column.align }}
      className={cn(
        'px-3.5 py-2.5 font-semibold text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 bg-neutral-50/90 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800',
        'whitespace-nowrap',
        column.sortable && 'cursor-pointer select-none hover:text-neutral-900 dark:hover:text-neutral-200',
        density === 'compact' && 'py-2'
      )}
      onClick={handleClick}
      aria-sort={column.sortable ? ariaSortMap[sortDirection] : 'none'}
    >
      <div className={cn('flex items-center gap-1', column.align === 'right' && 'justify-end', column.align === 'center' && 'justify-center')}>
        {column.header}
        {column.sortable && <Icon className={cn('h-3.5 w-3.5', sortDirection === 'none' && 'opacity-35')} aria-hidden="true" />}
      </div>
    </th>
  );
}

function TableBodyRow<T>({
  row,
  columns,
  keyExtractor,
  selection,
  rowClassName,
  onRowClick,
  density,
}: {
  row: T;
  columns: Column<T>[];
  keyExtractor: (row: T) => string;
  selection?: TableProps<T>['selection'];
  rowClassName?: (row: T) => string;
  onRowClick?: (row: T) => void;
  density: 'compact' | 'comfortable';
}) {
  const rowKey = keyExtractor(row);
  const isSelected = selection?.selectedKeys.has(rowKey);
  const handleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select')) return;
    onRowClick?.(row);
  };
  const handleCheckboxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const newKeys = new Set(selection?.selectedKeys);
    if (e.target.checked) newKeys.add(rowKey);
    else newKeys.delete(rowKey);
    selection?.onChange(newKeys);
  };

  return (
    <tr
      className={cn(
        'transition-colors',
        'hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40',
        isSelected && 'bg-primary-50/70 dark:bg-primary-900/20',
        onRowClick && 'cursor-pointer',
        rowClassName?.(row)
      )}
      onClick={handleClick}
    >
      {selection && (
        <td className={cn('px-3.5 py-2.5 border-b border-neutral-100 dark:border-neutral-800/70', density === 'compact' && 'py-2')}>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={handleCheckboxChange}
            className="h-4 w-4 text-primary-700 border-neutral-300 rounded focus:ring-2 focus:ring-primary-500"
            aria-label={`Seleccionar fila ${rowKey}`}
          />
        </td>
      )}
      {columns.map((column) => (
        <td
          key={column.key}
          style={{ textAlign: column.align }}
          className={cn(
            'px-3.5 py-2.5 border-b border-neutral-100 dark:border-neutral-800/70 text-neutral-800 dark:text-neutral-200',
            'whitespace-nowrap',
            column.className,
            density === 'compact' ? 'py-2 text-xs' : 'text-sm'
          )}
        >
          {column.cell
            ? column.cell(row)
            : column.accessor
            ? typeof column.accessor === 'function'
              ? column.accessor(row)
              : (row[column.accessor] as ReactNode)
            : null}
        </td>
      ))}
    </tr>
  );
}

function TableSkeleton({ columns, rows = 5, density }: { columns: Column<unknown>[]; rows?: number; density: 'compact' | 'comfortable' }) {
  return (
    <tbody>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i}>
          {columns.map((col) => (
            <td key={col.key} className={cn('px-3.5 py-3 border-b border-neutral-100 dark:border-neutral-800', density === 'compact' && 'py-2')}>
              <div className="h-4 bg-neutral-200 dark:bg-neutral-800 rounded animate-pulse w-3/4" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

export function Table<T>({
  columns,
  data,
  keyExtractor,
  sortable = false,
  onSort,
  selection,
  emptyMessage = 'Sin registros',
  emptyDescription,
  loading = false,
  rowClassName,
  onRowClick,
  pagination,
  density = 'comfortable',
  stickyHeader = false,
}: TableProps<T>) {
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);

  const handleSort = (key: string) => {
    if (!sortable) return;
    const nextDirection: 'asc' | 'desc' =
      sortConfig?.key === key && sortConfig.direction === 'asc' ? 'desc' : 'asc';
    setSortConfig({ key, direction: nextDirection });
    onSort?.(key, nextDirection);
  };

  const sortedData = useMemo(() => {
    if (!sortConfig) return data;
    return [...data].sort((a, b) => {
      const aVal = a[sortConfig.key as keyof T];
      const bVal = b[sortConfig.key as keyof T];
      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortConfig.direction === 'asc' ? aVal - bVal : bVal - aVal;
      }
      const comparison = String(aVal).localeCompare(String(bVal), 'es', { numeric: true });
      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [data, sortConfig]);

  const displayColumns = selection ? [{ key: 'select', header: '', width: '40px' } as Column<unknown>, ...columns] : columns;

  return (
    <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
      <table className="w-full border-collapse" role="grid">
        <thead className={cn(stickyHeader && 'sticky top-0 z-10')}>
          <tr>
            {displayColumns.map((column) => (
              <TableHeaderCell
                key={column.key}
                column={column}
                sortDirection={sortConfig?.key === column.key ? sortConfig.direction : 'none'}
                onSort={handleSort}
                density={density}
              />
            ))}
          </tr>
        </thead>
        {loading ? (
          <TableSkeleton columns={displayColumns as Column<unknown>[]} density={density} />
        ) : sortedData.length === 0 ? (
          <tbody>
            <tr>
              <td colSpan={displayColumns.length} className="px-4 py-12 text-center">
                <div className="flex flex-col items-center justify-center gap-2 text-neutral-500 dark:text-neutral-400">
                  <div className="h-10 w-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                    <Inbox className="h-5 w-5 text-neutral-400" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{emptyMessage}</p>
                  {emptyDescription && <p className="text-xs text-neutral-400 max-w-sm">{emptyDescription}</p>}
                </div>
              </td>
            </tr>
          </tbody>
        ) : (
          <tbody>
            {sortedData.map((row) => (
              <TableBodyRow
                key={keyExtractor(row)}
                row={row}
                columns={columns}
                keyExtractor={keyExtractor}
                selection={selection}
                rowClassName={rowClassName}
                onRowClick={onRowClick}
                density={density}
              />
            ))}
          </tbody>
        )}
      </table>
      {pagination && pagination.total > 0 && (
        <div className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
            <span>Mostrar</span>
            <select
              value={pagination.pageSize}
              onChange={(e) => pagination.onPageSizeChange(Number(e.target.value))}
              className="px-2 py-1 border border-neutral-300 dark:border-neutral-700 rounded-md bg-white dark:bg-neutral-800 text-xs"
              aria-label="Elementos por página"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size} por página
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              disabled={pagination.page <= 1}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 dark:border-neutral-700 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
              aria-label="Página anterior"
            >
              Anterior
            </button>
            <span className="text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
              Página {pagination.page} de {Math.max(1, Math.ceil(pagination.total / pagination.pageSize))}
            </span>
            <button
              type="button"
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              disabled={pagination.page >= Math.ceil(pagination.total / pagination.pageSize)}
              className="px-3 py-1.5 text-xs font-medium border border-neutral-300 dark:border-neutral-700 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
              aria-label="Página siguiente"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

Table.displayName = 'Table';
