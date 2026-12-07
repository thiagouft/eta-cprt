import { z } from 'zod';

export const createEmployeeSchema = z.object({
  chapa: z.string().trim().min(1, 'Matrícula (Chapa) é obrigatória').max(40),
  name: z.string().trim().min(2, 'Nome é obrigatório').max(200),
  roleTitle: z.string().trim().min(2, 'Função é obrigatória').max(150),
  active: z.boolean().default(true),
});

export const updateEmployeeSchema = z.object({
  chapa: z.string().trim().min(1).max(40).optional(),
  name: z.string().trim().min(2).max(200).optional(),
  roleTitle: z.string().trim().min(2).max(150).optional(),
  active: z.boolean().optional(),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
