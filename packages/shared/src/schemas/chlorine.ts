import { z } from 'zod';

export const CHLORINE_ANALYSIS_NAME = 'Cloro Residual Livre';
export const CHLORINE_UNIT = 'mg/L';

export const createChlorineReadingSchema = z.object({
  recordedAt: z.string().datetime().optional(),
  photoId: z.string().uuid('Adicione a foto da análise primeiro'),
  result: z.preprocess(
    (val) => {
      if (typeof val === 'string') {
        const normalized = val.trim().replace(',', '.');
        return normalized === '' ? undefined : Number(normalized);
      }
      return val;
    },
    z
      .number({ invalid_type_error: 'Informe o valor numérico do resultado' })
      .min(0, 'O resultado deve ser maior ou igual a zero')
      .max(999.99, 'Valor inválido'),
  ),
});

export type CreateChlorineReadingInput = z.infer<typeof createChlorineReadingSchema>;
