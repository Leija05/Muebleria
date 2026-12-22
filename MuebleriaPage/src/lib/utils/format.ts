import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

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

export const day = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.split('-').reverse().join('/');
  }
  const date = parseSafeDate(value);
  return date ? format(date, 'dd/MM/yyyy', { locale: es }) : String(value);
};

export const dayTime = (value: string | Date | null | undefined): string => {
  if (!value) return '';
  const date = parseSafeDate(value);
  return date ? format(date, 'dd/MM/yyyy HH:mm', { locale: es }) : String(value);
};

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

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]): void {
  const escape = (cell: string | number | null | undefined) => {
    const str = String(cell ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers.map(escape).join(','), ...rows.map((row) => row.map(escape).join(','))].join('\r\n');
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
