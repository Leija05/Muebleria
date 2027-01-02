import { z } from 'zod';

export const customerSchema = z.object({
  id: z.string(),
  name: z.string().min(2).max(100),
  phone: z.string().min(10).max(20),
  address: z.string().max(200).optional(),
  neighborhood: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  references_text: z.string().max(500).optional(),
  id_checked: z.boolean().default(false),
  credit_approved: z.boolean().default(false),
  credit_limit: z.number().min(0).default(0),
  balance: z.number().default(0),
  overdue: z.number().default(0),
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
});

export const createCustomerSchema = customerSchema.omit({
  id: true,
  balance: true,
  overdue: true,
  created_at: true,
  updated_at: true,
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const customerCreditSchema = z.object({
  id_checked: z.boolean(),
  credit_approved: z.boolean(),
  credit_limit: z.number().min(0),
});

export type Customer = z.infer<typeof customerSchema>;
export type CreateCustomer = z.infer<typeof createCustomerSchema>;
export type UpdateCustomer = z.infer<typeof updateCustomerSchema>;
export type CustomerCredit = z.infer<typeof customerCreditSchema>;