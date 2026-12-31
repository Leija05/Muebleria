import { useMemo, useState } from 'react';
import { PrintPriceList, PrintPriceTag, PrintPriceTags } from '@components/print/PrintPriceList';
import { useProducts } from '@hooks/useApi';
import { downloadCsv, mxn } from '@lib/utils/format';
import { Download, Printer, Tag } from 'lucide-react';
import { printCleanSheet } from '@lib/utils/print';

export function PriceListPage() {
  const { data: products = [], isLoading } = useProducts();
  const [mode, setMode] = useState<'list' | 'tags'>('list');
  const [selectedIds, setSelectedIds] = useState<Record<number, boolean>>({});
  const [tagQuery, setTagQuery] = useState('');

  const chosen = useMemo(() => products.filter((p) => selectedIds[p.id]), [products, selectedIds]);
  const visibleForPicker = useMemo(() => {
    const q = tagQuery.trim().toLowerCase();
    return products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [products, tagQuery]);

  const toggle = (id: number) => setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const selectAll = () => {
    const next: Record<number, boolean> = {};
    visibleForPicker.forEach((p) => { next[p.id] = true; });
    setSelectedIds(next);
  };

  const handleCsv = () => {
    downloadCsv(
      `lista-precios-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Clave', 'Producto', 'Categoría', 'Precio contado'],
      products.map((p) => [p.sku, p.name, p.category ?? '', p.price_cash]),
      {
        title: 'Lista de precios',
        subtitle: `${products.length} productos · Precios en MXN`,
        summary: [
          `PRODUCTOS LISTADOS: ${products.length}`,
          `PRECIO MÍNIMO: ${mxn(Math.min(...products.map((p) => Number(p.price_cash || 0))))}`,
          `PRECIO MÁXIMO: ${mxn(Math.max(...products.map((p) => Number(p.price_cash || 0))))}`,
        ],
      },
    );
  };

  const printableTags = mode === 'tags' ? (chosen.length > 0 ? chosen : products.slice(0, 10)) : [];

  return (
    <div className="space-y-5">
      <div className="print-hidden flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">Lista de precios</h1>
          <p className="text-sm text-neutral-500">
            Imprimible en carta con precios de contado (nunca se muestra el costo).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('list')}
            className={`px-3 py-2 rounded-lg text-sm font-medium ${mode === 'list' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'}`}
          >
            Lista completa
          </button>
          <button
            type="button"
            onClick={() => setMode('tags')}
            className={`px-3 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 ${mode === 'tags' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'}`}
          >
            <Tag className="h-4 w-4" /> Etiquetas de precio
          </button>
          <button
            type="button"
            onClick={() => printCleanSheet()}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[#b4532a] text-white inline-flex items-center gap-1.5"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
          <button
            type="button"
            onClick={handleCsv}
            className="px-3 py-2 rounded-lg text-sm font-medium border border-neutral-300 dark:border-neutral-700 inline-flex items-center gap-1.5"
          >
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-neutral-500">Cargando productos...</div>
      ) : mode === 'tags' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="print-hidden rounded-xl border p-4 space-y-3 bg-white dark:bg-neutral-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-sm">Agregar muebles a la hoja</h2>
              <span className="text-xs font-bold text-[#b4532a]">{chosen.length} seleccionados</span>
            </div>
            <input
              value={tagQuery}
              onChange={(e) => setTagQuery(e.target.value)}
              placeholder="Buscar mueble..."
              className="w-full px-3 py-2 rounded-lg text-sm border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950"
            />
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={selectAll} className="underline font-semibold">Seleccionar visibles</button>
              <button type="button" onClick={() => setSelectedIds({})} className="underline text-neutral-500">Limpiar</button>
            </div>
            <div className="max-h-[55vh] overflow-auto divide-y divide-neutral-100 dark:divide-neutral-800">
              {visibleForPicker.map((p) => (
                <label key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm cursor-pointer">
                  <span className="flex items-center gap-2 min-w-0">
                    <input type="checkbox" checked={Boolean(selectedIds[p.id])} onChange={() => toggle(p.id)} />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="font-bold tabular-nums shrink-0">{mxn(p.price_cash)}</span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-neutral-500">
              Se acomodan varias etiquetas por hoja para optimizar espacio. Si eliges una sola, se imprime a tamaño grande.
            </p>
          </div>

          <div className="lg:col-span-2">
            {printableTags.length === 1 ? (
              <PrintPriceTag product={printableTags[0]!} />
            ) : (
              <PrintPriceTags products={printableTags} />
            )}
          </div>
        </div>
      ) : (
        <PrintPriceList products={products} />
      )}
    </div>
  );
}
