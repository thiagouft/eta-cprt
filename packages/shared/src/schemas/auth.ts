import { z } from 'zod';

export const loginSchema = z.object({
  login: z.string().trim().min(2, 'Informe o usuário'),
  password: z.string().min(4, 'Informe a senha'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(4, 'Informe a senha atual'),
    newPassword: z.string().min(6, 'A nova senha deve ter ao menos 6 caracteres').max(100),
    confirmPassword: z.string().min(6, 'Confirme a nova senha').max(100),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'As senhas não conferem',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'A nova senha deve ser diferente da senha atual',
    path: ['newPassword'],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
