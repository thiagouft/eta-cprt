import type { FastifyInstance, FastifyReply } from 'fastify';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  dailyChecklistItems,
  dailyChecklists,
  employees,
  mediaFiles,
  users,
  waterTreatments,
  waterTruckSupplies,
} from '../db/schema.js';
import { requirePermission } from '../plugins/auth.js';
import {
  generateChecklistsExcel,
  generateChecklistsPdf,
  generateTreatmentsExcel,
  generateTreatmentsPdf,
  generateWaterTrucksExcel,
  generateWaterTrucksPdf,
} from '../services/report.service.js';
import { parseEndOfDay, parseStartOfDay } from '../utils/date-range.js';

interface ReportQuery {
  format?: 'xlsx' | 'pdf';
  startDate?: string;
  endDate?: string;
}

function sendReportBuffer(
  reply: FastifyReply,
  format: 'xlsx' | 'pdf',
  filenameBase: string,
  buffer: Buffer,
) {
  if (format === 'pdf') {
    reply.header('Content-Type', 'application/pdf');
    reply.header('Content-Disposition', `attachment; filename="${filenameBase}.pdf"`);
    return reply.send(buffer);
  }
  reply.header(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  reply.header('Content-Disposition', `attachment; filename="${filenameBase}.xlsx"`);
  return reply.send(buffer);
}

async function fetchChecklistReportRows(opts: {
  id?: string;
  startDate?: string;
  endDate?: string;
}) {
  const conditions = [];
  if (opts.id) conditions.push(eq(dailyChecklists.id, opts.id));
  if (opts.startDate) conditions.push(gte(dailyChecklists.recordedAt, parseStartOfDay(opts.startDate)));
  if (opts.endDate) {
    conditions.push(lte(dailyChecklists.recordedAt, parseEndOfDay(opts.endDate)));
  }

  const headers = await db
    .select({
      id: dailyChecklists.id,
      recordedAt: dailyChecklists.recordedAt,
      hasNonConformity: dailyChecklists.hasNonConformity,
      operatorName: users.name,
    })
    .from(dailyChecklists)
    .innerJoin(users, eq(dailyChecklists.operatorId, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(dailyChecklists.recordedAt));

  const ids = headers.map((h) => h.id);
  const items =
    ids.length > 0
      ? await db
          .select()
          .from(dailyChecklistItems)
          .where(inArray(dailyChecklistItems.checklistId, ids))
      : [];

  const itemsByChecklist = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByChecklist.get(item.checklistId) ?? [];
    list.push(item);
    itemsByChecklist.set(item.checklistId, list);
  }

  return headers.map((h) => ({
    ...h,
    items: itemsByChecklist.get(h.id) ?? [],
  }));
}

async function fetchTreatmentReportRows(opts: {
  id?: string;
  startDate?: string;
  endDate?: string;
}) {
  const conditions = [];
  if (opts.id) conditions.push(eq(waterTreatments.id, opts.id));
  if (opts.startDate) conditions.push(gte(waterTreatments.startedAt, parseStartOfDay(opts.startDate)));
  if (opts.endDate) {
    conditions.push(lte(waterTreatments.startedAt, parseEndOfDay(opts.endDate)));
  }

  return db
    .select({
      id: waterTreatments.id,
      operatorName: users.name,
      status: waterTreatments.status,
      startedAt: waterTreatments.startedAt,
      finishedAt: waterTreatments.finishedAt,
      initialReading: waterTreatments.initialReading,
      finalReading: waterTreatments.finalReading,
      consumption: waterTreatments.consumption,
      observation: waterTreatments.observation,
    })
    .from(waterTreatments)
    .innerJoin(users, eq(waterTreatments.operatorId, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(waterTreatments.startedAt));
}

async function fetchWaterTruckReportRows(opts: {
  id?: string;
  startDate?: string;
  endDate?: string;
}) {
  const conditions = [];
  if (opts.id) conditions.push(eq(waterTruckSupplies.id, opts.id));
  if (opts.startDate) conditions.push(gte(waterTruckSupplies.suppliedAt, parseStartOfDay(opts.startDate)));
  if (opts.endDate) {
    conditions.push(lte(waterTruckSupplies.suppliedAt, parseEndOfDay(opts.endDate)));
  }

  return db
    .select({
      id: waterTruckSupplies.id,
      suppliedAt: waterTruckSupplies.suppliedAt,
      operatorName: users.name,
      plate: waterTruckSupplies.plate,
      estimatedVolume: waterTruckSupplies.estimatedVolume,
      tankVolume: waterTruckSupplies.tankVolume,
      driverName: employees.name,
      driverChapa: employees.chapa,
      driverSignatureId: waterTruckSupplies.driverSignatureId,
      observation: waterTruckSupplies.observation,
    })
    .from(waterTruckSupplies)
    .innerJoin(users, eq(waterTruckSupplies.operatorId, users.id))
    .innerJoin(employees, eq(waterTruckSupplies.driverId, employees.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(waterTruckSupplies.suppliedAt));
}

export async function reportsRoutes(app: FastifyInstance) {
  app.get<{ Querystring: ReportQuery }>(
    '/reports/checklists',
    { preHandler: [requirePermission('exportReports')] },
    async (request, reply) => {
      const format = request.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const rows = await fetchChecklistReportRows(request.query);
      const buffer =
        format === 'pdf' ? await generateChecklistsPdf(rows) : await generateChecklistsExcel(rows);
      return sendReportBuffer(reply, format, 'relatorio-checklist-eta', buffer);
    },
  );

  app.get<{ Params: { id: string }; Querystring: ReportQuery }>(
    '/reports/checklists/:id',
    { preHandler: [requirePermission('exportReports')] },
    async (request, reply) => {
      const format = request.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const rows = await fetchChecklistReportRows({ id: request.params.id });
      if (rows.length === 0) {
        return reply.code(404).send({ message: 'Check-list não encontrado' });
      }
      const dateStr = rows[0].recordedAt.toISOString().slice(0, 10);
      const buffer =
        format === 'pdf' ? await generateChecklistsPdf(rows) : await generateChecklistsExcel(rows);
      return sendReportBuffer(reply, format, `checklist-eta-${dateStr}`, buffer);
    },
  );

  app.get<{ Querystring: ReportQuery }>(
    '/reports/treatments',
    { preHandler: [requirePermission('exportReports')] },
    async (request, reply) => {
      const format = request.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const rows = await fetchTreatmentReportRows(request.query);
      const buffer =
        format === 'pdf' ? await generateTreatmentsPdf(rows) : await generateTreatmentsExcel(rows);
      return sendReportBuffer(reply, format, 'relatorio-tratamento-eta', buffer);
    },
  );

  app.get<{ Params: { id: string }; Querystring: ReportQuery }>(
    '/reports/treatments/:id',
    { preHandler: [requirePermission('exportReports')] },
    async (request, reply) => {
      const format = request.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const rows = await fetchTreatmentReportRows({ id: request.params.id });
      if (rows.length === 0) {
        return reply.code(404).send({ message: 'Tratamento não encontrado' });
      }
      const dateStr = rows[0].startedAt.toISOString().slice(0, 10);
      const buffer =
        format === 'pdf' ? await generateTreatmentsPdf(rows) : await generateTreatmentsExcel(rows);
      return sendReportBuffer(reply, format, `tratamento-eta-${dateStr}`, buffer);
    },
  );

  app.get<{ Querystring: ReportQuery }>(
    '/reports/water-trucks',
    { preHandler: [requirePermission('exportReports')] },
    async (request, reply) => {
      const format = request.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const rows = await fetchWaterTruckReportRows(request.query);

      if (format === 'pdf') {
        const sigIds = rows.map((r) => r.driverSignatureId);
        const sigs =
          sigIds.length > 0
            ? await db.select().from(mediaFiles).where(inArray(mediaFiles.id, sigIds))
            : [];
        const sigMap = new Map(sigs.map((s) => [s.id, s.data]));
        const buffer = await generateWaterTrucksPdf(
          rows.map((r) => ({ ...r, signatureBuffer: sigMap.get(r.driverSignatureId) ?? null })),
        );
        return sendReportBuffer(reply, 'pdf', 'relatorio-abastecimento-pipa', buffer);
      }

      const buffer = await generateWaterTrucksExcel(rows);
      return sendReportBuffer(reply, 'xlsx', 'relatorio-abastecimento-pipa', buffer);
    },
  );

  app.get<{ Params: { id: string }; Querystring: ReportQuery }>(
    '/reports/water-trucks/:id',
    { preHandler: [requirePermission('exportReports')] },
    async (request, reply) => {
      const format = request.query.format === 'pdf' ? 'pdf' : 'xlsx';
      const rows = await fetchWaterTruckReportRows({ id: request.params.id });
      if (rows.length === 0) {
        return reply.code(404).send({ message: 'Abastecimento não encontrado' });
      }

      const row = rows[0];
      const dateStr = row.suppliedAt.toISOString().slice(0, 10);
      const filenameBase = `abastecimento-pipa-${row.plate}-${dateStr}`;

      if (format === 'pdf') {
        const sigs = await db
          .select()
          .from(mediaFiles)
          .where(eq(mediaFiles.id, row.driverSignatureId))
          .limit(1);
        const buffer = await generateWaterTrucksPdf([
          { ...row, signatureBuffer: sigs[0]?.data ?? null },
        ]);
        return sendReportBuffer(reply, 'pdf', filenameBase, buffer);
      }

      const buffer = await generateWaterTrucksExcel(rows);
      return sendReportBuffer(reply, 'xlsx', filenameBase, buffer);
    },
  );
}
