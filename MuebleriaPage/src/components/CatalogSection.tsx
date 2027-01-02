import { Scale, Search, Sofa } from 'lucide-react';
import { formatMxn } from '../api';
import type { ProductItem } from '../types';

export const CATEGORY_TABS = [
  { id: 'all', label: 'Todo el catálogo' },
  { id: 'sala', label: 'Salas' },
  { id: 'recamara', label: 'Recámaras' },
  { id: 'comedor', label: 'Comedores' },
  { id: 'oficina', label: 'Oficina' },
  { id: 'almacenamiento', label: 'Almacenamiento' },
] as const;

interface CatalogSectionProps {
  products: ProductItem[];
  selectedId: number | null;
  compareIds: number[];
  category: string;
  query: string;
  sortBy: 'featured' | 'price_asc' | 'price_desc';
  onChangeCategory: (id: string) => void;
  onChangeQuery: (q: string) => void;
  onChangeSort: (s: 'featured' | 'price_asc' | 'price_desc') => void;
  onSelect: (item: ProductItem) => void;
  onToggleCompare: (item: ProductItem) => void;
  formatDims: (p: ProductItem) => string;
}

export function CatalogSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          className="rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#241e1a] overflow-hidden animate-pulse"
        >
          <div className="h-44 bg-stone-200/80 dark:bg-stone-800" />
          <div className="p-4 space-y-3">
            <div className="h-3 w-24 rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-5 w-3/4 rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-3 w-1/2 rounded bg-stone-200 dark:bg-stone-800" />
            <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex justify-between">
              <div className="h-6 w-24 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-8 w-20 rounded-xl bg-stone-200 dark:bg-stone-800" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogSection({
  products,
  selectedId,
  compareIds,
  category,
  query,
  sortBy,
  onChangeCategory,
  onChangeQuery,
  onChangeSort,
  onSelect,
  onToggleCompare,
  formatDims,
}: CatalogSectionProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeCategory(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                category === tab.id
                  ? 'bg-[#b4532a] text-white'
                  : 'bg-[#f8f5f0] dark:bg-[#191512] hover:text-[#b4532a]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder="Buscar mueble, modelo o SKU..."
              aria-label="Buscar en catálogo"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-stone-300 dark:border-stone-700 bg-[#f8f5f0] dark:bg-[#191512]"
            />
          </div>
          <select
            aria-label="Ordenar catálogo"
            value={sortBy}
            onChange={(e) => onChangeSort(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
            className="rounded-xl border border-stone-300 dark:border-stone-700 bg-[#f8f5f0] dark:bg-[#191512] px-3 py-2 text-xs font-semibold"
          >
            <option value="featured">Destacados</option>
            <option value="price_asc">Menor precio</option>
            <option value="price_desc">Mayor precio</option>
          </select>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-10 text-center text-sm text-stone-500">
          No encontramos muebles que coincidan con tu búsqueda.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {products.map((item) => {
            const isCurrent = selectedId === item.id;
            const isComparing = compareIds.includes(item.id);
            const est = (item.price_credit || item.price_cash) / 12;

            return (
              <div
                key={item.id}
                onClick={() => onSelect(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(item);
                  }
                }}
                className={`group rounded-3xl border bg-white dark:bg-[#241e1a] overflow-hidden transition-all cursor-pointer flex flex-col justify-between hover:-translate-y-1 ${
                  isCurrent
                    ? 'border-[#b4532a] ring-2 ring-[#b4532a]/20 shadow-md'
                    : 'border-stone-200 dark:border-stone-800 hover:border-[#b4532a]/60 hover:shadow-lg'
                }`}
              >
                <div>
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      loading="lazy"
                      className="w-full h-48 object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-40 bg-gradient-to-br from-[#f3ece3] to-[#eadfd2] dark:from-[#191512] dark:to-[#241e1a] flex items-center justify-center">
                      <Sofa className="h-10 w-10 text-[#b4532a]/85" />
                    </div>
                  )}
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#b4532a]">
                        {item.category || 'Mueble'} · {item.sku}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          item.available > 0
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.available > 0 ? 'Disponible' : 'Sobre pedido'}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold leading-snug">{item.name}</h3>
                    <p className="text-xs text-stone-500">
                      {formatDims(item)}
                      {item.material ? ` · ${item.material}` : ''}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-stone-400">Contado</p>
                    <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatMxn(item.price_cash)}
                    </p>
                    <p className="text-[11px] text-stone-500 tabular-nums">
                      ó 12 quincenas de {formatMxn(est)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Comparar ${item.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCompare(item);
                      }}
                      className={`rounded-xl border p-2 text-xs font-bold transition-colors ${
                        isComparing
                          ? 'border-[#b4532a] bg-[#b4532a]/10 text-[#b4532a]'
                          : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:border-[#b4532a] hover:text-[#b4532a]'
                      }`}
                    >
                      <Scale className="h-3.5 w-3.5" />
                    </button>
                    <span className="rounded-xl bg-[#f8f5f0] dark:bg-[#191512] group-hover:bg-[#b4532a] group-hover:text-white px-3 py-1.5 text-xs font-bold text-[#b4532a] transition-colors">
                      Ver ficha
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
