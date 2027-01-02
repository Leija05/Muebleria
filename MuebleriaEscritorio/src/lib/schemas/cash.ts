import { z } from 'zod';

export const cashEntrySchema = z.object({
  id: z.string(),
  folio: z.string().optional(),
  concept: z.string(),
  method: z.enum(['efectivo', 'tarjeta', 'transferencia']),
  amount: z.number().positive(),
  user_name: z.string(),
  created_at: z.string().datetime(),
});

export const cashSummarySchema = z.object({
  expected: z.number(),
  income: z.array(cashEntrySchema),
  expenses: z.array(cashEntrySchema),
  closing: z.object({
    counted: z.number(),
    expected: z.number(),
    difference: z.number(),
    user_name: z.string(),
    created_at: z.string().datetime(),
  }).nullable(),
});

export const createExpenseSchema = z.object({
  concept: z.string().min(1, 'Concepto requerido').max(100),
  amount: z.number().positive('Monto debe ser mayor a 0'),
  method: z.enum(['efectivo', 'tarjeta', 'transferencia']),
});

export const closeCashSchema = z.object({
  counted: z.number().min(0, 'El efectivo contado no puede ser negativo'),
});

export type CashEntry = z.infer<typeof cashEntrySchema>;
export type CashSummary = z.infer<typeof cashSummarySchema>;
export type CreateExpense = z.infer<typeof createExpenseSchema>;
export type CloseCash = z.infer<typeof closeCashSchema>;