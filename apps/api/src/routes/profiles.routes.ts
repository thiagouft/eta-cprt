import type { FastifyInstance } from 'fastify';
import { asc, count, eq } from 'drizzle-orm';
import {
  DEFAULT_ROLE_PERMISSIONS,
  createProfileSchema,
  updateProfileSchema,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { profiles, users } from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import { ensureDefaultProfiles } from '../services/profile.service.js';
import { recordAuditLog } from '../services/audit.service.js';

export async function profilesRoutes(app: FastifyInstance) {
  app.get('/profiles', { preHandler: [requirePermission('manageUsers')] }, async () => {
    await ensureDefaultProfiles(db);
    const rows = await db.select().from(profiles).orderBy(asc(profiles.createdAt));
    return rows;
  });

  app.post('/profiles', { preHandler: [requirePermission('manageUsers')] }, async (request, reply) => {
    await ensureDefaultProfiles(db);
    const parsed = createProfileSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        errors: parsed.error.flatten(),
      });
    }

    try {
      const [created] = await db
        .insert(profiles)
        .values({
          name: parsed.data.name,
          description: parsed.data.description ?? null,
          permissions: parsed.data.permissions,
          isMaster: false,
        })
        .returning();

      await recordAuditLog(db, {
        entityType: 'profiles',
        entityId: created.id,
        action: 'CREATE',
        actorId: request.authUser!.id,
        diff: { name: created.name, permissions: created.permissions },
      });

      return reply.code(201).send(created);
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        return reply.code(409).send({ message: 'Já existe um perfil com este nome' });
      }
      throw err;
    }
  });

  app.patch<{ Params: { id: string } }>(
    '/profiles/:id',
    { preHandler: [requirePermission('manageUsers')] },
    async (request, reply) => {
      await ensureDefaultProfiles(db);
      const parsed = updateProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
          errors: parsed.error.flatten(),
        });
      }

      const [existing] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, request.params.id))
        .limit(1);

      if (!existing) {
        return reply.code(404).send({ message: 'Perfil não encontrado' });
      }

      const nextPermissions = existing.isMaster
        ? { ...DEFAULT_ROLE_PERMISSIONS.MASTER }
        : parsed.data.permissions ?? existing.permissions;

      try {
        const [updated] = await db
          .update(profiles)
          .set({
            name: parsed.data.name ?? existing.name,
            description:
              parsed.data.description !== undefined
                ? parsed.data.description
                : existing.description,
            permissions: nextPermissions,
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, existing.id))
          .returning();

        await recordAuditLog(db, {
          entityType: 'profiles',
          entityId: updated.id,
          action: 'UPDATE',
          actorId: request.authUser!.id,
          diff: { name: updated.name, permissions: updated.permissions },
        });

        return reply.send(updated);
      } catch (err: unknown) {
        const pgErr = err as { code?: string };
        if (pgErr.code === '23505') {
          return reply.code(409).send({ message: 'Já existe um perfil com este nome' });
        }
        throw err;
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/profiles/:id',
    { preHandler: [requirePermission('manageUsers')] },
    async (request, reply) => {
      await ensureDefaultProfiles(db);
      const [existing] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, request.params.id))
        .limit(1);

      if (!existing) {
        return reply.code(404).send({ message: 'Perfil não encontrado' });
      }
      if (existing.isMaster) {
        return reply.code(400).send({ message: 'O perfil Master não pode ser excluído' });
      }

      const [{ total }] = await db
        .select({ total: count() })
        .from(users)
        .where(eq(users.profileId, existing.id));

      if (Number(total) > 0) {
        return reply.code(400).send({
          message: `Não é possível excluir: há ${total} usuário(s) vinculado(s) a este perfil.`,
        });
      }

      await db.delete(profiles).where(eq(profiles.id, existing.id));

      await recordAuditLog(db, {
        entityType: 'profiles',
        entityId: existing.id,
        action: 'DELETE',
        actorId: request.authUser!.id,
        diff: { name: existing.name },
      });

      return reply.send({ deleted: true, id: existing.id });
    },
  );
}
