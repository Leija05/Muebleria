import { z } from 'zod';

export const saleItemSchema = z.object({
  id: z.union([z.string(), z.number()]),
  sale_id: z.union([z.string(), z.number()]),
  product_id: z.union([z.string(), z.number()]),
  name: z.string(),
  model: z.string().optional(),
  color: z.string().optional(),
  size: z.string().optional(),
  qty: z.number().int().positive(),
  delivered_qty: z.number().int().min(0).default(0),
  unit_price: z.number().min(0),
  price_cash: z.number().min(0),
  price_credit: z.number().min(0),
});

export const salePaymentSchema = z.object({
  id: z.union([z.string(), z.number()]),
  sale_id: z.union([z.string(), z.number()]),
  concept: z.string(),
  method: z.enum(['efectivo', 'tarjeta', 'transferencia']),
  amount: z.number().positive(),
  user_id: z.union([z.string(), z.number()]),
  user_name: z.string(),
  voided: z.boolean().default(false),
  void_reason: z.string().optional(),
  created_at: z.string().datetime(),
});

export const saleInstallmentSchema = z.object({
  number: z.number().int().positive(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().min(0),
  paid: z.number().min(0).default(0),
});

export const saleDeliverySchema = z.object({
  id: z.string(),
  sale_id: z.string(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  route: z.string().optional(),
  stop_order: z.number().int().positive(),
  status: z.enum(['programada', 'en_ruta', 'entregada', 'fallida']),
  driver_id: z.string().optional(),
  driver_name: z.string().optional(),
  received_by: z.string().optional(),
  address: z.string().optional(),
  detail: z.string().optional(),
});

export const saleSchema = z.object({
  id: z.union([z.string(), z.number()]),
  customer_id: z.union([z.string(), z.number()]),
  customer: z.string(),
  phone: z.string(),
  seller_id: z.union([z.string(), z.number()]),
  seller: z.string(),
  type: z.enum(['contado', 'credito', 'apartado']),
  status: z.enum(['activa', 'liquidada', 'apartado', 'cancelada']),
  subtotal: z.number().min(0),
  discount: z.number().min(0).default(0),
  total: z.number().min(0),
  down_payment: z.number().min(0).default(0),
  paid: z.number().min(0).default(0),
  balance: z.number().min(0).default(0),
  overdue: z.number().min(0).default(0),
  num_payments: z.number().int().positive().optional(),
  frequency: z.enum(['semanal', 'quincenal', 'mensual']).optional(),
  apartado_expires_at: z.string().optional(),
  cash_price: z.number().min(0).optional(),
  items: z.array(saleItemSchema),
  payments: z.array(salePaymentSchema),
  installments: z.array(saleInstallmentSchema),
  deliveries: z.array(saleDeliverySchema),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime().optional(),
});

export const createSaleSchema = z.object({
  customer_id: z.union([z.string(), z.number()]),
  type: z.enum(['contado', 'credito', 'apartado']),
  discount: z.number().min(0).default(0),
  method: z.enum(['efectivo', 'tarjeta', 'transferencia']),
  down_payment: z.number().min(0).default(0),
  num_payments: z.number().int().positive().default(12),
  frequency: z.enum(['semanal', 'quincenal', 'mensual']).default('quincenal'),
  apartado_expires_at: z.string().optional(),
  branch_id: z.number().int().positive().optional(),
  items: z.array(z.object({
    product_id: z.union([z.string(), z.number()]),
    qty: z.number().int().positive(),
  })).min(1, 'Al menos un producto requerido'),
});

export const saleFiltersSchema = z.object({
  q: z.string().optional(),
  status: z.enum(['activa', 'liquidada', 'apartado', 'cancelada']).optional(),
  type: z.enum(['contado', 'credito', 'apartado']).optional(),
  seller_id: z.string().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.number().int().positive().default(1),
  page_size: z.number().int().positive().max(100).default(25),
});

export const paymentCaptureSchema = z.object({
  amount: z.number().positive('Monto debe ser mayor a 0'),
  method: z.enum(['efectivo', 'tarjeta', 'transferencia']),
});

export const paymentVoidSchema = z.object({
  reason: z.string().min(1, 'Motivo requerido').max(200),
});

export type Sale = z.infer<typeof saleSchema>;
export type SaleItem = z.infer<typeof saleItemSchema>;
export type SalePayment = z.infer<typeof salePaymentSchema>;
export type SaleInstallment = z.infer<typeof saleInstallmentSchema>;
export type SaleDelivery = z.infer<typeof saleDeliverySchema>;
export type CreateSale = z.infer<typeof createSaleSchema>;
export type SaleFilters = z.infer<typeof saleFiltersSchema>;
export type PaymentCapture = z.infer<typeof paymentCaptureSchema>;
export type PaymentVoid = z.infer<typeof paymentVoidSchema>;