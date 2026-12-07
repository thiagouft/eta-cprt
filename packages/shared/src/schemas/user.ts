import { z } from 'zod';
import { USER_ROLES } from '../constants/permissions.js';

export const permissionsOverrideSchema = z
  .object({
    operate: z.boolean().optional(),
    viewHistory: z.boolean().optional(),
    editRecords: z.boolean().optional(),
    deleteRecords: z.boolean().optional(),
    exportReports: z.boolean().optional(),
    manageEmployees: z.boolean().optional(),
    manageUsers: z.boolean().optional(),
  })
  .optional()
  .nullable();

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Usuário deve ter ao menos 3 caracteres')
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Use apenas letras, números, ponto, traço ou sublinhado'),
  name: z.string().trim().min(2, 'Nome é obrigatório').max(150),
  password: z.string().min(6, 'Senha deve ter ao menos 6 caracteres').max(100),
  role: z.enum(USER_ROLES).default('OPERATOR'),
  profileId: z.string().uuid('Selecione um perfil válido').optional().nullable(),
  permissions: permissionsOverrideSchema,
  active: z.boolean().default(true),
});

export const updateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/)
    .optional(),
  name: z.string().trim().min(2).max(150).optional(),
  password: z.string().min(6).max(100).optional(),
  role: z.enum(USER_ROLES).optional(),
  profileId: z.string().uuid().optional().nullable(),
  permissions: permissionsOverrideSchema,
  active: z.boolean().optional(),
});

export const resetUserPasswordSchema = z.object({
  password: z.string().min(6, 'A senha provisória deve ter ao menos 6 caracteres').max(100),
  mustChangePassword: z.boolean().default(true),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ResetUserPasswordInput = z.infer<typeof resetUserPasswordSchema>;
