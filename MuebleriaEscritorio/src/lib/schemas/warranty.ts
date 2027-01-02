import { z } from 'zod';

export const warrantySchema = z.object({
  id: z.string(),
  folio: z.string(),
  customer: z.string(),
  product: z.string(),
  issue: z.string(),
  status: z.enum(['abierta', 'en_proveedor', 'resuelta', 'rechazada']),
  resolution: z.string().optional(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime().optional(),
});

export const createWarrantySchema = z.object({
  sale_item_id: z.string().min(1, 'Producto requerido'),
  issue: z.string().min(1, 'Problema requerido').max(500),
});

export const updateWarrantySchema = z.object({
  status: z.enum(['abierta', 'en_proveedor', 'resuelta', 'rechazada']),
  resolution: z.string().max(500).optional(),
});

export type Warranty = z.infer<typeof warrantySchema>;
export type CreateWarranty = z.infer<typeof createWarrantySchema>;
export type UpdateWarranty = z.infer<typeof updateWarrantySchema>;