import { useRef, useState } from 'react';
import { BrandLogo } from '@components/ui/BrandLogo';
import { QrBadge } from '@components/ui/QrBadge';
import type { ProductRecord } from '@lib/types';
import {
  TAG_PAGE_HEIGHT,
  TAG_SHEET_WIDTH,
  buildAutoTagLayouts,
  formatPriceShort,
  groupProductsForPriceList,
  productQrUrl,
  type PriceCategoryKey,
  type PriceTagLayout,
} from '@lib/utils/priceList';
import { day } from '@lib/utils/format';
import { Move, Scaling } from 'lucide-react';

interface PrintPriceListProps {
  products: ProductRecord[];
  categoryFilter?: PriceCategoryKey;
  updatedAt?: string;
}

export function PrintPriceList({ products, categoryFilter, updatedAt }: PrintPriceListProps) {
  const groups = groupProductsForPriceList(products).filter((g) => !categoryFilter || g.key === categoryFilter);
  const totalItems = groups.reduce((sum, g) => sum + g.products.length, 0);
  const twoColumns = totalItems > 30;
  const latestTimestamp = products.reduce<number>((max, p) => {
    const t = p.updated_at ? new Date(p.updated_at).getTime() : 0;
    return Number.isFinite(t) ? Math.max(max, t) : max;
  }, 0);
  const lastUpdate = updatedAt
    ? day(updatedAt)
    : latestTimestamp
      ? day(new Date(latestTimestamp))
      : day(new Date());

  return (
    <div className="nova-print-root nova-print-sheet bg-white text-neutral-900 p-6 sm:p-8">
      <div className="text-center border-b-2 border-neutral-900 pb-3 mb-4">
        <div className="mx-auto inline-flex items-center justify-center rounded-xl border-2 border-neutral-900 bg-white px-4 py-2 shadow-sm">
          <BrandLogo size="custom" tone="dark" svgClassName="h-24 w-auto" />
        </div>
        <h1 className="text-[15pt] font-extrabold uppercase tracking-[0.12em] mt-1">Lista de precios</h1>
        <p className="text-[10pt] text-neutral-600">
          {lastUpdate ? `Fecha de actualización: ${lastUpdate}` : `Fecha: ${day(new Date())}`} · Precios en MXN
        </p>
      </div>

      {totalItems === 0 ? (
        <p className="text-[10pt] text-center text-neutral-500 py-8">No hay productos para mostrar.</p>
      ) : (
        <div className={twoColumns ? 'nova-price-columns' : ''}>
          {groups.map((group) => (
            <section key={group.key} className="nova-price-category">
              <h2 className="text-[11pt] font-extrabold uppercase tracking-[0.08em] border-y border-neutral-400 py-1 mb-1.5">
                {group.label}
              </h2>
              <ul>
                {group.products.map((product) => (
                  <li key={product.id} className="nova-price-row flex items-baseline gap-1.5 py-[2px]">
                    <span className="font-medium truncate">{product.name}</span>
                    <span className="flex-1 border-b border-dotted border-neutral-500 translate-y-[-3px] min-w-[12px]" />
                    <span className="font-bold tabular-nums shrink-0">{formatPriceShort(product.price_cash)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

interface PrintPriceTagProps {
  product: ProductRecord;
  publicCatalogUrl?: string;
}

export function PrintPriceTag({ product, publicCatalogUrl }: PrintPriceTagProps) {
  return (
    <div className="nova-print-root nova-print-sheet nova-price-tag bg-white text-neutral-900 flex flex-col items-center justify-center text-center p-8">
      <div className="rounded-xl border-2 border-neutral-900 bg-white px-5 py-2.5 mb-6 shadow-sm inline-flex items-center justify-center">
        <BrandLogo size="custom" tone="dark" svgClassName="h-32 w-auto" />
      </div>
      <p className="text-[48pt] leading-none font-black tabular-nums">{formatPriceShort(product.price_cash)}</p>
      <p className="text-[15pt] font-extrabold uppercase tracking-[0.06em] mt-4">{product.name}</p>
      <p className="text-[10pt] text-neutral-500 mt-2 mb-4">Nova Furniture · Precio de contado MXN</p>
      <div className="rounded-xl border-2 border-neutral-900 bg-white p-2.5 inline-flex flex-col items-center gap-1">
        <QrBadge value={productQrUrl(product.id, publicCatalogUrl)} size={96} label={product.sku} />
        <span className="text-[8.5pt] font-bold uppercase tracking-[0.08em] text-neutral-700">Escanea para ver ficha</span>
      </div>
    </div>
  );
}

interface PrintPriceTagsProps {
  products: ProductRecord[];
  editable?: boolean;
  layouts?: Record<number, PriceTagLayout>;
  selectedTagId?: number | null;
  publicCatalogUrl?: string;
  onSelectTag?: (id: number) => void;
  onChangeLayout?: (id: number, patch: Partial<PriceTagLayout>) => void;
}

export function PrintPriceTags({
  products,
  editable = false,
  layouts,
  selectedTagId = null,
  publicCatalogUrl,
  onSelectTag,
  onChangeLayout,
}: PrintPriceTagsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<{
    id: number;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  if (!editable || !layouts || !onChangeLayout) {
    return (
      <div className="nova-print-root nova-print-sheet bg-white text-neutral-900">
        <div className="nova-price-tags-grid">
          {products.map((product) => (
            <div key={product.id} className="nova-price-tag-item break-inside-avoid flex flex-col items-center justify-center text-center border border-dashed border-neutral-400 rounded-lg px-3 py-2">
              <div className="rounded-lg border-2 border-neutral-900 bg-white px-2.5 py-1 inline-flex items-center justify-center">
                <BrandLogo size="custom" tone="dark" svgClassName="h-14 w-auto" />
              </div>
              <p className="text-[26pt] leading-none font-black tabular-nums mt-2">{formatPriceShort(product.price_cash)}</p>
              <p className="text-[11pt] font-bold uppercase tracking-[0.04em] mt-2">{product.name}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const fallbackLayouts = buildAutoTagLayouts(products);
  const maxBottom = products.reduce((max, p) => {
    const item = layouts[p.id] ?? fallbackLayouts[p.id];
    if (!item) return max;
    return Math.max(max, item.y + item.height + 24);
  }, TAG_PAGE_HEIGHT);
  const totalPages = Math.max(1, Math.ceil((maxBottom - 1) / TAG_PAGE_HEIGHT));

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - dragging.startX;
    const dy = e.clientY - dragging.startY;
    if (dragging.mode === 'move') {
      const nextX = Math.max(4, Math.min(TAG_SHEET_WIDTH - dragging.origW - 4, Math.round(dragging.origX + dx)));
      const nextY = Math.max(4, Math.round(dragging.origY + dy));
      onChangeLayout(dragging.id, { x: nextX, y: nextY });
    } else {
      const nextW = Math.max(135, Math.min(TAG_SHEET_WIDTH - dragging.origX - 8, Math.round(dragging.origW + dx)));
      const nextH = Math.max(115, Math.min(540, Math.round(dragging.origH + dy)));
      onChangeLayout(dragging.id, { width: nextW, height: nextH });
    }
  };

  const stopDrag = () => {
    if (dragging) setDragging(null);
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
      className="nova-print-root nova-print-sheet nova-print-tags-sheet bg-white text-neutral-900 rounded-xl border border-neutral-300 shadow-sm overflow-x-auto print:border-0 print:shadow-none print:overflow-visible select-none touch-none"
    >
      {Array.from({ length: totalPages }, (_, pageIdx) => {
        const pageStart = pageIdx * TAG_PAGE_HEIGHT;
        const pageEnd = pageStart + TAG_PAGE_HEIGHT;
        const pageProducts = products.filter((p) => {
          const lay = layouts[p.id] ?? fallbackLayouts[p.id]!;
          return lay.y >= pageStart && lay.y < pageEnd;
        });

        return (
          <div
            key={`tag-page-${pageIdx}`}
            style={{ width: `${TAG_SHEET_WIDTH}px`, height: `${TAG_PAGE_HEIGHT}px` }}
            className="nova-tag-page relative mx-auto bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] print:bg-none"
          >
            {pageIdx > 0 && (
              <div className="print-hidden pointer-events-none absolute inset-x-0 top-0 border-t-2 border-dashed border-amber-500/80">
                <span className="ml-2 -mt-3 inline-block rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  Página {pageIdx + 1}
                </span>
              </div>
            )}

            {pageProducts.map((product) => {
              const lay = layouts[product.id] ?? fallbackLayouts[product.id]!;
              const localTop = Math.max(0, lay.y - pageStart);
              const isSelected = selectedTagId === product.id;
              const logoMult = lay.logoScale ?? 1.25;
              const maxLogoH = Math.max(52, Math.round(lay.height * 0.29));
              const logoH = Math.round(Math.max(34, Math.min(maxLogoH, lay.height * 0.23 * logoMult)));
              const priceSize = Math.round(Math.max(20, Math.min(42, Math.min(lay.width * 0.125, lay.height * 0.15) * lay.fontScale)));
              const titleSize = Math.round(Math.max(10, Math.min(15, lay.width * 0.038 * lay.fontScale)));
              const showQr = lay.width >= 150 && lay.height >= 120;
              const qrSize = Math.round(Math.max(40, Math.min(56, Math.min(lay.width * 0.165, lay.height * 0.2))));

              return (
                <div
                  key={product.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectTag?.(product.id);
                    setDragging({
                      id: product.id,
                      mode: 'move',
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: lay.x,
                      origY: lay.y,
                      origW: lay.width,
                      origH: lay.height,
                    });
                  }}
                  style={{
                    left: `${lay.x}px`,
                    top: `${localTop}px`,
                    width: `${lay.width}px`,
                    height: `${lay.height}px`,
                  }}
                  className={`nova-price-tag-card absolute flex flex-col justify-between text-center rounded-xl px-3 py-2 cursor-move transition-shadow ${
                    isSelected
                      ? 'border-2 border-[#b4532a] ring-2 ring-[#b4532a]/25 bg-white shadow-md print:border print:border-dashed print:border-neutral-400 print:ring-0 print:shadow-none'
                      : 'border border-dashed border-neutral-400 bg-white/95 hover:border-neutral-700'
                  }`}
                >
                  <span className="print-hidden absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-neutral-100 px-1.5 py-0.5 text-[9px] font-bold text-neutral-500 pointer-events-none z-10">
                    <Move className="h-2.5 w-2.5" /> Mover
                  </span>

                  <div className="shrink-0 pt-0.5 flex justify-center pointer-events-none">
                    <div className="rounded-xl border-2 border-neutral-900 bg-white px-4 py-0.5 inline-flex items-center justify-center max-w-full overflow-hidden">
                      <BrandLogo
                        size="custom"
                        tone="dark"
                        thick
                        svgStyle={{ height: `${logoH}px`, width: 'auto', maxWidth: `${Math.max(120, lay.width - 32)}px` }}
                      />
                    </div>
                  </div>

                  <div className="min-h-0 my-auto py-0.5 pointer-events-none">
                    <p
                      style={{ fontSize: `${priceSize}px` }}
                      className="leading-none font-black tabular-nums tracking-tight text-neutral-950"
                    >
                      {formatPriceShort(product.price_cash)}
                    </p>
                    <p
                      style={{ fontSize: `${titleSize}px` }}
                      className="font-extrabold uppercase tracking-[0.03em] leading-snug mt-1 line-clamp-2 text-neutral-800"
                    >
                      {product.name}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-end justify-between gap-2 pt-1.5 border-t border-neutral-200 pointer-events-none">
                    <div className="text-left min-w-0 pb-0.5">
                      <p className="text-[9px] font-extrabold uppercase tracking-[0.08em] text-[#b4532a] leading-tight">Contado · MXN</p>
                      <p className="text-[9px] font-semibold text-neutral-500 truncate leading-tight">{product.sku}</p>
                    </div>
                    {showQr && (
                      <div className="flex items-center gap-1.5 shrink-0 pr-6 print:pr-0">
                        <span className="text-[8px] font-extrabold uppercase tracking-[0.06em] text-neutral-600 leading-tight text-right">
                          Escanea<br />ficha
                        </span>
                        <QrBadge
                          value={productQrUrl(product.id, publicCatalogUrl)}
                          size={qrSize}
                          className="inline-flex rounded-lg border-2 border-neutral-900 bg-white p-1"
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label={`Cambiar tamaño de etiqueta ${product.name}`}
                    title="Arrastra para cambiar tamaño"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectTag?.(product.id);
                      setDragging({
                        id: product.id,
                        mode: 'resize',
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: lay.x,
                        origY: lay.y,
                        origW: lay.width,
                        origH: lay.height,
                      });
                    }}
                    className="print-hidden absolute bottom-1.5 right-1.5 h-6 w-6 rounded-md bg-[#b4532a] text-white grid place-items-center cursor-nwse-resize shadow-sm hover:bg-[#933e23]"
                  >
                    <Scaling className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
