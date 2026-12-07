import type { FastifyInstance } from 'fastify';
import { db } from '../db/index.js';
import { authenticate } from '../plugins/auth.js';
import { getMediaFileById, saveMediaFile } from '../services/media.service.js';

export async function mediaRoutes(app: FastifyInstance) {
  app.post('/media', { preHandler: [authenticate] }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ message: 'Arquivo de imagem obrigatório' });
    }

    const buffer = await file.toBuffer();
    const created = await saveMediaFile(db, {
      buffer,
      mimeType: file.mimetype,
    });

    return reply.code(201).send(created);
  });

  app.get<{ Params: { id: string } }>(
    '/media/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const file = await getMediaFileById(db, request.params.id);
      if (!file) {
        return reply.code(404).send({ message: 'Mídia não encontrada' });
      }

      reply.header('Content-Type', file.mimeType);
      reply.header('Cache-Control', 'private, max-age=86400');
      return reply.send(file.data);
    },
  );
}
