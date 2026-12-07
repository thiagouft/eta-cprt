import { z } from 'zod';

export const userPermissionsSchema = z.object({
  operate: z.boolean(),
  viewHistory: z.boolean(),
  editRecords: z.boolean(),
  deleteRecords: z.boolean(),
  exportReports: z.boolean(),
  manageEmployees: z.boolean(),
  manageUsers: z.boolean(),
});

export const createProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nome do perfil é obrigatório').max(100),
  description: z.string().trim().max(255).optional().nullable(),
  permissions: userPermissionsSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nome do perfil é obrigatório').max(100).optional(),
  description: z.string().trim().max(255).optional().nullable(),
  permissions: userPermissionsSchema.optional(),
});

export type CreateProfileInput = z.infer<typeof createProfileSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
