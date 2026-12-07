import { z } from 'zod';

export const popStepsRecordSchema = z.record(z.string(), z.string().datetime());

export const startTreatmentSchema = z.object({
  startedAt: z.string().datetime().optional(),
  initialReading: z.coerce
    .number()
    .int('A medição inicial deve ser um número inteiro (sem vírgula)')
    .min(0, 'Medição inicial deve ser maior ou igual a zero'),
  initialReadingOcr: z.coerce.number().int().min(0).optional().nullable(),
  initialPhotoId: z.string().uuid('Foto da medição inicial é obrigatória'),
  readingConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'Confirme que a medição inicial confere com o hidrômetro' }),
  }),
  popSteps: popStepsRecordSchema,
  observation: z.string().trim().max(1000).optional().nullable(),
});

export const finishTreatmentSchema = z.object({
  finishedAt: z.string().datetime().optional(),
  finalReading: z.coerce
    .number()
    .int('A medição final deve ser um número inteiro (sem vírgula)')
    .min(0, 'Medição final deve ser maior ou igual a zero'),
  finalReadingOcr: z.coerce.number().int().min(0).optional().nullable(),
  finalPhotoId: z.string().uuid('Foto da medição final é obrigatória'),
  readingConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'Confirme que a medição final confere com o hidrômetro' }),
  }),
  popSteps: popStepsRecordSchema,
  observation: z.string().trim().max(1000).optional().nullable(),
});

export const editTreatmentSchema = z
  .object({
    startedAt: z.string().datetime().optional(),
    finishedAt: z.string().datetime().optional().nullable(),
    initialReading: z.coerce
      .number()
      .int('A medição inicial deve ser um número inteiro')
      .min(0)
      .optional(),
    finalReading: z.coerce
      .number()
      .int('A medição final deve ser um número inteiro')
      .min(0)
      .optional()
      .nullable(),
    observation: z.string().trim().max(1000).optional().nullable(),
  })
  .refine(
    (data) => {
      if (data.initialReading != null && data.finalReading != null) {
        return data.finalReading >= data.initialReading;
      }
      return true;
    },
    {
      message: 'A medição final não pode ser menor que a medição inicial',
      path: ['finalReading'],
    },
  );

export function calculateConsumption(initialReading: number, finalReading: number): number {
  if (finalReading < initialReading) {
    throw new Error('Medição final não pode ser menor que a medição inicial');
  }
  return Math.trunc(finalReading - initialReading);
}

export type StartTreatmentInput = z.infer<typeof startTreatmentSchema>;
export type FinishTreatmentInput = z.infer<typeof finishTreatmentSchema>;
export type EditTreatmentInput = z.infer<typeof editTreatmentSchema>;
