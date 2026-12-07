import { z } from 'zod';
import { popStepsRecordSchema } from './treatment.js';

/** Brazilian standard plate: ABC-1234 / ABC1234 or Mercosul ABC1D23 */
const PLATE_REGEX = /^[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}$/;

export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const plateSchema = z
  .string()
  .trim()
  .transform((val) => normalizePlate(val))
  .refine((val) => PLATE_REGEX.test(val), {
    message: 'Placa inválida. Use o padrão antigo (ABC1234) ou Mercosul (ABC1D23)',
  });

export const createWaterTruckSupplySchema = z.object({
  suppliedAt: z.string().datetime().optional(),
  plate: plateSchema,
  plateOcr: z.string().trim().max(20).optional().nullable(),
  plateConfirmed: z.literal(true, {
    errorMap: () => ({ message: 'Confirme que a placa confere com a foto do caminhão' }),
  }),
  truckPhotoId: z.string().uuid('Foto frontal do caminhão é obrigatória'),
  estimatedVolume: z.coerce.number().positive('Volume estimado deve ser maior que zero'),
  tankVolume: z.coerce.number().positive('Volume do tanque deve ser maior que zero'),
  driverId: z.string().uuid('Selecione o motorista'),
  driverSignatureId: z.string().uuid('Assinatura do motorista é obrigatória'),
  popSteps: popStepsRecordSchema,
  observation: z.string().trim().max(1000).optional().nullable(),
});

export const editWaterTruckSupplySchema = z.object({
  suppliedAt: z.string().datetime().optional(),
  plate: plateSchema.optional(),
  estimatedVolume: z.coerce.number().positive().optional(),
  tankVolume: z.coerce.number().positive().optional(),
  driverId: z.string().uuid().optional(),
  observation: z.string().trim().max(1000).optional().nullable(),
});

export type CreateWaterTruckSupplyInput = z.infer<typeof createWaterTruckSupplySchema>;
export type EditWaterTruckSupplyInput = z.infer<typeof editWaterTruckSupplySchema>;
