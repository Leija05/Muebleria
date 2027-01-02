export const PAYMENT_METHODS = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'transferencia', label: 'Transferencia' },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]['value'];

export const FREQUENCIES = [
  { value: 'semanal', label: 'Semanal', days: 7 },
  { value: 'quincenal', label: 'Quincenal', days: 15 },
  { value: 'mensual', label: 'Mensual', days: 30 },
] as const;

export type Frequency = (typeof FREQUENCIES)[number]['value'];

export const ROLES = [
  { value: 'admin', label: 'Administrador', permissions: '*' },
  { value: 'vendedor', label: 'Vendedor', permissions: ['sales', 'customers', 'products', 'quotes', 'deliveries', 'warranties'] },
  { value: 'cobrador', label: 'Cobrador', permissions: ['collections', 'sales', 'customers', 'cash'] },
  { value: 'repartidor', label: 'Repartidor', permissions: ['deliveries', 'products'] },
  { value: 'bodega', label: 'Bodega', permissions: ['products', 'purchases', 'deliveries', 'warranties', 'sales'] },
] as const;

export type Role = (typeof ROLES)[number]['value'];

export const SALE_TYPES = [
  { value: 'contado', label: 'Contado' },
  { value: 'credito', label: 'Crédito' },
] as const;

export type SaleType = (typeof SALE_TYPES)[number]['value'];

export const SALE_STATUSES = [
  { value: 'activa', label: 'Activa', color: 'info' },
  { value: 'liquidada', label: 'Liquidada', color: 'success' },
  { value: 'completada', label: 'Completada', color: 'success' },
  { value: 'cancelada', label: 'Cancelada', color: 'error' },
] as const;

export type SaleStatus = (typeof SALE_STATUSES)[number]['value'];

export const DELIVERY_STATUSES = [
  { value: 'programada', label: 'Programada', color: 'info' },
  { value: 'en_ruta', label: 'En ruta', color: 'warning' },
  { value: 'entregada', label: 'Entregada', color: 'success' },
  { value: 'fallida', label: 'No se pudo', color: 'error' },
  { value: 'cancelada', label: 'Cancelada', color: 'neutral' },
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]['value'];

export const PURCHASE_STATUSES = [
  { value: 'pedida', label: 'Pedida', color: 'info' },
  { value: 'recibida', label: 'Recibida', color: 'success' },
  { value: 'parcial', label: 'Parcial', color: 'warning' },
  { value: 'cancelada', label: 'Cancelada', color: 'error' },
] as const;

export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number]['value'];

export const WARRANTY_STATUSES = [
  { value: 'abierta', label: 'Abierta', color: 'info' },
  { value: 'en_proveedor', label: 'En proveedor', color: 'warning' },
  { value: 'resuelta', label: 'Resuelta', color: 'success' },
  { value: 'rechazada', label: 'Rechazada', color: 'error' },
] as const;

export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number]['value'];

export const CASH_CONCEPTS = [
  'Venta contado',
  'Enganche',
  'Pago cuota',
  'Pago proveedor',
  'Gasto operativo',
  'Retiro efectivo',
  'Otro ingreso',
  'Otro egreso',
] as const;

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export const DEFAULT_PAGE_SIZE = 25;

export const DEBOUNCE_MS = 300;

export const TOAST_DURATION = 4000;

export const DRAFT_STORAGE_KEY = 'muebleria:drafts';

export const THEME_STORAGE_KEY = 'muebleria:theme';