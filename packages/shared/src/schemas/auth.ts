import { z } from 'zod';

export const loginSchema = z.object({
  login: z.string().trim().min(2, 'Informe o usuário'),
  password: z.string().min(4, 'Informe a senha'),
});

export type LoginInput = z.infer<typeof loginSchema>;
