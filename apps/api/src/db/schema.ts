import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { UserPermissions } from '@controle-eta/shared';

const bytea = customType<{ data: Buffer; notNull: false; default: false }>({
  dataType() {
    return 'bytea';
  },
  toDriver(val: Buffer) {
    return val;
  },
  fromDriver(val: unknown) {
    if (Buffer.isBuffer(val)) return val;
    if (val instanceof Uint8Array) return Buffer.from(val);
    return Buffer.from(String(val));
  },
});

export const userRoleEnum = pgEnum('user_role', ['MASTER', 'EDITOR', 'OPERATOR', 'VIEWER']);
export const treatmentStatusEnum = pgEnum('treatment_status', ['EM_ANDAMENTO', 'CONCLUIDO']);

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  description: varchar('description', { length: 255 }),
  permissions: jsonb('permissions').$type<UserPermissions>().notNull(),
  isMaster: boolean('is_master').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: varchar('username', { length: 60 }).notNull().unique(),
  name: varchar('name', { length: 150 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull().default('OPERATOR'),
  profileId: uuid('profile_id').references(() => profiles.id),
  permissions: jsonb('permissions').$type<Partial<UserPermissions> | null>(),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    chapa: varchar('chapa', { length: 40 }).notNull().unique(),
    name: varchar('name', { length: 200 }).notNull(),
    roleTitle: varchar('role_title', { length: 150 }).notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('employees_name_idx').on(t.name), index('employees_active_idx').on(t.active)],
);

export const mediaFiles = pgTable('media_files', {
  id: uuid('id').defaultRandom().primaryKey(),
  data: bytea('data').notNull(),
  mimeType: varchar('mime_type', { length: 100 }).notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: varchar('sha256', { length: 64 }).notNull(),
  rotationDegrees: integer('rotation_degrees').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const dailyChecklists = pgTable(
  'daily_checklists',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatorId: uuid('operator_id')
      .notNull()
      .references(() => users.id),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    hasNonConformity: boolean('has_non_conformity').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    updatedBy: uuid('updated_by').references(() => users.id),
  },
  (t) => [index('daily_checklists_recorded_at_idx').on(t.recordedAt)],
);

export const dailyChecklistItems = pgTable(
  'daily_checklist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    checklistId: uuid('checklist_id')
      .notNull()
      .references(() => dailyChecklists.id, { onDelete: 'cascade' }),
    section: integer('section').notNull(),
    itemCode: varchar('item_code', { length: 10 }).notNull(),
    questionText: text('question_text').notNull(),
    answer: boolean('answer').notNull(),
    isNonConformity: boolean('is_non_conformity').notNull().default(false),
    equipmentName: varchar('equipment_name', { length: 200 }),
    defectDescription: text('defect_description'),
    observation: text('observation'),
  },
  (t) => [index('daily_checklist_items_checklist_idx').on(t.checklistId)],
);

export const waterTreatments = pgTable(
  'water_treatments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatorId: uuid('operator_id')
      .notNull()
      .references(() => users.id),
    status: treatmentStatusEnum('status').notNull().default('EM_ANDAMENTO'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    initialReading: numeric('initial_reading', { precision: 14, scale: 0 }).notNull(),
    initialReadingOcr: numeric('initial_reading_ocr', { precision: 14, scale: 0 }),
    initialPhotoId: uuid('initial_photo_id')
      .notNull()
      .references(() => mediaFiles.id),
    finalReading: numeric('final_reading', { precision: 14, scale: 0 }),
    finalReadingOcr: numeric('final_reading_ocr', { precision: 14, scale: 0 }),
    finalPhotoId: uuid('final_photo_id').references(() => mediaFiles.id),
    consumption: numeric('consumption', { precision: 14, scale: 0 }),
    popSteps: jsonb('pop_steps').$type<Record<string, string>>().notNull().default({}),
    observation: text('observation'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    updatedBy: uuid('updated_by').references(() => users.id),
  },
  (t) => [
    index('water_treatments_started_at_idx').on(t.startedAt),
    index('water_treatments_status_idx').on(t.status),
  ],
);

export const waterTruckSupplies = pgTable(
  'water_truck_supplies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatorId: uuid('operator_id')
      .notNull()
      .references(() => users.id),
    suppliedAt: timestamp('supplied_at', { withTimezone: true }).defaultNow().notNull(),
    plate: varchar('plate', { length: 16 }).notNull(),
    plateOcr: varchar('plate_ocr', { length: 16 }),
    truckPhotoId: uuid('truck_photo_id')
      .notNull()
      .references(() => mediaFiles.id),
    estimatedVolume: numeric('estimated_volume', { precision: 12, scale: 3 }).notNull(),
    tankVolume: numeric('tank_volume', { precision: 12, scale: 3 }).notNull(),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => employees.id),
    driverSignatureId: uuid('driver_signature_id')
      .notNull()
      .references(() => mediaFiles.id),
    popSteps: jsonb('pop_steps').$type<Record<string, string>>().notNull().default({}),
    observation: text('observation'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    updatedBy: uuid('updated_by').references(() => users.id),
  },
  (t) => [
    index('water_truck_supplies_supplied_at_idx').on(t.suppliedAt),
    index('water_truck_supplies_plate_idx').on(t.plate),
  ],
);

export const chlorineReadings = pgTable(
  'chlorine_readings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    operatorId: uuid('operator_id')
      .notNull()
      .references(() => users.id),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    analysis: varchar('analysis', { length: 120 }).notNull().default('Cloro Residual Livre'),
    result: numeric('result', { precision: 10, scale: 2 }).notNull(),
    unit: varchar('unit', { length: 20 }).notNull().default('mg/L'),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => mediaFiles.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('chlorine_readings_recorded_at_idx').on(t.recordedAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    entityType: varchar('entity_type', { length: 60 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    action: varchar('action', { length: 40 }).notNull(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id),
    diff: jsonb('diff').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_logs_entity_idx').on(t.entityType, t.entityId)],
);
