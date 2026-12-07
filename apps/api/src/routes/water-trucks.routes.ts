import type { FastifyInstance } from 'fastify';
import { and, desc, eq, gte, ilike, inArray, lte } from 'drizzle-orm';
import { createWaterTruckSupplySchema, editWaterTruckSupplySchema } from '@controle-eta/shared';
import { db } from '../db/index.js';
import { employees, mediaFiles, users, waterTruckSupplies } from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import { recordAuditLog } from '../services/audit.service.js';
import { parseEndOfDay, parseStartOfDay } from '../utils/date-range.js';

export async function waterTrucksRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { startDate?: string; endDate?: string; plate?: string } }>(
    '/water-trucks',
    { preHandler: [requirePermission('viewHistory')] },
    async (request) => {
      const conditions = [];
      if (request.query.startDate) {
        conditions.push(gte(waterTruckSupplies.suppliedAt, parseStartOfDay(request.query.startDate)));
      }
      if (request.query.endDate) {
        conditions.push(lte(waterTruckSupplies.suppliedAt, parseEndOfDay(request.query.endDate)));
      }
      if (request.query.plate?.trim()) {
        conditions.push(ilike(waterTruckSupplies.plate, `%${request.query.plate.trim()}%`));
      }

      const rows = await db
        .select({
          id: waterTruckSupplies.id,
          suppliedAt: waterTruckSupplies.suppliedAt,
          plate: waterTruckSupplies.plate,
          plateOcr: waterTruckSupplies.plateOcr,
          truckPhotoId: waterTruckSupplies.truckPhotoId,
          estimatedVolume: waterTruckSupplies.estimatedVolume,
          tankVolume: waterTruckSupplies.tankVolume,
          driverId: waterTruckSupplies.driverId,
          driverName: employees.name,
          driverChapa: employees.chapa,
          driverSignatureId: waterTruckSupplies.driverSignatureId,
          popSteps: waterTruckSupplies.popSteps,
          observation: waterTruckSupplies.observation,
          operatorId: waterTruckSupplies.operatorId,
          operatorName: users.name,
        })
        .from(waterTruckSupplies)
        .innerJoin(users, eq(waterTruckSupplies.operatorId, users.id))
        .innerJoin(employees, eq(waterTruckSupplies.driverId, employees.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(waterTruckSupplies.suppliedAt))
        .limit(200);

      return rows;
    },
  );

  app.post(
    '/water-trucks',
    { preHandler: [requirePermission('operate')] },
    async (request, reply) => {
      const parsed = createWaterTruckSupplySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const data = parsed.data;
      const [created] = await db
        .insert(waterTruckSupplies)
        .values({
          operatorId: request.authUser!.id,
          suppliedAt: data.suppliedAt ? new Date(data.suppliedAt) : new Date(),
          plate: data.plate,
          plateOcr: data.plateOcr ?? null,
          truckPhotoId: data.truckPhotoId,
          estimatedVolume: String(data.estimatedVolume),
          tankVolume: String(data.tankVolume),
          driverId: data.driverId,
          driverSignatureId: data.driverSignatureId,
          popSteps: data.popSteps,
          observation: data.observation ?? null,
        })
        .returning();

      await recordAuditLog(db, {
        entityType: 'water_truck_supplies',
        entityId: created.id,
        action: 'CREATE',
        actorId: request.authUser!.id,
        diff: { plate: data.plate, estimatedVolume: data.estimatedVolume },
      });

      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/water-trucks/:id',
    { preHandler: [requirePermission('editRecords')] },
    async (request, reply) => {
      const parsed = editWaterTruckSupplySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const data = parsed.data;
      const updatePayload: Record<string, unknown> = {
        updatedAt: new Date(),
        updatedBy: request.authUser!.id,
      };
      if (data.suppliedAt) updatePayload.suppliedAt = new Date(data.suppliedAt);
      if (data.plate) updatePayload.plate = data.plate;
      if (data.estimatedVolume !== undefined)
        updatePayload.estimatedVolume = String(data.estimatedVolume);
      if (data.tankVolume !== undefined) updatePayload.tankVolume = String(data.tankVolume);
      if (data.driverId) updatePayload.driverId = data.driverId;
      if (data.observation !== undefined) updatePayload.observation = data.observation;

      const [updated] = await db
        .update(waterTruckSupplies)
        .set(updatePayload)
        .where(eq(waterTruckSupplies.id, request.params.id))
        .returning();

      if (!updated) {
        return reply.code(404).send({ message: 'Abastecimento não encontrado' });
      }

      await recordAuditLog(db, {
        entityType: 'water_truck_supplies',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: data,
      });

      return reply.send(updated);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/water-trucks/:id',
    { preHandler: [requirePermission('deleteRecords')] },
    async (request, reply) => {
      const [deleted] = await db
        .delete(waterTruckSupplies)
        .where(eq(waterTruckSupplies.id, request.params.id))
        .returning({
          id: waterTruckSupplies.id,
          plate: waterTruckSupplies.plate,
          truckPhotoId: waterTruckSupplies.truckPhotoId,
          driverSignatureId: waterTruckSupplies.driverSignatureId,
        });

      if (!deleted) {
        return reply.code(404).send({ message: 'Abastecimento não encontrado' });
      }

      const mediaIds = [deleted.truckPhotoId, deleted.driverSignatureId].filter(
        (id): id is string => Boolean(id),
      );
      if (mediaIds.length > 0) {
        await db.delete(mediaFiles).where(inArray(mediaFiles.id, mediaIds));
      }

      await recordAuditLog(db, {
        entityType: 'water_truck_supplies',
        entityId: deleted.id,
        action: 'DELETE',
        actorId: request.authUser!.id,
        diff: { plate: deleted.plate },
      });

      return reply.send({ deleted: true, id: deleted.id });
    },
  );
}
