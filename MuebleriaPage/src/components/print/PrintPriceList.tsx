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
}

function productQrUrl(productId: number): string {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') {
    return `NF-SKU-${productId}`;
  }
  return `${window.location.origin}/catalogo/${productId}`;
}

export function PrintPriceTag({ product }: PrintPriceTagProps) {
  return (
    <div className="nova-print-root nova-print-sheet nova-price-tag bg-white text-neutral-900 flex flex-col items-center justify-center text-center p-8">
      <div className="rounded-xl border-2 border-neutral-900 bg-white px-4 py-2 mb-6 shadow-sm inline-flex items-center justify-center">
        <BrandLogo size="custom" tone="dark" svgClassName="h-28 w-auto" />
      </div>
      <p className="text-[44pt] leading-none font-black tabular-nums">{formatPriceShort(product.price_cash)}</p>
      <p className="text-[14pt] font-bold uppercase tracking-[0.06em] mt-4">{product.name}</p>
      <p className="text-[10pt] text-neutral-500 mt-2 mb-3">Nova Furniture · MXN</p>
      <QrBadge value={productQrUrl(product.id)} size={54} label={product.sku} />
    </div>
  );
}

interface PrintPriceTagsProps {
  products: ProductRecord[];
  editable?: boolean;
  layouts?: Record<number, PriceTagLayout>;
  selectedTagId?: number | null;
  onSelectTag?: (id: number) => void;
  onChangeLayout?: (id: number, patch: Partial<PriceTagLayout>) => void;
}

export function PrintPriceTags({
  products,
  editable = false,
  layouts,
  selectedTagId = null,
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
  }, 560);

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
    <div className="nova-print-root nova-print-sheet bg-white text-neutral-900 rounded-xl border border-neutral-300 shadow-sm overflow-x-auto print:border-0 print:shadow-none print:overflow-visible">
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        style={{ width: `${TAG_SHEET_WIDTH}px`, minHeight: `${Math.max(560, maxBottom)}px` }}
        className="relative mx-auto bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] print:bg-none select-none touch-none"
      >
        {Array.from({ length: Math.max(0, Math.floor((maxBottom - 1) / TAG_PAGE_HEIGHT)) }, (_, idx) => (
          <div
            key={`page-break-${idx}`}
            style={{ top: `${(idx + 1) * TAG_PAGE_HEIGHT}px` }}
            className="print-hidden pointer-events-none absolute inset-x-0 border-t border-dashed border-amber-500/70"
          >
            <span className="ml-2 -mt-2.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
              Salto de página {idx + 2}
            </span>
          </div>
        ))}
        {products.map((product) => {
          const lay = layouts[product.id] ?? fallbackLayouts[product.id]!;
          const isSelected = selectedTagId === product.id;
          const logoMult = lay.logoScale ?? 1;
          const maxLogoH = Math.max(36, Math.round(lay.height * 0.48));
          const logoH = Math.round(Math.max(24, Math.min(maxLogoH, lay.height * 0.24 * lay.fontScale * logoMult)));
          const priceSize = Math.round(Math.max(18, Math.min(54, Math.min(lay.width * 0.145, lay.height * 0.2) * lay.fontScale)));
          const titleSize = Math.round(Math.max(10, Math.min(20, lay.width * 0.052 * lay.fontScale)));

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
                top: `${lay.y}px`,
                width: `${lay.width}px`,
                height: `${lay.height}px`,
              }}
              className={`absolute flex flex-col items-center justify-center text-center rounded-lg px-2.5 py-2 cursor-move transition-shadow ${
                isSelected
                  ? 'border-2 border-[#b4532a] ring-2 ring-[#b4532a]/25 bg-white shadow-md print:border print:border-dashed print:border-neutral-400 print:ring-0 print:shadow-none'
                  : 'border border-dashed border-neutral-400 bg-white/95 hover:border-neutral-700'
              }`}
            >
              <span className="print-hidden absolute top-1 left-1.5 inline-flex items-center gap-1 rounded bg-neutral-100 px-1.5 py-0.5 text-[9px] font-bold text-neutral-500 pointer-events-none">
                <Move className="h-2.5 w-2.5" /> Mover
              </span>
              <div className="rounded-lg border-2 border-neutral-900 bg-white px-2.5 py-1 inline-flex items-center justify-center pointer-events-none max-w-full overflow-hidden">
                <BrandLogo
                  size="custom"
                  tone="dark"
                  svgStyle={{ height: `${logoH}px`, width: 'auto', maxWidth: `${Math.max(80, lay.width - 28)}px` }}
                />
              </div>
              <p
                style={{ fontSize: `${priceSize}px` }}
                className="leading-none font-black tabular-nums mt-2 pointer-events-none"
              >
                {formatPriceShort(product.price_cash)}
              </p>
              <p
                style={{ fontSize: `${titleSize}px` }}
                className="font-bold uppercase tracking-[0.04em] mt-1.5 line-clamp-2 pointer-events-none"
              >
                {product.name}
              </p>
              {lay.width >= 150 && lay.height >= 125 && (
                <div className="pointer-events-none absolute bottom-1.5 left-1.5">
                  <QrBadge
                    value={productQrUrl(product.id)}
                    size={26}
                    className="inline-flex rounded border border-neutral-300 bg-white p-0.5"
                  />
                </div>
              )}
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
                className="print-hidden absolute bottom-1 right-1 h-6 w-6 rounded-md bg-[#b4532a] text-white grid place-items-center cursor-nwse-resize shadow-sm hover:bg-[#933e23]"
              >
                <Scaling className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
