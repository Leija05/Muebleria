import type { ProductRecord } from '@lib/types';

export const PRICE_CATEGORY_ORDER = [
  'recamara',
  'sala',
  'comedor',
  'sillas-comedor',
  'sofa-cama',
  'oficina',
  'almacenamiento',
  'otro',
] as const;

export type PriceCategoryKey = (typeof PRICE_CATEGORY_ORDER)[number];

export const PRICE_CATEGORY_LABELS: Record<PriceCategoryKey, string> = {
  recamara: 'Recámaras',
  sala: 'Salas',
  comedor: 'Comedores',
  'sillas-comedor': 'Sillas de comedor',
  'sofa-cama': 'Sofá cama',
  oficina: 'Oficina',
  almacenamiento: 'Almacenamiento',
  otro: 'Otros',
};

export function classifyPriceCategory(
  product: Pick<ProductRecord, 'category' | 'name' | 'shape_3d' | 'model'>
): PriceCategoryKey {
  const category = (product.category ?? '').trim().toLowerCase();
  const text = `${product.name ?? ''} ${product.model ?? ''} ${product.shape_3d ?? ''}`.toLowerCase();

  if (category === 'sofa-cama' || /sof[áa]\s*cama|sofacama|sofa[-_]cama/.test(text)) return 'sofa-cama';
  if (
    category === 'sillas-comedor' ||
    (category === 'comedor' && text.includes('silla')) ||
    /silla(s)?\s+(de\s+)?comedor/.test(text)
  ) {
    return 'sillas-comedor';
  }
  if (category === 'recamara' || category === 'recámaras' || category === 'recamaras') return 'recamara';
  if (category === 'sala' || category === 'salas') return 'sala';
  if (category === 'comedor' || category === 'comedores') return 'comedor';
  if (category === 'oficina') return 'oficina';
  if (category === 'almacenamiento' || category === 'almacen') return 'almacenamiento';
  return 'otro';
}

export interface PriceCategoryGroup {
  key: PriceCategoryKey;
  label: string;
  products: ProductRecord[];
}

export function groupProductsForPriceList(products: ProductRecord[]): PriceCategoryGroup[] {
  const buckets = new Map<PriceCategoryKey, ProductRecord[]>();
  for (const product of products) {
    const key = classifyPriceCategory(product);
    const list = buckets.get(key) ?? [];
    list.push(product);
    buckets.set(key, list);
  }
  return PRICE_CATEGORY_ORDER.filter((key) => (buckets.get(key)?.length ?? 0) > 0).map((key) => ({
    key,
    label: PRICE_CATEGORY_LABELS[key],
    products: (buckets.get(key) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'es')),
  }));
}

export function formatPriceShort(value: number): string {
  const rounded = Math.round(Number(value || 0) * 100) / 100;
  return Number.isInteger(rounded)
    ? `$${rounded.toLocaleString('es-MX')}`
    : `$${rounded.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
