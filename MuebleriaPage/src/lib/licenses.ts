export const LICENSE_CONTACT = {
  email: 'leijahector5@gmai.com',
  phone: '8674718298',
  whatsapp: '528674718298',
};

export const LICENSE_WARNING_DAYS = 7;
export const LICENSE_MAX_USES = 2;
export const LICENSE_SLOTS = ['web', 'mobile'] as const;
export type LicenseSlot = (typeof LICENSE_SLOTS)[number];

export interface LicensePlanInfo {
  id: string;
  name: string;
  months: number;
  price: number;
  includes: string;
  detail: string;
}

export const LICENSE_PLANS = [
  { id: 'mes', name: 'Primer mes', months: 1, price: 11797, includes: 'Implementación y 1 renta', detail: 'Arranque inmediato' },
  { id: 'trimestre', name: 'Primer trimestre', months: 3, price: 10591, includes: 'Implementación y 3 rentas', detail: '2 meses con $2,000 de descuento' },
  { id: 'anio', name: 'Primer año', months: 12, price: 53064, includes: 'Implementación y 12 rentas', detail: 'Precio fijo durante todo el año' },
] as const;

export function licenseCacheKey(slot: LicenseSlot): string {
  return `nova:license:${slot}`;
}

export function daysUntilLicense(expiresAt: string): number {
  const expiry = new Date(`${expiresAt.slice(0, 10)}T00:00:00`);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(expiry.getFullYear(), expiry.getMonth(), expiry.getDate()) - todayUtc) / 86400000);
}

export function buildLicenseRequestMessage(deviceCode: string, planName?: string): string {
  return `Hola, quiero comprar una licencia de ${planName ?? 'Nova Furniture / Mobiko'}.\nCódigo de computadora: ${deviceCode}`;
}

export function buildWhatsAppLicenseUrl(deviceCode: string, planName?: string): string {
  return `https://wa.me/${LICENSE_CONTACT.whatsapp}?text=${encodeURIComponent(buildLicenseRequestMessage(deviceCode, planName))}`;
}
