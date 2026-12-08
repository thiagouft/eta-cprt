import type { FastifyInstance } from 'fastify';
import { and, desc, eq, gte, lte } from 'drizzle-orm';
import {
  CHLORINE_ANALYSIS_NAME,
  CHLORINE_UNIT,
  createChlorineReadingSchema,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { chlorineReadings, mediaFiles, users } from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import { recordAuditLog } from '../services/audit.service.js';
import { parseEndOfDay, parseStartOfDay } from '../utils/date-range.js';

export async function chlorineRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { startDate?: string; endDate?: string } }>(
    '/chlorine',
    { preHandler: [requirePermission('viewHistory')] },
    async (request) => {
      const conditions = [];
      if (request.query.startDate) {
        conditions.push(gte(chlorineReadings.recordedAt, parseStartOfDay(request.query.startDate)));
      }
      if (request.query.endDate) {
        conditions.push(lte(chlorineReadings.recordedAt, parseEndOfDay(request.query.endDate)));
      }

      const rows = await db
        .select({
          id: chlorineReadings.id,
          recordedAt: chlorineReadings.recordedAt,
          analysis: chlorineReadings.analysis,
          result: chlorineReadings.result,
          unit: chlorineReadings.unit,
          photoId: chlorineReadings.photoId,
          operatorId: chlorineReadings.operatorId,
          operatorName: users.name,
        })
        .from(chlorineReadings)
        .innerJoin(users, eq(chlorineReadings.operatorId, users.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(chlorineReadings.recordedAt))
        .limit(200);

      return rows;
    },
  );

  app.post(
    '/chlorine',
    { preHandler: [requirePermission('operate')] },
    async (request, reply) => {
      const parsed = createChlorineReadingSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
          errors: parsed.error.flatten(),
        });
      }

      const data = parsed.data;
      const [created] = await db
        .insert(chlorineReadings)
        .values({
          operatorId: request.authUser!.id,
          recordedAt: data.recordedAt ? new Date(data.recordedAt) : new Date(),
          analysis: CHLORINE_ANALYSIS_NAME,
          result: data.result.toFixed(2),
          unit: CHLORINE_UNIT,
          photoId: data.photoId,
        })
        .returning();

      await recordAuditLog(db, {
        entityType: 'chlorine_readings',
        entityId: created.id,
        action: 'CREATE',
        actorId: request.authUser!.id,
        diff: { result: created.result, unit: created.unit },
      });

      return reply.code(201).send(created);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/chlorine/:id',
    { preHandler: [requirePermission('deleteRecords')] },
    async (request, reply) => {
      const [deleted] = await db
        .delete(chlorineReadings)
        .where(eq(chlorineReadings.id, request.params.id))
        .returning({
          id: chlorineReadings.id,
          photoId: chlorineReadings.photoId,
          recordedAt: chlorineReadings.recordedAt,
        });

      if (!deleted) {
        return reply.code(404).send({ message: 'Leitura de cloro não encontrada' });
      }

      if (deleted.photoId) {
        await db.delete(mediaFiles).where(eq(mediaFiles.id, deleted.photoId));
      }

      await recordAuditLog(db, {
        entityType: 'chlorine_readings',
        entityId: deleted.id,
        action: 'DELETE',
        actorId: request.authUser!.id,
        diff: { recordedAt: deleted.recordedAt },
      });

      return reply.send({ deleted: true, id: deleted.id });
    },
  );
}
