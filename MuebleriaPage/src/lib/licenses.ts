export const LICENSE_CONTACT = {
  email: 'leijahector5@gmail.com',
  phone: '8674718298',
  whatsapp: '528674718298',
};

export const LICENSE_WARNING_DAYS = 7;
export const LICENSE_MAX_USES = 2;
export const EXTRA_COMPUTER_PRICE = 1800;
export const LICENSE_SLOTS = ['web', 'mobile'] as const;
export type LicenseSlot = (typeof LICENSE_SLOTS)[number];

export interface LicensePlanInfo {
  id: string;
  name: string;
  months: number;
  price: number;
  renewal_price?: number;
  renewal_name?: string;
  includes: string;
  renewal_includes?: string;
  detail: string;
}

export const LICENSE_PLANS = [
  {
    id: 'mes',
    name: 'Primer mes',
    months: 1,
    price: 12097,
    renewal_price: 4597,
    renewal_name: 'Renovación mensual',
    includes: 'Implementación, nube y 1 renta',
    renewal_includes: '1 mes de licencia y nube',
    detail: 'Arranque inmediato con backend y BD incluidos',
  },
  {
    id: 'trimestre',
    name: 'Primer trimestre',
    months: 3,
    price: 19291,
    renewal_price: 11791,
    renewal_name: 'Renovación trimestral',
    includes: 'Implementación, nube y 3 rentas',
    renewal_includes: '3 meses con $2,000 de descuento',
    detail: '$2,000 de descuento incluidos',
  },
  {
    id: 'anio',
    name: 'Primer año',
    months: 12,
    price: 59164,
    renewal_price: 51664,
    renewal_name: 'Renovación anual',
    includes: 'Implementación, nube y 12 rentas',
    renewal_includes: '12 meses con $3,500 de descuento',
    detail: 'Precio fijo + $3,500 de descuento',
  },
] as const;

export function licenseCacheKey(slot: LicenseSlot): string {
  return `nova:license:${slot}`;
}

export function licenseTokenKey(slot: LicenseSlot): string {
  return `nova:license_token:${slot}`;
}

function licenseTokenCookieKey(slot: LicenseSlot): string {
  return `nova_lt_${slot}`;
}

export async function savePersistedLicenseToken(slot: LicenseSlot, rawToken: string): Promise<void> {
  const clean = rawToken.replace(/\s+/g, '');
  if (!clean.startsWith('NF1.')) return;
  try {
    localStorage.setItem(licenseTokenKey(slot), clean);
  } catch {
    // almacenamiento local no disponible
  }
  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${licenseTokenCookieKey(slot)}=${encodeURIComponent(clean)}; path=/; max-age=315360000; SameSite=Lax`;
    }
  } catch {
    // cookie no disponible
  }
  try {
    await window.novaDesktop?.saveLicenseToken?.(slot, clean);
  } catch {
    // persistencia Electron opcional
  }
}

export async function readPersistedLicenseToken(slot: LicenseSlot): Promise<string | null> {
  try {
    const desktopToken = await window.novaDesktop?.getLicenseToken?.(slot);
    if (desktopToken?.startsWith('NF1.')) {
      return desktopToken;
    }
  } catch {
    // continuar con web storage
  }
  try {
    const local = localStorage.getItem(licenseTokenKey(slot))?.replace(/\s+/g, '');
    if (local?.startsWith('NF1.')) return local;
  } catch {
    // continuar con cookie
  }
  try {
    if (typeof document !== 'undefined' && document.cookie) {
      const prefix = `${licenseTokenCookieKey(slot)}=`;
      for (const part of document.cookie.split('; ')) {
        if (part.startsWith(prefix)) {
          const val = decodeURIComponent(part.slice(prefix.length)).replace(/\s+/g, '');
          if (val.startsWith('NF1.')) return val;
        }
      }
    }
  } catch {
    // sin cookie
  }
  return null;
}

export async function clearPersistedLicenseToken(slot: LicenseSlot): Promise<void> {
  try {
    localStorage.removeItem(licenseTokenKey(slot));
  } catch {
    // noop
  }
  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${licenseTokenCookieKey(slot)}=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch {
    // noop
  }
  try {
    await window.novaDesktop?.saveLicenseToken?.(slot, null);
  } catch {
    // noop
  }
}

const DEVICE_STORAGE_KEY = 'nova:device_code';
const DEVICE_COOKIE_KEY = 'nova_device_code';
const DEVICE_CODE_PATTERN = /^NF-[0-9A-F]{4}(-[0-9A-F]{4}){3}$/;

let cachedClientDeviceCode: string | null = null;

function readDeviceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie ? document.cookie.split('; ') : [];
  for (const part of parts) {
    if (part.startsWith(`${DEVICE_COOKIE_KEY}=`)) {
      const value = decodeURIComponent(part.slice(DEVICE_COOKIE_KEY.length + 1)).trim().toUpperCase();
      if (DEVICE_CODE_PATTERN.test(value)) return value;
    }
  }
  return null;
}

function persistClientDeviceCode(code: string) {
  cachedClientDeviceCode = code;
  try {
    localStorage.setItem(DEVICE_STORAGE_KEY, code);
  } catch {
    // almacenamiento local no disponible
  }
  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${DEVICE_COOKIE_KEY}=${encodeURIComponent(code)}; path=/; max-age=315360000; SameSite=Lax`;
    }
  } catch {
    // cookie no disponible
  }
}

export async function resolveClientDeviceCode(): Promise<string> {
  if (cachedClientDeviceCode && DEVICE_CODE_PATTERN.test(cachedClientDeviceCode)) {
    return cachedClientDeviceCode;
  }

  try {
    const desktopInfo = await window.novaDesktop?.getDeviceCode?.();
    const hardwareCode = desktopInfo?.device_code?.trim().toUpperCase();
    if (hardwareCode && DEVICE_CODE_PATTERN.test(hardwareCode)) {
      persistClientDeviceCode(hardwareCode);
      return hardwareCode;
    }
  } catch {
    // entorno web estándar
  }

  try {
    const stored = localStorage.getItem(DEVICE_STORAGE_KEY)?.trim().toUpperCase();
    if (stored && DEVICE_CODE_PATTERN.test(stored)) {
      persistClientDeviceCode(stored);
      return stored;
    }
  } catch {
    // continuar con cookie
  }

  const fromCookie = readDeviceCookie();
  if (fromCookie) {
    persistClientDeviceCode(fromCookie);
    return fromCookie;
  }

  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const generated = `NF-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
  persistClientDeviceCode(generated);
  return generated;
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
