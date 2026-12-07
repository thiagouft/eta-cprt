import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { loginSchema, resolvePermissions } from '@controle-eta/shared';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { verifyPassword } from '../services/password.js';
import { authenticate } from '../plugins/auth.js';

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ message: 'Dados inválidos', errors: parsed.error.flatten() });
    }

    const { login, password } = parsed.data;
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, login))
      .limit(1);

    if (!user || !user.active) {
      return reply.code(401).send({ message: 'Usuário ou senha inválidos' });
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return reply.code(401).send({ message: 'Usuário ou senha inválidos' });
    }

    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '12h' });

    return reply.send({
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        permissions: resolvePermissions(user.role, user.permissions),
      },
    });
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (request) => {
    return { user: request.authUser };
  });
}
