import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { changePasswordSchema, loginSchema, type UserRole } from '@controle-eta/shared';
import { db } from '../db/index.js';
import { profiles, users } from '../db/schema.js';
import { hashPassword, verifyPassword } from '../services/password.js';
import { authenticate } from '../plugins/auth.js';
import { recordAuditLog } from '../services/audit.service.js';
import { computeEffectivePermissions, ensureDefaultProfiles } from '../services/profile.service.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
    }

    await ensureDefaultProfiles(db);
    const { login, password } = parsed.data;
    const [row] = await db
      .select({ user: users, profile: profiles })
      .from(users)
      .leftJoin(profiles, eq(users.profileId, profiles.id))
      .where(eq(users.username, login))
      .limit(1);

    if (!row || !row.user.active) {
      return reply.code(401).send({ message: 'Usuário ou senha inválidos' });
    }

    const { user, profile } = row;
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return reply.code(401).send({ message: 'Usuário ou senha inválidos' });
    }

    const effectiveRole: UserRole = profile?.isMaster ? 'MASTER' : user.role;
    const token = app.jwt.sign({ sub: user.id, role: effectiveRole }, { expiresIn: '12h' });

    return reply.send({
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: effectiveRole,
        profileId: user.profileId,
        profileName: profile?.name ?? user.role,
        permissions: computeEffectivePermissions({
          role: user.role,
          userOverrides: user.permissions,
          profile,
        }),
        mustChangePassword: user.mustChangePassword,
      },
    });
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (request) => {
    return { user: request.authUser };
  });

  app.post('/auth/change-password', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        message: parsed.error.issues[0]?.message ?? 'Dados inválidos',
        errors: parsed.error.flatten(),
      });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, request.authUser!.id))
      .limit(1);

    if (!user) {
      return reply.code(404).send({ message: 'Usuário não encontrado' });
    }

    const currentValid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!currentValid) {
      return reply.code(400).send({ message: 'A senha atual informada está incorreta' });
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await recordAuditLog(db, {
      entityType: 'users',
      entityId: user.id,
      action: 'UPDATE',
      actorId: user.id,
      diff: { passwordChanged: true },
    });

    return reply.send({ ok: true, mustChangePassword: false });
  });
}
