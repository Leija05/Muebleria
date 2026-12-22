import { z } from 'zod';

export const userSchema = z.object({
  id: z.string(),
  username: z.string().min(3).max(50),
  name: z.string().min(2).max(100),
  role: z.enum(['admin', 'vendedor', 'cobrador', 'repartidor', 'bodega']),
  commission_pct: z.number().min(0).max(100).default(0),
  active: z.boolean().default(true),
  created_at: z.string().datetime().optional(),
  updated_at: z.string().datetime().optional(),
});

export const createUserSchema = userSchema.omit({ id: true, created_at: true, updated_at: true }).extend({
  password: z.string().min(8).max(100),
});

export const updateUserSchema = createUserSchema.partial().extend({
  password: z.string().min(8).max(100).optional(),
});

export const userCredentialsSchema = z.object({
  username: z.string().min(1, 'Usuario requerido'),
  password: z.string().min(1, 'Contraseña requerida'),
});

export type User = z.infer<typeof userSchema>;
export type CreateUser = z.infer<typeof createUserSchema>;
export type UpdateUser = z.infer<typeof updateUserSchema>;
export type UserCredentials = z.infer<typeof userCredentialsSchema>;