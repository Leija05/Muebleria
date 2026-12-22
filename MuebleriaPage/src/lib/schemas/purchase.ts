import { z } from 'zod';

export const supplierSchema = z.object({
  id: z.string(),
  name: z.string().min(2).max(100),
  phone: z.string().max(20).optional(),
  contact: z.string().max(100).optional(),
  created_at: z.string().datetime().optional(),
});

export const purchaseItemSchema = z.object({
  product_id: z.string(),
  product_name: z.string(),
  qty: z.number().int().positive(),
  cost: z.number().min(0),
  received_qty: z.number().int().min(0).default(0),
});

export const purchaseSchema = z.object({
  id: z.string(),
  supplier_id: z.string(),
  supplier: z.string(),
  expected_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total: z.number().min(0),
  paid: z.number().min(0).default(0),
  status: z.enum(['pedida', 'recibida', 'parcial', 'cancelada']),
  detail: z.string().optional(),
  items: z.array(purchaseItemSchema),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime().optional(),
});

export const createPurchaseSchema = z.object({
  supplier_id: z.string().min(1, 'Proveedor requerido'),
  expected_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(z.object({
    product_id: z.string().min(1),
    qty: z.number().int().positive(),
    cost: z.number().min(0),
  })).min(1, 'Al menos un producto requerido'),
});

export const receivePurchaseSchema = z.object({
  items: z.array(z.object({
    product_id: z.string(),
    qty: z.number().int().positive(),
  })).min(1),
});

export const paySupplierSchema = z.object({
  amount: z.number().positive('Monto debe ser mayor a 0'),
});

export type Supplier = z.infer<typeof supplierSchema>;
export type Purchase = z.infer<typeof purchaseSchema>;
export type PurchaseItem = z.infer<typeof purchaseItemSchema>;
export type CreatePurchase = z.infer<typeof createPurchaseSchema>;
export type ReceivePurchase = z.infer<typeof receivePurchaseSchema>;
export type PaySupplier = z.infer<typeof paySupplierSchema>;