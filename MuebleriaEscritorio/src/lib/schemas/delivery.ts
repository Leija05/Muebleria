import { z } from 'zod';

export const deliveryItemSchema = z.object({
  sale_item_id: z.string(),
  qty: z.number().int().positive(),
});

export const deliverySchema = z.object({
  id: z.string(),
  sale_id: z.string(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  route: z.string().optional(),
  stop_order: z.number().int().positive(),
  status: z.enum(['programada', 'en_ruta', 'entregada', 'fallida']),
  driver_id: z.string().optional(),
  driver: z.string().optional(),
  customer: z.string(),
  phone: z.string(),
  address: z.string().optional(),
  detail: z.string().optional(),
  received_by: z.string().optional(),
  notes: z.string().optional(),
  paid: z.boolean().default(false),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime().optional(),
});

export const createDeliverySchema = z.object({
  sale_id: z.string().min(1),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  route: z.string().optional(),
  stop_order: z.number().int().positive().default(1),
  driver_id: z.string().min(1, 'Repartidor requerido'),
  items: z.array(deliveryItemSchema).min(1, 'Al menos un producto requerido'),
});

export const updateDeliveryStatusSchema = z.object({
  status: z.enum(['en_ruta', 'entregada', 'fallida']),
  received_by: z.string().optional(),
  notes: z.string().optional(),
  paid: z.boolean().optional(),
});

export const deliveryFiltersSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['programada', 'en_ruta', 'entregada', 'fallida']).optional(),
  driver_id: z.string().optional(),
  route: z.string().optional(),
});

export type Delivery = z.infer<typeof deliverySchema>;
export type DeliveryItem = z.infer<typeof deliveryItemSchema>;
export type CreateDelivery = z.infer<typeof createDeliverySchema>;
export type UpdateDeliveryStatus = z.infer<typeof updateDeliveryStatusSchema>;
export type DeliveryFilters = z.infer<typeof deliveryFiltersSchema>;