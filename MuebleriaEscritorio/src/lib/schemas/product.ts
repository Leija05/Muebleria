import { z } from 'zod';

export const productSchema = z.object({
  id: z.string(),
  sku: z.string().min(1).max(50),
  name: z.string().min(2).max(100),
  model: z.string().max(50).optional(),
  color: z.string().max(50).optional(),
  size: z.string().max(50).optional(),
  cost: z.number().min(0),
  price_cash: z.number().min(0),
  price_credit: z.number().min(0),
  min_stock: z.number().int().min(0).default(0),
  stock: z.number().int().default(0),
  reserved: z.number().int().default(0),
  available: z.number().int().default(0),
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
});

export const createProductSchema = productSchema.omit({
  id: true,
  stock: true,
  reserved: true,
  available: true,
  created_at: true,
  updated_at: true,
});

export const updateProductSchema = createProductSchema.partial();

export const stockAdjustSchema = z.object({
  id: z.string(),
  qty: z.number().int(),
  reason: z.string().min(1).max(200),
});

export type Product = z.infer<typeof productSchema>;
export type CreateProduct = z.infer<typeof createProductSchema>;
export type UpdateProduct = z.infer<typeof updateProductSchema>;
export type StockAdjust = z.infer<typeof stockAdjustSchema>;