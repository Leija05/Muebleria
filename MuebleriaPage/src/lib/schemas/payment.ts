import { z } from 'zod';

export const pendingPaymentSchema = z.object({
  id: z.string(),
  sale_id: z.string(),
  customer: z.string(),
  phone: z.string(),
  driver: z.string(),
  reported_amount: z.number().min(0).nullable(),
  created_at: z.string().datetime(),
});

export const capturePendingPaymentSchema = z.object({
  amount: z.number().positive('Monto debe ser mayor a 0'),
  method: z.enum(['efectivo', 'tarjeta', 'transferencia']),
});

export const dismissPendingPaymentSchema = z.object({
  reason: z.string().min(1, 'Motivo requerido').max(200),
});

export type PendingPayment = z.infer<typeof pendingPaymentSchema>;
export type CapturePendingPayment = z.infer<typeof capturePendingPaymentSchema>;
export type DismissPendingPayment = z.infer<typeof dismissPendingPaymentSchema>;