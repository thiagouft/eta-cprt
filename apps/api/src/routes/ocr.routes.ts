import type { FastifyInstance } from 'fastify';
import { db } from '../db/index.js';
import { authenticate } from '../plugins/auth.js';
import { getMediaFileById, saveMediaFile } from '../services/media.service.js';
import { extractHydrometerReading, extractTruckPlate } from '../services/ocr.service.js';

export async function ocrRoutes(app: FastifyInstance) {
  app.post('/ocr/hydrometer', { preHandler: [authenticate] }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ message: 'Foto do hidrômetro é obrigatória' });
    }

    const buffer = await file.toBuffer();
    const ocr = await extractHydrometerReading(buffer, file.mimetype);
    const media = await saveMediaFile(db, {
      buffer,
      mimeType: file.mimetype,
      rotationDegrees: ocr.rotationDetected,
    });

    return reply.send({ media, ocr });
  });

  app.post<{ Params: { mediaId: string } }>(
    '/ocr/hydrometer/:mediaId',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const file = await getMediaFileById(db, request.params.mediaId);
      if (!file) {
        return reply.code(404).send({ message: 'Foto não encontrada' });
      }
      const ocr = await extractHydrometerReading(file.data, file.mimeType);
      return reply.send({ ocr });
    },
  );

  app.post('/ocr/plate', { preHandler: [authenticate] }, async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ message: 'Foto frontal do caminhão é obrigatória' });
    }

    const buffer = await file.toBuffer();
    const ocr = await extractTruckPlate(buffer, file.mimetype);
    const media = await saveMediaFile(db, {
      buffer,
      mimeType: file.mimetype,
    });

    return reply.send({ media, ocr });
  });

  app.post<{ Params: { mediaId: string } }>(
    '/ocr/plate/:mediaId',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const file = await getMediaFileById(db, request.params.mediaId);
      if (!file) {
        return reply.code(404).send({ message: 'Foto não encontrada' });
      }
      const ocr = await extractTruckPlate(file.data, file.mimeType);
      return reply.send({ ocr });
    },
  );
}
