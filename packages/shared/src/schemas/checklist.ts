import { z } from 'zod';
import { CHECKLIST_QUESTIONS, CHECKLIST_QUESTIONS_MAP } from '../constants/checklist.js';

export const checklistItemAnswerSchema = z.object({
  itemCode: z.string().min(1),
  answer: z.boolean(),
  equipmentName: z.string().trim().max(200).optional().nullable(),
  defectDescription: z.string().trim().max(500).optional().nullable(),
  observation: z.string().trim().max(1000).optional().nullable(),
});

export const createChecklistSchema = z
  .object({
    recordedAt: z.string().datetime().optional(),
    items: z.array(checklistItemAnswerSchema).length(
      CHECKLIST_QUESTIONS.length,
      `O checklist deve conter exatamente ${CHECKLIST_QUESTIONS.length} itens respondidos`,
    ),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();

    data.items.forEach((item, index) => {
      const def = CHECKLIST_QUESTIONS_MAP.get(item.itemCode);
      if (!def) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'itemCode'],
          message: `Item desconhecido: ${item.itemCode}`,
        });
        return;
      }

      if (seen.has(item.itemCode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'itemCode'],
          message: `Item duplicado: ${item.itemCode}`,
        });
        return;
      }
      seen.add(item.itemCode);

      const isNonConformity = item.answer === def.triggerObservationOn;
      if (isNonConformity) {
        if (def.hasEquipmentSubfields) {
          if (!item.equipmentName || item.equipmentName.trim().length < 2) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['items', index, 'equipmentName'],
              message: 'Informe qual equipamento apresenta mau funcionamento (1.1)',
            });
          }
          if (!item.defectDescription || item.defectDescription.trim().length < 2) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['items', index, 'defectDescription'],
              message: 'Informe qual defeito foi identificado (1.2)',
            });
          }
        } else if (!item.observation || item.observation.trim().length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['items', index, 'observation'],
            message: 'Observação obrigatória para explicar a não conformidade',
          });
        }
      }
    });
  });

export const updateChecklistSchema = createChecklistSchema;

export type ChecklistItemAnswerInput = z.infer<typeof checklistItemAnswerSchema>;
export type CreateChecklistInput = z.infer<typeof createChecklistSchema>;
