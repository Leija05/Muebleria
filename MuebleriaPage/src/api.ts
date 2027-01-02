import type { CatalogResponse, ProductDetailResponse } from './types';

function resolveApiRoot(): string {
  const raw = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || 'https://muebleria-g2df.onrender.com';
  const clean = raw.replace(/\/$/, '');
  return clean.endsWith('/api') ? clean : `${clean}/api`;
}

export async function fetchPublicCatalog(): Promise<CatalogResponse> {
  const res = await fetch(`${resolveApiRoot()}/public/catalog`);
  if (!res.ok) throw new Error('No se pudo cargar el catálogo en este momento.');
  return (await res.json()) as CatalogResponse;
}

export async function fetchPublicProduct(productId: string | number): Promise<ProductDetailResponse> {
  const res = await fetch(`${resolveApiRoot()}/public/products/${productId}`);
  if (!res.ok) throw new Error('Este mueble no está disponible en el catálogo.');
  return (await res.json()) as ProductDetailResponse;
}

export function formatMxn(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function buildWhatsAppLink(phone: string, text: string, prefix = '52'): string | null {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  const pfx = prefix.replace(/\D/g, '') || '52';
  const full = digits.startsWith(pfx) ? digits : `${pfx}${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}
