import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { BUSINESS } from '../../business';

export const mxn = (value: number | string | null | undefined): string => {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

export const formatNumber = (value: number | string | null | undefined): string => {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('es-MX').format(num);
};

function parseSafeDate(value: string | Date): Date | null {
  if (value instanceof Date) return isValid(value) ? value : null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    if (y && m && d) {
      const dt = new Date(y, m - 1, d);
      return isValid(dt) ? dt : null;
    }
  }
  const iso = parseISO(value);
  if (isValid(iso)) return iso;
  const fallback = new Date(value);
  return isValid(fallback) ? fallback : null;
}

export const BUSINESS_TIMEZONE = 'America/Matamoros';

export function todayMatamorosIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export const day = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.split('-').reverse().join('/');
  }
  const date = parseSafeDate(value);
  if (!date) return String(value);
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export const dayTime = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  const date = parseSafeDate(value);
  if (!date) return String(value);
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: BUSINESS_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
};

export function compressImageToDataUrl(file: File, maxSide = 800, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('El archivo debe ser una imagen'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

export const timeAgo = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  const date = parseSafeDate(value);
  return date ? formatDistanceToNow(date, { addSuffix: true, locale: es }) : '';
};

export const formatFolio = (id: number | string | null | undefined): string => {
  if (id === null || id === undefined) return '—';
  return String(id).padStart(4, '0');
};

export const formatPercent = (value: number | string | null | undefined): string => {
  const num = Number(value ?? 0);
  return `${num.toFixed(1)}%`;
};

export const truncate = (str: string, length: number): string => {
  if (str.length <= length) return str;
  return `${str.slice(0, length)}…`;
};

export const initials = (name: string): string => {
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

export const slugify = (str: string): string => {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export interface CsvExportOptions {
  title?: string;
  subtitle?: string;
  summary?: string[];
}

const NOVA_ASCII_LOGO = [
  ' ███╗   ██╗ ██████╗ ██╗   ██╗ █████╗ ',
  ' ████╗  ██║██╔════╝ ██║   ██║██╔══██╗',
  ' ██╔██╗ ██║██║  ███╗██║   ██║███████║',
  ' ██║╚██╗██║██║   ██║██║   ██║██╔══██║',
  ' ██║ ╚████║╚██████╔╝╚██████╔╝██║  ██║',
  ' ╚═╝  ╚═══╝ ╚═════╝  ╚═════╝ ╚═╝  ╚═╝',
];

const CSV_RULE = '═'.repeat(58);

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
  options: CsvExportOptions = {},
): void {
  const escape = (cell: string | number | null | undefined) => {
    const str = String(cell ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const cols = Math.max(1, headers.length);
  const banner = (text: string) =>
    [text, ...Array.from({ length: Math.max(0, cols - 1) }, () => '')].map(escape).join(',');
  const generatedAt = format(new Date(), "dd/MM/yyyy 'a las' HH:mm", { locale: es });
  const title =
    options.title ??
    filename
      .replace(/\.csv$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const headerLines: string[] = [
    ...NOVA_ASCII_LOGO.map(banner),
    banner(`${BUSINESS.name.toUpperCase()}  ·  GESTIÓN MUEBLERA`),
    banner(`${BUSINESS.legalName}  |  ${BUSINESS.address}, ${BUSINESS.city}  |  Tel. ${BUSINESS.phone}`),
    banner(CSV_RULE),
    banner(`REPORTE: ${title.toUpperCase()}`),
    ...(options.subtitle ? [banner(`DETALLE: ${options.subtitle}`)] : []),
    banner(`GENERADO: ${generatedAt}`),
    banner(`REGISTROS: ${rows.length}`),
    banner(CSV_RULE),
    '',
  ];
  const tableLines = [
    headers.map(escape).join(','),
    ...rows.map((row) =>
      Array.from({ length: cols }, (_, i) => escape(row[i])).join(','),
    ),
  ];
  const footerLines = [
    '',
    banner(CSV_RULE),
    ...(options.summary ?? []).map((line) => banner(line)),
    banner(`Documento emitido por ${BUSINESS.name} · Uso administrativo interno`),
    banner(`${CSV_RULE}`),
  ];

  const csvContent = [...headerLines, ...tableLines, ...footerLines].join('\r\n');
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
