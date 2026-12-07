import * as XLSX from 'xlsx';
import { inArray } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { employees } from '../db/schema.js';

export interface ParsedEmployeeRow {
  chapa: string;
  name: string;
  roleTitle: string;
  isDismissed: boolean;
}

export interface ImportEmployeesSummary {
  totalRows: number;
  inserted: number;
  updated: number;
  inactivated: number;
  ignoredDismissed: number;
  errors: number;
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseEmployeesSpreadsheet(buffer: Buffer): {
  rows: ParsedEmployeeRow[];
  errors: number;
} {
  const workbook = XLSX.read(buffer, { type: 'buffer', raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Planilha vazia: nenhuma aba encontrada.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawRows.length === 0) {
    return { rows: [], errors: 0 };
  }

  // Detect column keys dynamically with tolerance for accents (e.g. "Nome Funcão" / "Nome Função")
  const sampleKeys = Object.keys(rawRows[0]);
  const keyByNormalized = new Map(sampleKeys.map((k) => [normalizeHeader(k), k]));

  const chapaKey =
    keyByNormalized.get('chapa') ??
    keyByNormalized.get('matricula') ??
    sampleKeys.find((k) => normalizeHeader(k).includes('chapa'));

  const nameKey =
    keyByNormalized.get('nome') ??
    sampleKeys.find((k) => normalizeHeader(k) === 'nome colaborador');

  const roleKey =
    keyByNormalized.get('nome funcao') ??
    keyByNormalized.get('funcao') ??
    sampleKeys.find((k) => normalizeHeader(k).includes('funcao'));

  const statusDescKey =
    keyByNormalized.get('descricao da situacao') ??
    sampleKeys.find((k) => normalizeHeader(k).includes('descricao da situacao'));

  const statusCodeKey =
    keyByNormalized.get('situacao na competencia corrente') ??
    sampleKeys.find((k) => normalizeHeader(k).includes('situacao'));

  if (!chapaKey || !nameKey || !roleKey) {
    throw new Error(
      'Colunas obrigatórias não encontradas na planilha. Esperado: Chapa, Nome e Nome Funcão.',
    );
  }

  const deduped = new Map<string, ParsedEmployeeRow>();
  let errors = 0;

  for (const row of rawRows) {
    const chapa = String(row[chapaKey] ?? '').trim();
    const name = String(row[nameKey] ?? '').trim();
    const roleTitle = String(row[roleKey] ?? '').trim();

    if (!chapa || !name) {
      errors += 1;
      continue;
    }

    const statusDesc = statusDescKey ? normalizeHeader(String(row[statusDescKey] ?? '')) : '';
    const statusCode = statusCodeKey ? String(row[statusCodeKey] ?? '').trim().toUpperCase() : '';
    const isDismissed = statusDesc === 'demitido' || statusCode === 'D';

    deduped.set(chapa, {
      chapa,
      name,
      roleTitle: roleTitle || 'NÃO INFORMADO',
      isDismissed,
    });
  }

  return {
    rows: Array.from(deduped.values()),
    errors,
  };
}

export async function importEmployeesFromSpreadsheet(
  db: Database,
  buffer: Buffer,
): Promise<ImportEmployeesSummary> {
  const { rows, errors } = parseEmployeesSpreadsheet(buffer);

  const summary: ImportEmployeesSummary = {
    totalRows: rows.length + errors,
    inserted: 0,
    updated: 0,
    inactivated: 0,
    ignoredDismissed: 0,
    errors,
  };

  if (rows.length === 0) return summary;

  // Fetch existing employees by chapa in chunks
  const existingMap = new Map<string, { id: string; chapa: string; name: string; roleTitle: string; active: boolean }>();
  const allChapas = rows.map((r) => r.chapa);
  const chunkSize = 1000;

  for (let i = 0; i < allChapas.length; i += chunkSize) {
    const chunk = allChapas.slice(i, i + chunkSize);
    const found = await db
      .select({
        id: employees.id,
        chapa: employees.chapa,
        name: employees.name,
        roleTitle: employees.roleTitle,
        active: employees.active,
      })
      .from(employees)
      .where(inArray(employees.chapa, chunk));

    for (const emp of found) {
      existingMap.set(emp.chapa, emp);
    }
  }

  const toInsert: Array<{ chapa: string; name: string; roleTitle: string; active: boolean }> = [];
  const toUpdate: Array<{ chapa: string; name: string; roleTitle: string; active: boolean }> = [];

  for (const row of rows) {
    const existing = existingMap.get(row.chapa);

    if (!existing) {
      if (row.isDismissed) {
        summary.ignoredDismissed += 1;
        continue;
      }
      toInsert.push({
        chapa: row.chapa,
        name: row.name,
        roleTitle: row.roleTitle,
        active: true,
      });
      summary.inserted += 1;
    } else {
      const nextActive = !row.isDismissed;
      const changed =
        existing.name !== row.name ||
        existing.roleTitle !== row.roleTitle ||
        existing.active !== nextActive;

      if (changed) {
        toUpdate.push({
          chapa: row.chapa,
          name: row.name,
          roleTitle: row.roleTitle,
          active: nextActive,
        });
        if (existing.active && !nextActive) {
          summary.inactivated += 1;
        } else {
          summary.updated += 1;
        }
      } else if (row.isDismissed) {
        summary.ignoredDismissed += 1;
      }
    }
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < toInsert.length; i += 500) {
      await tx.insert(employees).values(toInsert.slice(i, i + 500));
    }

    for (const item of toUpdate) {
      await tx
        .insert(employees)
        .values(item)
        .onConflictDoUpdate({
          target: employees.chapa,
          set: {
            name: item.name,
            roleTitle: item.roleTitle,
            active: item.active,
            updatedAt: new Date(),
          },
        });
    }
  });

  return summary;
}
