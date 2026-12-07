import type { FastifyReply, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import {
  hasPermission,
  type PermissionKey,
  type UserPermissions,
  type UserRole,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { profiles, users } from '../db/schema.js';
import { computeEffectivePermissions, ensureDefaultProfiles } from '../services/profile.service.js';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  profileId: string | null;
  profileName: string;
  permissions: UserPermissions;
  mustChangePassword: boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await ensureDefaultProfiles(db);
    const payload = await request.jwtVerify<{ sub: string }>();
    const [row] = await db
      .select({
        user: users,
        profile: profiles,
      })
      .from(users)
      .leftJoin(profiles, eq(users.profileId, profiles.id))
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!row || !row.user.active) {
      return reply.code(401).send({ message: 'Sessão inválida ou usuário inativo' });
    }

    const { user, profile } = row;
    const effectiveRole: UserRole = profile?.isMaster ? 'MASTER' : user.role;

    request.authUser = {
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
    };
  } catch {
    return reply.code(401).send({ message: 'Não autenticado' });
  }
}

export function requirePermission(permission: PermissionKey) {
  return async function permissionGuard(request: FastifyRequest, reply: FastifyReply) {
    await authenticate(request, reply);
    if (reply.sent) return;

    const user = request.authUser;
    if (!user || !hasPermission(user.role, user.permissions, permission)) {
      return reply.code(403).send({ message: 'Sem permissão para executar esta ação' });
    }
  };
}
