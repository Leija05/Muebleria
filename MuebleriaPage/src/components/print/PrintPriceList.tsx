import type { ProductRecord } from '@lib/types';
import { formatPriceShort, groupProductsForPriceList, type PriceCategoryKey } from '@lib/utils/priceList';
import { day } from '@lib/utils/format';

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
        <div className="mx-auto inline-block rounded-xl border-2 border-neutral-900 bg-white px-4 py-2 shadow-sm">
          <img src="/logo-nova.png" alt="Nova Furniture" className="h-28 w-auto object-contain" />
        </div>
        <h1 className="text-[15pt] font-extrabold uppercase tracking-[0.12em] mt-1">Price list</h1>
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

export function PrintPriceTag({ product }: PrintPriceTagProps) {
  return (
    <div className="nova-print-root nova-print-sheet nova-price-tag bg-white text-neutral-900 flex flex-col items-center justify-center text-center p-8">
      <div className="rounded-xl border-2 border-neutral-900 bg-white px-4 py-2 mb-6 shadow-sm">
        <img src="/logo-nova.png" alt="Nova Furniture" className="h-32 w-auto object-contain" />
      </div>
      <p className="text-[44pt] leading-none font-black tabular-nums">{formatPriceShort(product.price_cash)}</p>
      <p className="text-[14pt] font-bold uppercase tracking-[0.06em] mt-4">{product.name}</p>
      <p className="text-[10pt] text-neutral-500 mt-2">Nova Furniture · MXN</p>
    </div>
  );
}

interface PrintPriceTagsProps {
  products: ProductRecord[];
}

export function PrintPriceTags({ products }: PrintPriceTagsProps) {
  return (
    <div className="nova-print-root nova-print-sheet bg-white text-neutral-900">
      <div className="nova-price-tags-grid">
        {products.map((product) => (
          <div key={product.id} className="nova-price-tag-item flex flex-col items-center justify-center text-center border border-dashed border-neutral-400 rounded-lg px-3 py-2">
            <div className="rounded-lg border-2 border-neutral-900 bg-white px-2 py-0.5">
              <img src="/logo-nova.png" alt="Nova Furniture" className="h-16 w-auto object-contain" />
            </div>
            <p className="text-[26pt] leading-none font-black tabular-nums mt-2">{formatPriceShort(product.price_cash)}</p>
            <p className="text-[11pt] font-bold uppercase tracking-[0.04em] mt-2">{product.name}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
