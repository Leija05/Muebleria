import { getApiBaseUrl } from '@lib/api';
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

export interface PriceTagLayout {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fontScale: number;
  logoScale?: number;
}

export const TAG_SHEET_WIDTH = 700;
export const TAG_PAGE_HEIGHT = 900;

export function buildAutoTagLayouts(products: ProductRecord[]): Record<number, PriceTagLayout> {
  const count = products.length;
  const cols = count <= 1 ? 1 : 2;
  const gap = 14;
  const padding = 10;
  const colW = Math.floor((TAG_SHEET_WIDTH - padding * 2 - gap * (cols - 1)) / cols);
  const rowH = count === 1 ? 350 : 280;
  const defaultScale = count === 1 ? 1.45 : 1.05;
  const defaultLogoScale = count === 1 ? 1.35 : 1.25;
  const map: Record<number, PriceTagLayout> = {};
  let pageOffset = 0;
  let lastRow = 0;
  products.forEach((p, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    if (row !== lastRow) {
      lastRow = row;
      const candidateY = padding + row * (rowH + gap) + pageOffset;
      const pagePos = candidateY % TAG_PAGE_HEIGHT;
      if (pagePos + rowH > TAG_PAGE_HEIGHT - padding) {
        pageOffset += TAG_PAGE_HEIGHT - pagePos + padding;
      }
    }
    map[p.id] = {
      id: p.id,
      x: padding + col * (colW + gap),
      y: padding + row * (rowH + gap) + pageOffset,
      width: colW,
      height: rowH,
      fontScale: defaultScale,
      logoScale: defaultLogoScale,
    };
  });
  return map;
}

export function resolvePublicCatalogOrigin(publicCatalogUrl?: string): string {
  const configured = publicCatalogUrl?.trim().replace(/\/$/, '');
  if (configured) return configured;

  const envUrl = (import.meta.env.VITE_PUBLIC_CATALOG_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (envUrl) return envUrl;

  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    const isLocal =
      protocol === 'file:' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0';
    if (!isLocal && (protocol === 'http:' || protocol === 'https:')) {
      return origin.replace(/\/$/, '');
    }
  }

  const apiOrigin = getApiBaseUrl().replace(/\/api\/?$/, '').replace(/\/$/, '');
  if (apiOrigin && !/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(apiOrigin)) {
    return apiOrigin;
  }
  return '';
}

export function productQrUrl(productId: number, publicCatalogUrl?: string): string {
  const origin = resolvePublicCatalogOrigin(publicCatalogUrl);
  if (!origin) return `NF-SKU-${productId}`;
  return `${origin}/catalogo/${productId}`;
}
