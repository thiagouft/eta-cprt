import type { FastifyInstance } from 'fastify';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { createEmployeeSchema, updateEmployeeSchema } from '@controle-eta/shared';
import { db } from '../db/index.js';
import { employees } from '../db/schema.js';
import { authenticate, requirePermission } from '../plugins/auth.js';
import { importEmployeesFromSpreadsheet } from '../services/employee-import.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function employeesRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { search?: string; activeOnly?: string; limit?: string } }>(
    '/employees',
    { preHandler: [authenticate] },
    async (request) => {
      const search = request.query.search?.trim();
      const activeOnly = request.query.activeOnly === 'true';
      const limit = Math.min(Number(request.query.limit ?? 50) || 50, 200);

      const conditions = [];
      if (activeOnly) conditions.push(eq(employees.active, true));
      if (search) {
        conditions.push(
          or(
            ilike(employees.chapa, `%${search}%`),
            ilike(employees.name, `%${search}%`),
            ilike(employees.roleTitle, `%${search}%`),
          ),
        );
      }

      const rows = await db
        .select()
        .from(employees)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(asc(employees.name))
        .limit(limit);

      return rows;
    },
  );

  app.post(
    '/employees',
    { preHandler: [requirePermission('manageEmployees')] },
    async (request, reply) => {
      const parsed = createEmployeeSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      try {
        const [created] = await db.insert(employees).values(parsed.data).returning();
        await recordAuditLog(db, {
          entityType: 'employees',
          entityId: created.id,
          action: 'CREATE',
          actorId: request.authUser!.id,
          diff: { chapa: created.chapa, name: created.name },
        });
        return reply.code(201).send(created);
      } catch (err: unknown) {
        const pgErr = err as { code?: string };
        if (pgErr.code === '23505') {
          return reply.code(409).send({ message: 'Matrícula (Chapa) já cadastrada' });
        }
        throw err;
      }
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/employees/:id',
    { preHandler: [requirePermission('manageEmployees')] },
    async (request, reply) => {
      const parsed = updateEmployeeSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
      }

      const [updated] = await db
        .update(employees)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(employees.id, request.params.id))
        .returning();

      if (!updated) {
        return reply.code(404).send({ message: 'Colaborador não encontrado' });
      }

      await recordAuditLog(db, {
        entityType: 'employees',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: parsed.data,
      });

      return reply.send(updated);
    },
  );

  app.post(
    '/employees/import',
    { preHandler: [requirePermission('manageEmployees')] },
    async (request, reply) => {
      const file = await request.file();
      if (!file) {
        return reply.code(400).send({ message: 'Envie um arquivo .XLS ou .XLSX' });
      }

      const buffer = await file.toBuffer();
      const summary = await importEmployeesFromSpreadsheet(db, buffer);

      return reply.send({
        message: 'Importação concluída com sucesso',
        summary,
      });
    },
  );
}
