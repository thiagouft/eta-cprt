import type { FastifyInstance } from 'fastify';
import { and, desc, eq, gte, lte } from 'drizzle-orm';
import {
  CHECKLIST_QUESTIONS_MAP,
  createChecklistSchema,
  updateChecklistSchema,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { dailyChecklistItems, dailyChecklists, users } from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import { recordAuditLog } from '../services/audit.service.js';
import { parseEndOfDay, parseStartOfDay } from '../utils/date-range.js';

export async function checklistsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { startDate?: string; endDate?: string; nonConformityOnly?: string } }>(
    '/checklists',
    { preHandler: [requirePermission('viewHistory')] },
    async (request) => {
      const conditions = [];
      if (request.query.startDate) {
        conditions.push(gte(dailyChecklists.recordedAt, parseStartOfDay(request.query.startDate)));
      }
      if (request.query.endDate) {
        conditions.push(lte(dailyChecklists.recordedAt, parseEndOfDay(request.query.endDate)));
      }
      if (request.query.nonConformityOnly === 'true') {
        conditions.push(eq(dailyChecklists.hasNonConformity, true));
      }

      const rows = await db
        .select({
          id: dailyChecklists.id,
          recordedAt: dailyChecklists.recordedAt,
          hasNonConformity: dailyChecklists.hasNonConformity,
          operatorId: dailyChecklists.operatorId,
          operatorName: users.name,
          updatedAt: dailyChecklists.updatedAt,
        })
        .from(dailyChecklists)
        .innerJoin(users, eq(dailyChecklists.operatorId, users.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(dailyChecklists.recordedAt))
        .limit(200);

      return rows;
    },
  );

  app.get<{ Params: { id: string } }>(
    '/checklists/:id',
    { preHandler: [requirePermission('viewHistory')] },
    async (request, reply) => {
      const [header] = await db
        .select({
          id: dailyChecklists.id,
          recordedAt: dailyChecklists.recordedAt,
          hasNonConformity: dailyChecklists.hasNonConformity,
          operatorId: dailyChecklists.operatorId,
          operatorName: users.name,
        })
        .from(dailyChecklists)
        .innerJoin(users, eq(dailyChecklists.operatorId, users.id))
        .where(eq(dailyChecklists.id, request.params.id))
        .limit(1);

      if (!header) {
        return reply.code(404).send({ message: 'Checklist não encontrado' });
      }

      const items = await db
        .select()
        .from(dailyChecklistItems)
        .where(eq(dailyChecklistItems.checklistId, header.id));

      return { ...header, items };
    },
  );

  app.post(
    '/checklists',
    { preHandler: [requirePermission('operate')] },
    async (request, reply) => {
      const parsed = createChecklistSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const preparedItems = parsed.data.items.map((item) => {
        const def = CHECKLIST_QUESTIONS_MAP.get(item.itemCode)!;
        const isNonConformity = item.answer === def.triggerObservationOn;
        return {
          section: def.section,
          itemCode: def.code,
          questionText: def.question,
          answer: item.answer,
          isNonConformity,
          equipmentName: isNonConformity ? (item.equipmentName ?? null) : null,
          defectDescription: isNonConformity ? (item.defectDescription ?? null) : null,
          observation: isNonConformity ? (item.observation ?? null) : null,
        };
      });

      const hasNonConformity = preparedItems.some((i) => i.isNonConformity);

      const created = await db.transaction(async (tx) => {
        const [checklist] = await tx
          .insert(dailyChecklists)
          .values({
            operatorId: request.authUser!.id,
            recordedAt: parsed.data.recordedAt ? new Date(parsed.data.recordedAt) : new Date(),
            hasNonConformity,
          })
          .returning();

        await tx
          .insert(dailyChecklistItems)
          .values(preparedItems.map((i) => ({ ...i, checklistId: checklist.id })));

        return checklist;
      });

      await recordAuditLog(db, {
        entityType: 'daily_checklists',
        entityId: created.id,
        action: 'CREATE',
        actorId: request.authUser!.id,
        diff: { hasNonConformity },
      });

      return reply.code(201).send(created);
    },
  );

  app.put<{ Params: { id: string } }>(
    '/checklists/:id',
    { preHandler: [requirePermission('editRecords')] },
    async (request, reply) => {
      const parsed = updateChecklistSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const preparedItems = parsed.data.items.map((item) => {
        const def = CHECKLIST_QUESTIONS_MAP.get(item.itemCode)!;
        const isNonConformity = item.answer === def.triggerObservationOn;
        return {
          section: def.section,
          itemCode: def.code,
          questionText: def.question,
          answer: item.answer,
          isNonConformity,
          equipmentName: isNonConformity ? (item.equipmentName ?? null) : null,
          defectDescription: isNonConformity ? (item.defectDescription ?? null) : null,
          observation: isNonConformity ? (item.observation ?? null) : null,
        };
      });

      const hasNonConformity = preparedItems.some((i) => i.isNonConformity);

      const updated = await db.transaction(async (tx) => {
        const [checklist] = await tx
          .update(dailyChecklists)
          .set({
            hasNonConformity,
            updatedAt: new Date(),
            updatedBy: request.authUser!.id,
          })
          .where(eq(dailyChecklists.id, request.params.id))
          .returning();

        if (!checklist) return null;

        await tx
          .delete(dailyChecklistItems)
          .where(eq(dailyChecklistItems.checklistId, checklist.id));

        await tx
          .insert(dailyChecklistItems)
          .values(preparedItems.map((i) => ({ ...i, checklistId: checklist.id })));

        return checklist;
      });

      if (!updated) {
        return reply.code(404).send({ message: 'Checklist não encontrado' });
      }

      await recordAuditLog(db, {
        entityType: 'daily_checklists',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: { hasNonConformity },
      });

      return reply.send(updated);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/checklists/:id',
    { preHandler: [requirePermission('deleteRecords')] },
    async (request, reply) => {
      const [deleted] = await db
        .delete(dailyChecklists)
        .where(eq(dailyChecklists.id, request.params.id))
        .returning({ id: dailyChecklists.id, recordedAt: dailyChecklists.recordedAt });

      if (!deleted) {
        return reply.code(404).send({ message: 'Check-list não encontrado' });
      }

      await recordAuditLog(db, {
        entityType: 'daily_checklists',
        entityId: deleted.id,
        action: 'DELETE',
        actorId: request.authUser!.id,
        diff: { recordedAt: deleted.recordedAt },
      });

      return reply.send({ deleted: true, id: deleted.id });
    },
  );
}
