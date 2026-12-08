import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import { env } from './config/env.js';
import { authRoutes } from './routes/auth.routes.js';
import { usersRoutes } from './routes/users.routes.js';
import { profilesRoutes } from './routes/profiles.routes.js';
import { employeesRoutes } from './routes/employees.routes.js';
import { mediaRoutes } from './routes/media.routes.js';
import { ocrRoutes } from './routes/ocr.routes.js';
import { checklistsRoutes } from './routes/checklists.routes.js';
import { treatmentsRoutes } from './routes/treatments.routes.js';
import { waterTrucksRoutes } from './routes/water-trucks.routes.js';
import { chlorineRoutes } from './routes/chlorine.routes.js';
import { reportsRoutes } from './routes/reports.routes.js';

export function buildApp() {
  const app = Fastify({
    logger: true,
  });

  app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
  });

  app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  app.register(multipart, {
    limits: {
      fileSize: 20 * 1024 * 1024, // 20MB (supports large .XLS files & camera photos)
    },
  });

  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  app.register(authRoutes, { prefix: '/api' });
  app.register(usersRoutes, { prefix: '/api' });
  app.register(profilesRoutes, { prefix: '/api' });
  app.register(employeesRoutes, { prefix: '/api' });
  app.register(mediaRoutes, { prefix: '/api' });
  app.register(ocrRoutes, { prefix: '/api' });
  app.register(checklistsRoutes, { prefix: '/api' });
  app.register(treatmentsRoutes, { prefix: '/api' });
  app.register(waterTrucksRoutes, { prefix: '/api' });
  app.register(chlorineRoutes, { prefix: '/api' });
  app.register(reportsRoutes, { prefix: '/api' });

  app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    app.log.error(error);
    const statusCode = error.statusCode ?? 500;
    reply.code(statusCode).send({
      message: statusCode >= 500 ? 'Erro interno no servidor' : error.message,
    });
  });

  return app;
}
