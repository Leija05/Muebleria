import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@lib/utils/cn';

interface SearchFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  filters?: ReactNode;
  actions?: ReactNode;
  resultCount?: number;
  className?: string;
}

export function SearchFilterBar({
  search,
  onSearchChange,
  placeholder = 'Buscar...',
  filters,
  actions,
  resultCount,
  className,
}: SearchFilterBarProps) {
  return (
    <div className={cn('flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4', className)}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="w-full pl-9 pr-8 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2 justify-between sm:justify-end">
        {resultCount !== undefined && (
          <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            {resultCount} {resultCount === 1 ? 'registro' : 'registros'}
          </span>
        )}
        {actions}
      </div>
    </div>
  );
}
