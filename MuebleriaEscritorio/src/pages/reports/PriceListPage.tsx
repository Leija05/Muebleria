import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardContent, QueryErrorState } from '@components/ui';
import { PageHeader } from '@components/layout';
import { PrintPriceList, PrintPriceTags } from '@components/print/PrintPriceList';
import { buildAutoTagLayouts, resolvePublicCatalogOrigin, type PriceTagLayout } from '@lib/utils/priceList';
import { useProducts, useSettings } from '@hooks/useApi';
import { downloadCsv, mxn, todayMatamorosIso } from '@lib/utils/format';
import { Download, FileDown, LayoutGrid, Printer, Tag } from 'lucide-react';
import { exportStructuredPdf, printCleanSheet } from '@lib/utils/print';

export function PriceListPage() {
  const { data: products = [], isLoading, isError, error, refetch } = useProducts();
  const { data: settings } = useSettings();
  const qrOrigin = resolvePublicCatalogOrigin(settings?.public_catalog_url);
  const [mode, setMode] = useState<'list' | 'tags'>('list');
  const [selectedIds, setSelectedIds] = useState<Record<number, boolean>>({});
  const [tagQuery, setTagQuery] = useState('');
  const [tagLayouts, setTagLayouts] = useState<Record<number, PriceTagLayout>>({});
  const [activeTagId, setActiveTagId] = useState<number | null>(null);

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
    const prices = products.map((p) => Number(p.price_cash || 0));
    const minPrice = prices.length ? Math.min(...prices) : 0;
    const maxPrice = prices.length ? Math.max(...prices) : 0;
    downloadCsv(
      `lista-precios-${todayMatamorosIso()}.csv`,
      ['Clave', 'Producto', 'Categoría', 'Precio contado'],
      products.map((p) => [p.sku, p.name, p.category ?? '', p.price_cash]),
      {
        title: 'Lista de precios',
        subtitle: `${products.length} productos · Precios en MXN`,
        summary: [
          `PRODUCTOS LISTADOS: ${products.length}`,
          `PRECIO MÍNIMO: ${mxn(minPrice)}`,
          `PRECIO MÁXIMO: ${mxn(maxPrice)}`,
        ],
      },
    );
  };

  const printableTags = useMemo(
    () => (mode === 'tags' ? (chosen.length > 0 ? chosen : products.slice(0, 10)) : []),
    [mode, chosen, products]
  );

  useEffect(() => {
    if (printableTags.length === 0) return;
    setTagLayouts((prev) => {
      const auto = buildAutoTagLayouts(printableTags);
      const next: Record<number, PriceTagLayout> = {};
      printableTags.forEach((p) => {
        next[p.id] = prev[p.id] ?? auto[p.id]!;
      });
      return next;
    });
  }, [printableTags]);

  const handleAutoArrange = () => {
    setTagLayouts(buildAutoTagLayouts(printableTags));
  };

  const handleUpdateTag = (id: number, patch: Partial<PriceTagLayout>) => {
    setTagLayouts((prev) => {
      const cur = prev[id];
      if (!cur) return prev;
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  };

  const activeLayout = activeTagId ? tagLayouts[activeTagId] : null;
  const activeProduct = activeTagId ? printableTags.find((p) => p.id === activeTagId) ?? null : null;

  const handleThermalPreset = () => {
    const next: Record<number, PriceTagLayout> = {};
    const cols = 3;
    const w = 222;
    const h = 132;
    const gap = 14;
    printableTags.forEach((p, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      next[p.id] = {
        id: p.id,
        x: 12 + col * (w + gap),
        y: 12 + row * (h + gap),
        width: w,
        height: h,
        fontScale: 0.78,
        logoScale: 0.75,
      };
    });
    setTagLayouts(next);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lista de precios"
        description="Imprimible en carta con precios de contado (nunca se muestra el costo)."
        className="print-hidden"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant={mode === 'list' ? 'primary' : 'secondary'} onClick={() => setMode('list')}>
              Lista completa
            </Button>
            <Button type="button" size="sm" variant={mode === 'tags' ? 'primary' : 'secondary'} leftIcon={<Tag className="h-4 w-4" />} onClick={() => setMode('tags')}>
              Etiquetas de precio
            </Button>
            <Button type="button" size="sm" leftIcon={<FileDown className="h-4 w-4" />} onClick={() => void exportStructuredPdf(mode === 'tags' ? 'etiquetas-precios.pdf' : 'lista-precios.pdf')}>
              Guardar PDF
            </Button>
            <Button type="button" size="sm" variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()}>
              Imprimir
            </Button>
            <Button type="button" size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={handleCsv} disabled={products.length === 0}>
              Excel (.xlsx)
            </Button>
          </div>
        }
      />

      {isError && (
        <QueryErrorState title="No se pudo cargar la lista de precios" error={error} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <Card><CardContent><p className="p-8 text-center text-sm text-neutral-500">Cargando productos...</p></CardContent></Card>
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
              Las etiquetas se acomodan automáticamente. Puedes arrastrar cualquiera para moverla y usar la esquina inferior derecha o los controles para redimensionarla.
            </p>
          </div>

          <div className="lg:col-span-2 space-y-3">
            <div className="print-hidden rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoArrange}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 inline-flex items-center gap-1.5"
                >
                  <LayoutGrid className="h-3.5 w-3.5" /> Reacomodar automático
                </button>
                <button
                  type="button"
                  onClick={handleThermalPreset}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-primary-300 dark:border-primary-800 text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-950/30"
                >
                  Etiqueta compacta (3 col)
                </button>
                <span className="text-xs text-neutral-500">
                  {activeProduct
                    ? `Editando: ${activeProduct.name}`
                    : qrOrigin
                      ? `QR abre: ${qrOrigin}/catalogo/…`
                      : 'Configura URL catálogo público en Ajustes para enlazar el QR a tu web'}
                </span>
              </div>

              {activeLayout && (
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    Ancho:
                    <input
                      type="range"
                      min={135}
                      max={680}
                      value={activeLayout.width}
                      onChange={(e) => handleUpdateTag(activeLayout.id, { width: Number(e.target.value) })}
                    />
                    <span className="font-mono w-11">{activeLayout.width}px</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    Alto:
                    <input
                      type="range"
                      min={115}
                      max={520}
                      value={activeLayout.height}
                      onChange={(e) => handleUpdateTag(activeLayout.id, { height: Number(e.target.value) })}
                    />
                    <span className="font-mono w-11">{activeLayout.height}px</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    Texto:
                    <input
                      type="range"
                      min={0.6}
                      max={1.8}
                      step={0.05}
                      value={activeLayout.fontScale}
                      onChange={(e) => handleUpdateTag(activeLayout.id, { fontScale: Number(e.target.value) })}
                    />
                    <span className="font-mono w-10">{activeLayout.fontScale.toFixed(1)}x</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-medium">
                    Logo:
                    <input
                      type="range"
                      min={0.6}
                      max={2.4}
                      step={0.05}
                      value={activeLayout.logoScale ?? 1}
                      onChange={(e) => handleUpdateTag(activeLayout.id, { logoScale: Number(e.target.value) })}
                    />
                    <span className="font-mono w-10">{(activeLayout.logoScale ?? 1).toFixed(1)}x</span>
                  </label>
                </div>
              )}
            </div>

            <PrintPriceTags
              products={printableTags}
              editable
              layouts={tagLayouts}
              selectedTagId={activeTagId}
              publicCatalogUrl={settings?.public_catalog_url}
              onSelectTag={(id) => setActiveTagId(id)}
              onChangeLayout={handleUpdateTag}
            />
          </div>
        </div>
      ) : (
        <PrintPriceList products={products} />
      )}
    </div>
  );
}
