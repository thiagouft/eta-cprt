import type { Database } from '../db/index.js';
import { auditLogs } from '../db/schema.js';

export async function recordAuditLog(
  db: Database,
  params: {
    entityType: string;
    entityId: string;
    action: 'CREATE' | 'UPDATE' | 'DELETE' | 'INACTIVATE' | 'IMPORT';
    actorId: string;
    diff?: Record<string, unknown>;
  },
) {
  await db.insert(auditLogs).values({
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    actorId: params.actorId,
    diff: params.diff ?? {},
  });
}
