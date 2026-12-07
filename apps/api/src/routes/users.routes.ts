import type { FastifyInstance } from 'fastify';
import { desc, eq } from 'drizzle-orm';
import {
  createUserSchema,
  resetUserPasswordSchema,
  resolvePermissions,
  updateUserSchema,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import { hashPassword } from '../services/password.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function usersRoutes(app: FastifyInstance) {
  app.get('/users', { preHandler: [requirePermission('manageUsers')] }, async () => {
    const rows = await db.select().from(users).orderBy(desc(users.createdAt));
    return rows.map((u) => ({
      id: u.id,
      username: u.username,
      name: u.name,
      role: u.role,
      permissions: resolvePermissions(u.role, u.permissions),
      permissionOverrides: u.permissions ?? {},
      mustChangePassword: u.mustChangePassword,
      active: u.active,
      createdAt: u.createdAt,
    }));
  });

  app.post('/users', { preHandler: [requirePermission('manageUsers')] }, async (request, reply) => {
    const parsed = createUserSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        errors: parsed.error.flatten(),
      });
    }

    const data = parsed.data;
    const passwordHash = await hashPassword(data.password);

    try {
      const [created] = await db
        .insert(users)
        .values({
          username: data.username,
          name: data.name,
          passwordHash,
          role: data.role,
          permissions: data.permissions ?? null,
          mustChangePassword: true,
          active: data.active,
        })
        .returning();

      await recordAuditLog(db, {
        entityType: 'users',
        entityId: created.id,
        action: 'CREATE',
        actorId: request.authUser!.id,
        diff: { username: created.username, role: created.role },
      });

      return reply.code(201).send({
        id: created.id,
        username: created.username,
        name: created.name,
        role: created.role,
        permissions: resolvePermissions(created.role, created.permissions),
        mustChangePassword: created.mustChangePassword,
        active: created.active,
      });
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        return reply.code(409).send({ message: 'Nome de usuário já cadastrado' });
      }
      throw err;
    }
  });

  app.patch<{ Params: { id: string } }>(
    '/users/:id',
    { preHandler: [requirePermission('manageUsers')] },
    async (request, reply) => {
      const parsed = updateUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
          errors: parsed.error.flatten(),
        });
      }

      const data = parsed.data;
      const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
      if (data.username !== undefined) updatePayload.username = data.username;
      if (data.name !== undefined) updatePayload.name = data.name;
      if (data.role !== undefined) updatePayload.role = data.role;
      if (data.permissions !== undefined) updatePayload.permissions = data.permissions;
      if (data.active !== undefined) updatePayload.active = data.active;
      if (data.password) updatePayload.passwordHash = await hashPassword(data.password);

      const [updated] = await db
        .update(users)
        .set(updatePayload)
        .where(eq(users.id, request.params.id))
        .returning();

      if (!updated) {
        return reply.code(404).send({ message: 'Usuário não encontrado' });
      }

      await recordAuditLog(db, {
        entityType: 'users',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: { role: updated.role, active: updated.active },
      });

      return reply.send({
        id: updated.id,
        username: updated.username,
        name: updated.name,
        role: updated.role,
        permissions: resolvePermissions(updated.role, updated.permissions),
        mustChangePassword: updated.mustChangePassword,
        active: updated.active,
      });
    },
  );

  app.post<{ Params: { id: string } }>(
    '/users/:id/reset-password',
    { preHandler: [requirePermission('manageUsers')] },
    async (request, reply) => {
      const parsed = resetUserPasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
          errors: parsed.error.flatten(),
        });
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const [updated] = await db
        .update(users)
        .set({
          passwordHash,
          mustChangePassword: parsed.data.mustChangePassword,
          updatedAt: new Date(),
        })
        .where(eq(users.id, request.params.id))
        .returning();

      if (!updated) {
        return reply.code(404).send({ message: 'Usuário não encontrado' });
      }

      await recordAuditLog(db, {
        entityType: 'users',
        entityId: updated.id,
        action: 'UPDATE',
        actorId: request.authUser!.id,
        diff: { passwordReset: true, mustChangePassword: updated.mustChangePassword },
      });

      return reply.send({
        ok: true,
        id: updated.id,
        mustChangePassword: updated.mustChangePassword,
      });
    },
  );
}
