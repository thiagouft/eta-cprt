import type { FastifyInstance } from 'fastify';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import {
  calculateConsumption,
  editTreatmentSchema,
  finishTreatmentSchema,
  startTreatmentSchema,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { mediaFiles, users, waterTreatments } from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import { recordAuditLog } from '../services/audit.service.js';
import { parseEndOfDay, parseStartOfDay } from '../utils/date-range.js';

export async function treatmentsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { startDate?: string; endDate?: string; status?: string } }>(
    '/treatments',
    { preHandler: [requirePermission('viewHistory')] },
    async (request) => {
      const conditions = [];
      if (request.query.startDate) {
        conditions.push(gte(waterTreatments.startedAt, parseStartOfDay(request.query.startDate)));
      }
      if (request.query.endDate) {
        conditions.push(lte(waterTreatments.startedAt, parseEndOfDay(request.query.endDate)));
      }
      if (request.query.status === 'EM_ANDAMENTO' || request.query.status === 'CONCLUIDO') {
        conditions.push(eq(waterTreatments.status, request.query.status));
      }

      const rows = await db
        .select({
          id: waterTreatments.id,
          status: waterTreatments.status,
          startedAt: waterTreatments.startedAt,
          finishedAt: waterTreatments.finishedAt,
          initialReading: waterTreatments.initialReading,
          initialReadingOcr: waterTreatments.initialReadingOcr,
          initialPhotoId: waterTreatments.initialPhotoId,
          finalReading: waterTreatments.finalReading,
          finalReadingOcr: waterTreatments.finalReadingOcr,
          finalPhotoId: waterTreatments.finalPhotoId,
          consumption: waterTreatments.consumption,
          popSteps: waterTreatments.popSteps,
          observation: waterTreatments.observation,
          operatorId: waterTreatments.operatorId,
          operatorName: users.name,
        })
        .from(waterTreatments)
        .innerJoin(users, eq(waterTreatments.operatorId, users.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(waterTreatments.startedAt))
        .limit(200);

      return rows;
    },
  );

  app.get('/treatments/active', { preHandler: [requirePermission('operate')] }, async () => {
    const [active] = await db
      .select({
        id: waterTreatments.id,
        status: waterTreatments.status,
        startedAt: waterTreatments.startedAt,
        initialReading: waterTreatments.initialReading,
        initialPhotoId: waterTreatments.initialPhotoId,
        popSteps: waterTreatments.popSteps,
        observation: waterTreatments.observation,
        operatorName: users.name,
      })
      .from(waterTreatments)
      .innerJoin(users, eq(waterTreatments.operatorId, users.id))
      .where(eq(waterTreatments.status, 'EM_ANDAMENTO'))
      .orderBy(desc(waterTreatments.startedAt))
      .limit(1);

    return { active: active ?? null };
  });

  app.post(
    '/treatments/start',
    { preHandler: [requirePermission('operate')] },
    async (request, reply) => {
      const parsed = startTreatmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const data = parsed.data;
      const [created] = await db
        .insert(waterTreatments)
        .values({
          operatorId: request.authUser!.id,
          status: 'EM_ANDAMENTO',
          startedAt: data.startedAt ? new Date(data.startedAt) : new Date(),
          initialReading: String(data.initialReading),
          initialReadingOcr: data.initialReadingOcr != null ? String(data.initialReadingOcr) : null,
          initialPhotoId: data.initialPhotoId,
          popSteps: data.popSteps,
          observation: data.observation ?? null,
        })
        .returning();

      await recordAuditLog(db, {
        entityType: 'water_treatments',
        entityId: created.id,
        action: 'CREATE',
        actorId: request.authUser!.id,
        diff: { initialReading: data.initialReading },
      });

      return reply.code(201).send(created);
    },
  );

  app.post<{ Params: { id: string } }>(
    '/treatments/:id/finish',
    { preHandler: [requirePermission('operate')] },
    async (request, reply) => {
      const parsed = finishTreatmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const [existing] = await db
        .select()
        .from(waterTreatments)
        .where(eq(waterTreatments.id, request.params.id))
        .limit(1);

      if (!existing) {
        return reply.code(404).send({ message: 'Tratamento não encontrado' });
      }
      if (existing.status === 'CONCLUIDO') {
        return reply.code(400).send({ message: 'Este tratamento já foi concluído' });
      }

      const initialVal = Number(existing.initialReading);
      const finalVal = parsed.data.finalReading;

      if (finalVal < initialVal) {
        return reply.code(400).send({
          message: `A medição final (${finalVal}) não pode ser menor que a medição inicial (${initialVal}).`,
        });
      }

      const consumption = calculateConsumption(initialVal, finalVal);
      const mergedPopSteps = { ...(existing.popSteps ?? {}), ...parsed.data.popSteps };

      const [updated] = await db
        .update(waterTreatments)
        .set({
          status: 'CONCLUIDO',
          finishedAt: parsed.data.finishedAt ? new Date(parsed.data.finishedAt) : new Date(),
          finalReading: String(finalVal),
          finalReadingOcr:
            parsed.data.finalReadingOcr != null ? String(parsed.data.finalReadingOcr) : null,
          finalPhotoId: parsed.data.finalPhotoId,
          consumption: String(consumption),
          popSteps: mergedPopSteps,
          observation: parsed.data.observation ?? existing.observation,
          updatedAt: new Date(),
          updatedBy: request.authUser!.id,
        })
        .where(eq(waterTreatments.id, existing.id))
        .returning();

      await recordAuditLog(db, {
        entityType: 'water_treatments',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: { status: 'CONCLUIDO', finalReading: finalVal, consumption },
      });

      return reply.send(updated);
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/treatments/:id',
    { preHandler: [requirePermission('editRecords')] },
    async (request, reply) => {
      const parsed = editTreatmentSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const [existing] = await db
        .select()
        .from(waterTreatments)
        .where(eq(waterTreatments.id, request.params.id))
        .limit(1);

      if (!existing) {
        return reply.code(404).send({ message: 'Tratamento não encontrado' });
      }

      const nextInitial = parsed.data.initialReading ?? Number(existing.initialReading);
      const nextFinal =
        parsed.data.finalReading !== undefined
          ? parsed.data.finalReading
          : existing.finalReading !== null
            ? Number(existing.finalReading)
            : null;

      if (nextFinal !== null && nextFinal < nextInitial) {
        return reply.code(400).send({
          message: 'A medição final não pode ser menor que a medição inicial',
        });
      }

      const nextConsumption =
        nextFinal !== null ? String(calculateConsumption(nextInitial, nextFinal)) : null;

      const [updated] = await db
        .update(waterTreatments)
        .set({
          startedAt: parsed.data.startedAt ? new Date(parsed.data.startedAt) : existing.startedAt,
          finishedAt:
            parsed.data.finishedAt !== undefined
              ? parsed.data.finishedAt
                ? new Date(parsed.data.finishedAt)
                : null
              : existing.finishedAt,
          initialReading: String(nextInitial),
          finalReading: nextFinal !== null ? String(nextFinal) : null,
          consumption: nextConsumption,
          observation:
            parsed.data.observation !== undefined ? parsed.data.observation : existing.observation,
          updatedAt: new Date(),
          updatedBy: request.authUser!.id,
        })
        .where(eq(waterTreatments.id, existing.id))
        .returning();

      await recordAuditLog(db, {
        entityType: 'water_treatments',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: parsed.data,
      });

      return reply.send(updated);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/treatments/:id',
    { preHandler: [requirePermission('deleteRecords')] },
    async (request, reply) => {
      const [deleted] = await db
        .delete(waterTreatments)
        .where(eq(waterTreatments.id, request.params.id))
        .returning({
          id: waterTreatments.id,
          initialPhotoId: waterTreatments.initialPhotoId,
          finalPhotoId: waterTreatments.finalPhotoId,
          startedAt: waterTreatments.startedAt,
        });

      if (!deleted) {
        return reply.code(404).send({ message: 'Tratamento não encontrado' });
      }

      const photoIds = [deleted.initialPhotoId, deleted.finalPhotoId].filter(
        (id): id is string => Boolean(id),
      );
      if (photoIds.length > 0) {
        await db.delete(mediaFiles).where(inArray(mediaFiles.id, photoIds));
      }

      await recordAuditLog(db, {
        entityType: 'water_treatments',
        entityId: deleted.id,
        action: 'DELETE',
        actorId: request.authUser!.id,
        diff: { startedAt: deleted.startedAt },
      });

      return reply.send({ deleted: true, id: deleted.id });
    },
  );
}
