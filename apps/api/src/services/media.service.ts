import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { mediaFiles } from '../db/schema.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export async function saveMediaFile(
  db: Database,
  params: {
    buffer: Buffer;
    mimeType: string;
    rotationDegrees?: number;
  },
) {
  if (!ALLOWED_MIME_TYPES.has(params.mimeType)) {
    throw new Error(`Tipo de imagem não suportado: ${params.mimeType}. Use JPEG, PNG ou WebP.`);
  }
  if (params.buffer.length === 0 || params.buffer.length > MAX_SIZE_BYTES) {
    throw new Error('Tamanho de imagem inválido (máximo 10MB).');
  }

  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

  const [created] = await db
    .insert(mediaFiles)
    .values({
      data: params.buffer,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      sha256,
      rotationDegrees: params.rotationDegrees ?? 0,
    })
    .returning({
      id: mediaFiles.id,
      mimeType: mediaFiles.mimeType,
      sizeBytes: mediaFiles.sizeBytes,
      sha256: mediaFiles.sha256,
      rotationDegrees: mediaFiles.rotationDegrees,
      createdAt: mediaFiles.createdAt,
    });

  return created;
}

export async function getMediaFileById(db: Database, id: string) {
  const [file] = await db.select().from(mediaFiles).where(eq(mediaFiles.id, id)).limit(1);
  return file ?? null;
}
