import type { FastifyReply, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import {
  hasPermission,
  resolvePermissions,
  type PermissionKey,
  type UserPermissions,
  type UserRole,
} from '@controle-eta/shared';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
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
    const payload = await request.jwtVerify<{ sub: string }>();
    const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);

    if (!user || !user.active) {
      return reply.code(401).send({ message: 'Sessão inválida ou usuário inativo' });
    }

    request.authUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      permissions: resolvePermissions(user.role, user.permissions),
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
