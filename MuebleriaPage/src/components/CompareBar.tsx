import { useState } from 'react';
import { Scale, X } from 'lucide-react';
import { formatMxn } from '../api';
import type { ProductItem } from '../types';

interface CompareBarProps {
  items: ProductItem[];
  onRemove: (id: number) => void;
  onClear: () => void;
  formatDims: (p: ProductItem) => string;
}

export function CompareBar({ items, onRemove, onClear, formatDims }: CompareBarProps) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;

  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-2xl rounded-2xl border border-stone-700 bg-[#231d18]/95 text-white backdrop-blur px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Scale className="h-4 w-4 text-[#d4a662] shrink-0" />
          <div className="flex flex-wrap gap-1.5">
            {items.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1 rounded-full bg-stone-800 px-2.5 py-1 text-[11px] font-bold"
              >
                <span className="max-w-[140px] truncate">{item.name}</span>
                <button
                  type="button"
                  aria-label={`Quitar ${item.name} del comparador`}
                  onClick={() => onRemove(item.id)}
                  className="text-stone-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-semibold text-stone-400 hover:text-white"
          >
            Limpiar
          </button>
          <button
            type="button"
            disabled={items.length < 2}
            onClick={() => setOpen(true)}
            className="rounded-xl bg-[#b4532a] disabled:opacity-45 hover:bg-[#933e23] px-3.5 py-1.5 text-xs font-extrabold text-white transition-colors"
          >
            {items.length < 2 ? 'Elige 1 más' : 'Comparar (2)'}
          </button>
        </div>
      </div>

      {open && items.length === 2 && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-[#241e1a] border border-stone-200 dark:border-stone-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold flex items-center gap-2">
                <Scale className="h-5 w-5 text-[#b4532a]" /> Comparador de muebles
              </h3>
              <button
                type="button"
                aria-label="Cerrar comparador"
                onClick={() => setOpen(false)}
                className="rounded-xl border border-stone-200 dark:border-stone-700 p-1.5 hover:border-[#b4532a]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#f8f5f0] dark:bg-[#191512] border border-stone-200 dark:border-stone-800 p-4 space-y-2.5"
                >
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#b4532a]">{item.sku}</p>
                  <h4 className="text-base font-extrabold">{item.name}</h4>
                  <div className="space-y-1.5 text-xs pt-2 border-t border-stone-200/80 dark:border-stone-800">
                    <div className="flex justify-between">
                      <span className="text-stone-500">Medidas:</span>
                      <strong className="tabular-nums">{formatDims(item)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Material:</span>
                      <strong className="capitalize">{item.material || 'Estándar'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Precio contado:</span>
                      <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMxn(item.price_cash)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Precio crédito:</span>
                      <strong className="tabular-nums">{formatMxn(item.price_credit)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">12 quincenas:</span>
                      <strong className="text-[#b4532a] tabular-nums">
                        {formatMxn((item.price_credit || item.price_cash) / 12)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
