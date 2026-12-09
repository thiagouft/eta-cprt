import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { CHECKLIST_QUESTIONS } from '@controle-eta/shared';
import type { WellControlSummary } from './well-control.service.js';

const NAVY = '1B365D';
const HEADER_BG = 'DCE6F1';
const BORDER_COLOR = 'CBD5E1';
const ZEBRA_BG = 'F8FAFC';

function formatDateTimePtBr(date: Date | string | null | undefined): string {
  if (!date) return '-';
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface ChecklistReportRow {
  id: string;
  recordedAt: Date;
  operatorName: string;
  hasNonConformity: boolean;
  items: Array<{
    section: number;
    itemCode: string;
    questionText: string;
    answer: boolean;
    isNonConformity: boolean;
    equipmentName: string | null;
    defectDescription: string | null;
    observation: string | null;
  }>;
}

export interface TreatmentReportRow {
  id: string;
  operatorName: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
  initialReading: string;
  finalReading: string | null;
  consumption: string | null;
  observation: string | null;
  initialPhotoBuffer?: Buffer | null;
  finalPhotoBuffer?: Buffer | null;
}

export interface WaterTruckReportRow {
  id: string;
  suppliedAt: Date;
  operatorName: string;
  plate: string;
  estimatedVolume: string;
  tankVolume: string;
  driverName: string;
  driverChapa: string;
  observation: string | null;
  truckPhotoBuffer?: Buffer | null;
  signatureBuffer?: Buffer | null;
}

export interface ChlorineReportRow {
  id: string;
  recordedAt: Date;
  operatorName: string;
  analysis: string;
  result: string;
  unit: string;
  photoBuffer?: Buffer | null;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORDER_COLOR } },
  left: { style: 'thin', color: { argb: BORDER_COLOR } },
  bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
  right: { style: 'thin', color: { argb: BORDER_COLOR } },
};

function setupStyledSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  title: string,
  columns: Array<{ header: string; key: string; width: number }>,
) {
  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: true }],
  });

  const colCount = columns.length;

  // Row 1: Title banner (navy background, white bold text)
  const titleRow = ws.addRow([title]);
  ws.mergeCells(1, 1, 1, colCount);
  titleRow.height = 28;
  const titleCell = titleRow.getCell(1);
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  titleCell.font = { bold: true, size: 12, color: { argb: 'FFFFFF' }, name: 'Calibri' };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  // Row 2: Column headers (soft blue-gray background, navy bold text)
  const headerRow = ws.addRow(columns.map((c) => c.header));
  headerRow.height = 32;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
    cell.font = { bold: true, size: 10, color: { argb: NAVY }, name: 'Calibri' };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  columns.forEach((col, i) => {
    ws.getColumn(i + 1).width = col.width;
  });

  return ws;
}

function autoFitSheet(ws: ExcelJS.Worksheet) {
  const colWidths = new Map<number, number>();

  // 1) Compute ideal column width from row 2 onwards (skipping merged row 1 title)
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = cell.value == null ? '' : String(cell.value);
      const longestLine = text
        .split('\n')
        .reduce((max, line) => Math.max(max, line.length), 0);
      const current = colWidths.get(colNumber) ?? (ws.getColumn(colNumber).width ?? 12);
      const desired = Math.min(Math.max(current, longestLine + 5), 75);
      colWidths.set(colNumber, desired);
    });
  });

  colWidths.forEach((width, colNumber) => {
    ws.getColumn(colNumber).width = width;
  });

  // 2) Compute ideal row height for wrapped content from row 2 onwards
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    let maxLines = 1;
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = cell.value == null ? '' : String(cell.value);
      if (!text) return;
      const colWidth = ws.getColumn(colNumber).width ?? 15;
      const effectiveChars = Math.max(colWidth - 3, 1);
      const lines = text
        .split('\n')
        .reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / effectiveChars)), 0);
      maxLines = Math.max(maxLines, lines);
    });
    const minHeight = rowNumber === 2 ? 30 : 22;
    row.height = Math.max(minHeight, maxLines * 16 + 8);
  });
}

function styleDataRow(
  row: ExcelJS.Row,
  isZebra: boolean,
  centeredCols: number[] = [],
  highlightWarning = false,
) {
  row.height = 22;
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    cell.font = { size: 10, color: { argb: '1E293B' }, name: 'Calibri' };
    cell.alignment = {
      vertical: 'middle',
      horizontal: centeredCols.includes(colNumber) ? 'center' : 'left',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
    if (highlightWarning) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FEF3C7' } };
    } else if (isZebra) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_BG } };
    }
  });
}

export async function generateChecklistsExcel(rows: ChecklistReportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const cols = [
    { header: 'DATA / HORA', key: 'recordedAt', width: 20 },
    { header: 'OPERADOR', key: 'operatorName', width: 26 },
    { header: 'SEÇÃO', key: 'section', width: 10 },
    { header: 'ITEM', key: 'itemCode', width: 10 },
    { header: 'ITEM DE INSPEÇÃO / VERIFICAÇÃO', key: 'questionText', width: 54 },
    { header: 'RESPOSTA', key: 'answer', width: 12 },
    { header: 'NÃO CONFORMIDADE', key: 'nonConf', width: 18 },
    { header: 'EQUIPAMENTO (1.1)', key: 'equipment', width: 22 },
    { header: 'DEFEITO (1.2)', key: 'defect', width: 26 },
    { header: 'OBSERVAÇÕES / DETALHES', key: 'observation', width: 34 },
  ];

  const ws = setupStyledSheet(
    wb,
    'Check-list Diário ETA',
    'CHECK-LIST DIÁRIO – ESTAÇÃO DE TRATAMENTO DE ÁGUA (CPRT)',
    cols,
  );

  let idx = 0;
  for (const row of rows) {
    for (const item of row.items) {
      const dataRow = ws.addRow([
        formatDateTimePtBr(row.recordedAt),
        row.operatorName,
        item.section,
        item.itemCode,
        item.questionText,
        item.answer ? 'SIM' : 'NÃO',
        item.isNonConformity ? 'SIM' : 'NÃO',
        item.equipmentName ?? '',
        item.defectDescription ?? '',
        item.observation ?? '',
      ]);
      styleDataRow(dataRow, idx % 2 === 1, [1, 3, 4, 6, 7], item.isNonConformity);
      idx += 1;
    }
  }

  autoFitSheet(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function generateTreatmentsExcel(rows: TreatmentReportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const cols = [
    { header: 'HORÁRIO DE INÍCIO', key: 'startedAt', width: 22 },
    { header: 'HORÁRIO DE TÉRMINO', key: 'finishedAt', width: 22 },
    { header: 'STATUS', key: 'status', width: 16 },
    { header: 'OPERADOR', key: 'operatorName', width: 26 },
    { header: 'MEDIÇÃO INICIAL (m³)', key: 'initialReading', width: 22 },
    { header: 'MEDIÇÃO FINAL (m³)', key: 'finalReading', width: 22 },
    { header: 'CONSUMO (m³)', key: 'consumption', width: 16 },
    { header: 'OBSERVAÇÃO', key: 'observation', width: 36 },
  ];

  const ws = setupStyledSheet(
    wb,
    'Medição de Tratamento ETA',
    'MEDIÇÃO DE TRATAMENTO DIÁRIO – ESTAÇÃO DE TRATAMENTO DE ÁGUA (CPRT)',
    cols,
  );

  let totalConsumption = 0;
  rows.forEach((row, idx) => {
    const cons = row.consumption ? Math.trunc(Number(row.consumption)) : 0;
    totalConsumption += cons;
    const dataRow = ws.addRow([
      formatDateTimePtBr(row.startedAt),
      formatDateTimePtBr(row.finishedAt),
      row.status === 'CONCLUIDO' ? 'Concluído' : 'Em andamento',
      row.operatorName,
      Math.trunc(Number(row.initialReading)),
      row.finalReading ? Math.trunc(Number(row.finalReading)) : null,
      row.consumption ? Math.trunc(Number(row.consumption)) : null,
      row.observation ?? '',
    ]);
    styleDataRow(dataRow, idx % 2 === 1, [1, 2, 3, 5, 6, 7]);
  });

  const totalRow = ws.addRow([
    'TOTAL CONSUMO (m³)',
    '',
    '',
    '',
    '',
    '',
    Math.trunc(totalConsumption),
    '',
  ]);
  totalRow.height = 24;
  totalRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
    cell.font = { bold: true, size: 10, color: { argb: NAVY }, name: 'Calibri' };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 7 ? 'center' : 'left',
    };
    cell.border = THIN_BORDER;
  });

  autoFitSheet(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function generateWaterTrucksExcel(rows: WaterTruckReportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const cols = [
    { header: 'DATA / HORA', key: 'suppliedAt', width: 22 },
    { header: 'PLACA', key: 'plate', width: 14 },
    { header: 'VOLUME ESTIMADO (l)', key: 'estimatedVolume', width: 20 },
    { header: 'VOLUME DO TANQUE (l)', key: 'tankVolume', width: 20 },
    { header: 'MATRÍCULA MOTORISTA', key: 'driverChapa', width: 20 },
    { header: 'MOTORISTA', key: 'driverName', width: 30 },
    { header: 'OPERADOR', key: 'operatorName', width: 26 },
    { header: 'OBSERVAÇÃO', key: 'observation', width: 32 },
  ];

  const ws = setupStyledSheet(
    wb,
    'Abastecimento de Pipa',
    'CONTROLE DE VOLUMES RETIRADOS – ABASTECIMENTO DE PIPA (CPRT)',
    cols,
  );

  let totalEstimated = 0;
  let totalTank = 0;
  rows.forEach((row, idx) => {
    const est = Number(row.estimatedVolume);
    const tank = Number(row.tankVolume);
    totalEstimated += est;
    totalTank += tank;

    const dataRow = ws.addRow([
      formatDateTimePtBr(row.suppliedAt),
      row.plate,
      est,
      tank,
      row.driverChapa,
      row.driverName,
      row.operatorName,
      row.observation ?? '',
    ]);
    styleDataRow(dataRow, idx % 2 === 1, [1, 2, 3, 4, 5]);
    dataRow.getCell(3).numFmt = '#,##0';
    dataRow.getCell(4).numFmt = '#,##0';
  });

  const totalRow = ws.addRow([
    'TOTAIS (l)',
    '',
    Math.trunc(totalEstimated),
    Math.trunc(totalTank),
    '',
    '',
    '',
    '',
  ]);
  totalRow.height = 24;
  totalRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
    cell.font = { bold: true, size: 10, color: { argb: NAVY }, name: 'Calibri' };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 3 || colNumber === 4 ? 'center' : 'left',
    };
    cell.border = THIN_BORDER;
    if (colNumber === 3 || colNumber === 4) {
      cell.numFmt = '#,##0';
    }
  });

  autoFitSheet(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function buildPdfBuffer(
  render: (doc: PDFKit.PDFDocument) => void,
  layout: 'portrait' | 'landscape' = 'portrait',
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    render(doc);
    doc.end();
  });
}

function drawPdfHeader(doc: PDFKit.PDFDocument, title: string, subtitle: string) {
  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  doc.rect(left, 32, width, 46).fill(`#${NAVY}`);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(title, left + 12, 41, { width: width - 24 });
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#DCE6F1')
    .text(`${subtitle}  •  Gerado em: ${formatDateTimePtBr(new Date())}`, left + 12, 59, {
      width: width - 24,
    });

  doc.fillColor('#1E293B');
  doc.y = 92;
}

function drawPdfTableRow(
  doc: PDFKit.PDFDocument,
  cells: Array<{ text: string; width: number; align?: 'left' | 'center' | 'right' }>,
  opts: { isHeader?: boolean; isZebra?: boolean; isWarning?: boolean } = {},
) {
  const left = doc.page.margins.left;
  const totalWidth = cells.reduce((acc, c) => acc + c.width, 0);
  const paddingY = 6;

  doc.font(opts.isHeader ? 'Helvetica-Bold' : 'Helvetica').fontSize(opts.isHeader ? 8.5 : 8.5);
  const heights = cells.map((c) => doc.heightOfString(c.text, { width: c.width - 10 }));
  const rowHeight = Math.max(...heights, 12) + paddingY * 2;

  if (doc.y + rowHeight > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }

  const startY = doc.y;
  const bg = opts.isHeader
    ? `#${HEADER_BG}`
    : opts.isWarning
      ? '#FEF3C7'
      : opts.isZebra
        ? `#${ZEBRA_BG}`
        : '#FFFFFF';

  doc.rect(left, startY, totalWidth, rowHeight).fillAndStroke(bg, `#${BORDER_COLOR}`);

  let cursorX = left;
  for (const cell of cells) {
    doc
      .fillColor(opts.isHeader ? `#${NAVY}` : '#1E293B')
      .text(cell.text, cursorX + 5, startY + paddingY, {
        width: cell.width - 10,
        align: cell.align ?? 'left',
      });
    cursorX += cell.width;
  }

  doc.y = startY + rowHeight;
}

interface PdfPhotoAttachment {
  title: string;
  operatorName: string;
  timestamp: Date | string;
  buffer: Buffer;
}

function drawPdfPhotoAnnex(doc: PDFKit.PDFDocument, attachments: PdfPhotoAttachment[]) {
  if (attachments.length === 0) return;

  const left = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const gap = 10;
  const colWidth = (contentWidth - gap) / 2;
  const headerHeight = 32;
  const imageBoxHeight = 145;
  const totalCardHeight = headerHeight + imageBoxHeight;
  const bannerHeight = 22;

  doc.y += 14;
  if (doc.y + bannerHeight + totalCardHeight + 10 > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }

  // Compact section banner right below the measurements table
  const bannerY = doc.y;
  doc.rect(left, bannerY, contentWidth, bannerHeight).fill(`#${NAVY}`);
  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor('#FFFFFF')
    .text('ANEXO FOTOGRÁFICO — EVIDÊNCIAS DO REGISTRO', left + 10, bannerY + 6, {
      width: contentWidth - 20,
    });
  doc.y = bannerY + bannerHeight + 10;

  for (let i = 0; i < attachments.length; i += 2) {
    if (doc.y + totalCardHeight > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
    }

    const rowY = doc.y;
    const pair = [attachments[i], attachments[i + 1]].filter(Boolean);

    pair.forEach((att, colIdx) => {
      const cardX = left + colIdx * (colWidth + gap);

      doc
        .rect(cardX, rowY, colWidth, headerHeight)
        .fillAndStroke(`#${HEADER_BG}`, `#${BORDER_COLOR}`);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(`#${NAVY}`)
        .text(att.title, cardX + 8, rowY + 5, { width: colWidth - 16, ellipsis: true });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#334155')
        .text(
          `Por: ${att.operatorName}  •  ${formatDateTimePtBr(att.timestamp)}`,
          cardX + 8,
          rowY + 18,
          { width: colWidth - 16, ellipsis: true },
        );

      const imgBoxY = rowY + headerHeight;
      doc
        .rect(cardX, imgBoxY, colWidth, imageBoxHeight)
        .fillAndStroke('#FFFFFF', `#${BORDER_COLOR}`);

      try {
        doc.image(att.buffer, cardX + 8, imgBoxY + 8, {
          fit: [colWidth - 16, imageBoxHeight - 16],
          align: 'center',
          valign: 'center',
        });
      } catch {
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#64748B')
          .text('[Formato de imagem não suportado]', cardX + 8, imgBoxY + 64, {
            width: colWidth - 16,
            align: 'center',
          });
      }
    });

    doc.y = rowY + totalCardHeight + 10;
  }
}

export function generateChecklistsPdf(rows: ChecklistReportRow[]): Promise<Buffer> {
  return buildPdfBuffer((doc) => {
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    if (rows.length === 0) {
      drawPdfHeader(doc, 'CHECK-LIST DIÁRIO – ETA', 'Consórcio Ponte Rio Tocantins (CPRT)');
      doc.fontSize(11).text('Nenhum registro encontrado.');
      return;
    }

    rows.forEach((row, idx) => {
      if (idx > 0) doc.addPage();
      drawPdfHeader(
        doc,
        'CHECK-LIST DIÁRIO – ESTAÇÃO DE TRATAMENTO DE ÁGUA',
        'Consórcio Ponte Rio Tocantins (CPRT)',
      );

      // Summary box
      const boxY = doc.y;
      doc.rect(doc.page.margins.left, boxY, contentWidth, 34).fillAndStroke('#F1F5F9', `#${BORDER_COLOR}`);
      doc
        .fillColor('#1E293B')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(`Operador: ${row.operatorName}`, doc.page.margins.left + 10, boxY + 7);
      doc
        .font('Helvetica')
        .text(`Data/Hora: ${formatDateTimePtBr(row.recordedAt)}`, doc.page.margins.left + 10, boxY + 20);
      doc
        .font('Helvetica-Bold')
        .fillColor(row.hasNonConformity ? '#B45309' : '#047857')
        .text(
          row.hasNonConformity ? 'STATUS: COM NÃO CONFORMIDADE' : 'STATUS: CONFORME',
          doc.page.margins.left + contentWidth - 200,
          boxY + 12,
          { width: 190, align: 'right' },
        );

      doc.y = boxY + 46;

      drawPdfTableRow(
        doc,
        [
          { text: 'ITEM', width: 45, align: 'center' },
          { text: 'ITEM DE INSPEÇÃO / VERIFICAÇÃO', width: 245 },
          { text: 'RESP.', width: 50, align: 'center' },
          { text: 'OBSERVAÇÕES / DETALHES', width: contentWidth - 340 },
        ],
        { isHeader: true },
      );

      row.items.forEach((item, i) => {
        const obsParts = [
          item.equipmentName ? `Equip.: ${item.equipmentName}` : null,
          item.defectDescription ? `Defeito: ${item.defectDescription}` : null,
          item.observation ? item.observation : null,
        ].filter(Boolean);

        drawPdfTableRow(
          doc,
          [
            { text: item.itemCode, width: 45, align: 'center' },
            { text: item.questionText, width: 245 },
            { text: item.answer ? 'SIM' : 'NÃO', width: 50, align: 'center' },
            { text: obsParts.join(' | ') || '-', width: contentWidth - 340 },
          ],
          { isZebra: i % 2 === 1, isWarning: item.isNonConformity },
        );
      });
    });
  });
}

export function generateTreatmentsPdf(
  rows: TreatmentReportRow[],
  opts: { includePhotos?: boolean } = { includePhotos: true },
): Promise<Buffer> {
  return buildPdfBuffer((doc) => {
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    drawPdfHeader(
      doc,
      'MEDIÇÃO DE TRATAMENTO DIÁRIO – ETA',
      'Consórcio Ponte Rio Tocantins (CPRT)',
    );

    if (rows.length === 0) {
      doc.fontSize(11).text('Nenhum registro encontrado.');
      return;
    }

    drawPdfTableRow(
      doc,
      [
        { text: 'INÍCIO', width: 85, align: 'center' },
        { text: 'TÉRMINO', width: 85, align: 'center' },
        { text: 'OPERADOR', width: 105 },
        { text: 'INICIAL', width: 60, align: 'center' },
        { text: 'FINAL', width: 60, align: 'center' },
        { text: 'CONSUMO', width: 65, align: 'center' },
        { text: 'STATUS', width: contentWidth - 460, align: 'center' },
      ],
      { isHeader: true },
    );

    let totalConsumption = 0;
    rows.forEach((row, i) => {
      if (row.consumption) totalConsumption += Math.trunc(Number(row.consumption));
      const initialInt = `${Math.trunc(Number(row.initialReading))} m³`;
      const finalInt = row.finalReading ? `${Math.trunc(Number(row.finalReading))} m³` : '-';
      const consInt = row.consumption ? `${Math.trunc(Number(row.consumption))} m³` : '-';

      drawPdfTableRow(
        doc,
        [
          { text: formatDateTimePtBr(row.startedAt), width: 85, align: 'center' },
          { text: formatDateTimePtBr(row.finishedAt), width: 85, align: 'center' },
          { text: row.operatorName, width: 105 },
          { text: initialInt, width: 60, align: 'center' },
          { text: finalInt, width: 60, align: 'center' },
          { text: consInt, width: 65, align: 'center' },
          {
            text: row.status === 'CONCLUIDO' ? 'Concluído' : 'Em andamento',
            width: contentWidth - 460,
            align: 'center',
          },
        ],
        { isZebra: i % 2 === 1 },
      );

      if (row.observation) {
        drawPdfTableRow(
          doc,
          [{ text: `Observação: ${row.observation}`, width: contentWidth }],
          { isZebra: i % 2 === 1 },
        );
      }
    });

    doc.moveDown(0.8);
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(`#${NAVY}`)
      .text(
        `Consumo Total no Período: ${Math.trunc(totalConsumption)} m³`,
        doc.page.margins.left,
        doc.y,
        { width: contentWidth, align: 'right' },
      );

  const attachments: PdfPhotoAttachment[] = [];
  if (opts?.includePhotos !== false) {
    for (const row of rows) {
      if (row.initialPhotoBuffer) {
        attachments.push({
          title: `Hidrômetro — Medição Inicial (${Math.trunc(Number(row.initialReading))} m³)`,
          operatorName: row.operatorName,
          timestamp: row.startedAt,
          buffer: row.initialPhotoBuffer,
        });
      }
      if (row.finalPhotoBuffer && row.finalReading) {
        attachments.push({
          title: `Hidrômetro — Medição Final (${Math.trunc(Number(row.finalReading))} m³)`,
          operatorName: row.operatorName,
          timestamp: row.finishedAt ?? row.startedAt,
          buffer: row.finalPhotoBuffer,
        });
      }
    }
  }
  drawPdfPhotoAnnex(doc, attachments);
});
}

export function generateWaterTrucksPdf(rows: WaterTruckReportRow[]): Promise<Buffer> {
  return buildPdfBuffer((doc) => {
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    drawPdfHeader(
      doc,
      'CONTROLE DE VOLUMES RETIRADOS – ABASTECIMENTO DE PIPA',
      'Consórcio Ponte Rio Tocantins (CPRT)',
    );

    if (rows.length === 0) {
      doc.fontSize(11).text('Nenhum registro encontrado.');
      return;
    }

    let totalEstimated = 0;
    let totalTank = 0;

    rows.forEach((row, i) => {
      totalEstimated += Number(row.estimatedVolume);
      totalTank += Number(row.tankVolume);

      if (i > 0) doc.moveDown(0.8);

      drawPdfTableRow(
        doc,
        [
          { text: 'DATA / HORA', width: 95, align: 'center' },
          { text: 'PLACA', width: 65, align: 'center' },
          { text: 'VOL. EST. (l)', width: 65, align: 'center' },
          { text: 'VOL. TANQUE (l)', width: 70, align: 'center' },
          { text: 'MOTORISTA', width: 130 },
          { text: 'OPERADOR', width: contentWidth - 425 },
        ],
        { isHeader: true },
      );

      drawPdfTableRow(doc, [
        { text: formatDateTimePtBr(row.suppliedAt), width: 95, align: 'center' },
        { text: row.plate, width: 65, align: 'center' },
        { text: `${Math.trunc(Number(row.estimatedVolume)).toLocaleString('pt-BR')} l`, width: 65, align: 'center' },
        { text: `${Math.trunc(Number(row.tankVolume)).toLocaleString('pt-BR')} l`, width: 70, align: 'center' },
        { text: `${row.driverName} (${row.driverChapa})`, width: 130 },
        { text: row.operatorName, width: contentWidth - 425 },
      ]);

      if (row.observation) {
        drawPdfTableRow(doc, [{ text: `Observação: ${row.observation}`, width: contentWidth }]);
      }

      if (row.signatureBuffer && row.signatureBuffer.length > 0) {
        if (doc.y + 70 > doc.page.height - doc.page.margins.bottom) {
          doc.addPage();
        }
        const sigY = doc.y + 6;
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor('#475569')
          .text('Assinatura do Motorista:', doc.page.margins.left, sigY);
        try {
          doc.image(row.signatureBuffer, doc.page.margins.left, sigY + 12, { fit: [170, 46] });
          doc.y = sigY + 64;
        } catch {
          doc.text('[Assinatura registrada]', doc.page.margins.left, sigY + 12);
          doc.y = sigY + 30;
        }
      }
    });

    doc.moveDown(0.5);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(`#${NAVY}`)
      .text(
        `Totais — Volume Estimado: ${Math.trunc(totalEstimated).toLocaleString('pt-BR')} l | Volume do Tanque: ${Math.trunc(totalTank).toLocaleString('pt-BR')} l`,
        doc.page.margins.left,
        doc.y,
        { width: contentWidth, align: 'right' },
      );

    const attachments: PdfPhotoAttachment[] = [];
    for (const row of rows) {
      if (row.truckPhotoBuffer) {
        attachments.push({
          title: `Foto Frontal do Caminhão — Placa ${row.plate}`,
          operatorName: row.operatorName,
          timestamp: row.suppliedAt,
          buffer: row.truckPhotoBuffer,
        });
      }
    }
    drawPdfPhotoAnnex(doc, attachments);
  });
}

export async function generateChlorineExcel(rows: ChlorineReportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const cols = [
    { header: 'DATA / HORA', key: 'recordedAt', width: 22 },
    { header: 'OPERADOR', key: 'operatorName', width: 28 },
    { header: 'ANÁLISE', key: 'analysis', width: 28 },
    { header: 'RESULTADO', key: 'result', width: 16 },
    { header: 'UNIDADE', key: 'unit', width: 14 },
  ];

  const ws = setupStyledSheet(
    wb,
    'Cloro Residual Livre',
    'CONTROLE DIÁRIO DE CLORO RESIDUAL LIVRE – ETA (CPRT)',
    cols,
  );

  rows.forEach((row, idx) => {
    const formattedResult = Number(row.result).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const dataRow = ws.addRow([
      formatDateTimePtBr(row.recordedAt),
      row.operatorName,
      row.analysis,
      formattedResult,
      row.unit,
    ]);
    styleDataRow(dataRow, idx % 2 === 1, [1, 4, 5]);
  });

  autoFitSheet(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function generateChlorinePdf(
  rows: ChlorineReportRow[],
  opts: { includePhotos?: boolean } = { includePhotos: true },
): Promise<Buffer> {
  return buildPdfBuffer((doc) => {
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    drawPdfHeader(
      doc,
      'CONTROLE DIÁRIO DE CLORO RESIDUAL LIVRE – ETA',
      'Consórcio Ponte Rio Tocantins (CPRT)',
    );

    if (rows.length === 0) {
      doc.fontSize(11).text('Nenhum registro encontrado.');
      return;
    }

    drawPdfTableRow(
      doc,
      [
        { text: 'DATA / HORA', width: 105, align: 'center' },
        { text: 'OPERADOR', width: 150 },
        { text: 'ANÁLISE', width: contentWidth - 385 },
        { text: 'RESULTADO', width: 70, align: 'center' },
        { text: 'UNIDADE', width: 60, align: 'center' },
      ],
      { isHeader: true },
    );

    rows.forEach((row, i) => {
      const formattedResult = Number(row.result).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      drawPdfTableRow(
        doc,
        [
          { text: formatDateTimePtBr(row.recordedAt), width: 105, align: 'center' },
          { text: row.operatorName, width: 150 },
          { text: row.analysis, width: contentWidth - 385 },
          { text: formattedResult, width: 70, align: 'center' },
          { text: row.unit, width: 60, align: 'center' },
        ],
        { isZebra: i % 2 === 1 },
      );
    });

    const attachments: PdfPhotoAttachment[] = [];
    if (opts.includePhotos !== false) {
      for (const row of rows) {
        if (row.photoBuffer) {
          const formattedResult = Number(row.result).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });
          attachments.push({
            title: `Foto da Análise — ${row.analysis} (${formattedResult} ${row.unit})`,
            operatorName: row.operatorName,
            timestamp: row.recordedAt,
            buffer: row.photoBuffer,
          });
        }
      }
    }
    drawPdfPhotoAnnex(doc, attachments);
  });
}

export async function generateChecklistsPeriodExcel(rows: ChecklistReportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ordered = [...rows].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());

  const cols = [
    { header: 'ITEM', key: 'item', width: 10 },
    { header: 'ITEM DE INSPEÇÃO / VERIFICAÇÃO', key: 'question', width: 54 },
    ...ordered.map((r, i) => ({
      header: formatDateTimePtBr(r.recordedAt),
      key: `col_${i}`,
      width: 22,
    })),
  ];

  const ws = setupStyledSheet(
    wb,
    'Histórico Check-list ETA',
    'HISTÓRICO DE CHECK-LIST DIÁRIO – ESTAÇÃO DE TRATAMENTO DE ÁGUA (CPRT)',
    cols,
  );

  // Operator row
  const opRow = ws.addRow(['-', 'OPERADOR RESPONSÁVEL', ...ordered.map((r) => r.operatorName)]);
  styleDataRow(opRow, true, [1, ...ordered.map((_, i) => i + 3)]);
  opRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10, color: { argb: NAVY }, name: 'Calibri' };
  });

  // Matrix rows: each of the 17 questions
  CHECKLIST_QUESTIONS.forEach((q, idx) => {
    const cells: string[] = [q.code, q.question];
    const nonConfCols: number[] = [];

    ordered.forEach((entry, colIdx) => {
      const item = entry.items.find((it) => it.itemCode === q.code);
      if (!item) {
        cells.push('-');
        return;
      }
      const base = item.answer ? 'SIM' : 'NÃO';
      if (item.isNonConformity) {
        nonConfCols.push(colIdx + 3);
        const details = [
          item.equipmentName ? `Equip: ${item.equipmentName}` : null,
          item.defectDescription ? `Defeito: ${item.defectDescription}` : null,
          item.observation ? item.observation : null,
        ]
          .filter(Boolean)
          .join(' | ');
        cells.push(details ? `${base}\n(${details})` : base);
      } else {
        cells.push(base);
      }
    });

    const dataRow = ws.addRow(cells);
    styleDataRow(dataRow, idx % 2 === 1, [1, ...ordered.map((_, i) => i + 3)]);
    for (const colNum of nonConfCols) {
      dataRow.getCell(colNum).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FEF3C7' },
      };
    }
  });

  autoFitSheet(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function generateChecklistsPeriodPdf(rows: ChecklistReportRow[]): Promise<Buffer> {
  return buildPdfBuffer((doc) => {
    const ordered = [...rows].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    if (ordered.length === 0) {
      drawPdfHeader(
        doc,
        'HISTÓRICO DE CHECK-LIST DIÁRIO – ETA',
        'Consórcio Ponte Rio Tocantins (CPRT)',
      );
      doc.fontSize(11).text('Nenhum registro encontrado para o período selecionado.');
      return;
    }

    const chunkSize = 5;
    for (let start = 0; start < ordered.length; start += chunkSize) {
      if (start > 0) doc.addPage();
      const chunk = ordered.slice(start, start + chunkSize);

      drawPdfHeader(
        doc,
        'HISTÓRICO DE CHECK-LIST DIÁRIO – ETA',
        'Consórcio Ponte Rio Tocantins (CPRT)',
      );

      const itemColW = 40;
      const dateColW = 82;
      const questionColW = contentWidth - itemColW - chunk.length * dateColW;

      drawPdfTableRow(
        doc,
        [
          { text: 'ITEM', width: itemColW, align: 'center' },
          { text: 'ITEM DE INSPEÇÃO / VERIFICAÇÃO', width: questionColW },
          ...chunk.map((r) => ({
            text: formatDateTimePtBr(r.recordedAt),
            width: dateColW,
            align: 'center' as const,
          })),
        ],
        { isHeader: true },
      );

      drawPdfTableRow(
        doc,
        [
          { text: '-', width: itemColW, align: 'center' },
          { text: 'OPERADOR RESPONSÁVEL', width: questionColW },
          ...chunk.map((r) => ({
            text: r.operatorName,
            width: dateColW,
            align: 'center' as const,
          })),
        ],
        { isZebra: true },
      );

      CHECKLIST_QUESTIONS.forEach((q, i) => {
        const hasAnyWarn = chunk.some((entry) => {
          const it = entry.items.find((x) => x.itemCode === q.code);
          return Boolean(it?.isNonConformity);
        });

        drawPdfTableRow(
          doc,
          [
            { text: q.code, width: itemColW, align: 'center' },
            { text: q.question, width: questionColW },
            ...chunk.map((entry) => {
              const it = entry.items.find((x) => x.itemCode === q.code);
              if (!it) return { text: '-', width: dateColW, align: 'center' as const };
              const ans = it.answer ? 'SIM' : 'NÃO';
              return {
                text: it.isNonConformity ? `${ans} (!)` : ans,
                width: dateColW,
                align: 'center' as const,
              };
            }),
          ],
          { isZebra: i % 2 === 1, isWarning: hasAnyWarn },
        );
      });

      // List non-conformity details below the matrix for this chunk
      const notes: string[] = [];
      for (const entry of chunk) {
        for (const it of entry.items) {
          if (it.isNonConformity) {
            const parts = [
              it.equipmentName ? `Equip.: ${it.equipmentName}` : null,
              it.defectDescription ? `Defeito: ${it.defectDescription}` : null,
              it.observation,
            ].filter(Boolean);
            notes.push(
              `[${formatDateTimePtBr(entry.recordedAt)} • Item ${it.itemCode}] ${parts.join(' | ')}`,
            );
          }
        }
      }
      if (notes.length > 0) {
        doc.moveDown(0.6);
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(`#${NAVY}`)
          .text('Observações de Não Conformidades:', doc.page.margins.left, doc.y);
        doc.font('Helvetica').fontSize(8.5).fillColor('#334155');
        notes.forEach((n) => doc.text(`• ${n}`, doc.page.margins.left, doc.y + 2, { width: contentWidth }));
      }
    }
  }, 'landscape');
}

export async function generateWellControlExcel(summary: WellControlSummary): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const cols = [
    { header: 'CONSUMIDOR / ORIGEM', key: 'consumer', width: 24 },
    { header: 'INÍCIO', key: 'startedAt', width: 20 },
    { header: 'TÉRMINO', key: 'finishedAt', width: 20 },
    { header: 'MEDIÇÃO INICIAL (m³)', key: 'initialReading', width: 22 },
    { header: 'MEDIÇÃO FINAL (m³)', key: 'finalReading', width: 22 },
    { header: 'CONSUMO (m³)', key: 'consumption', width: 16 },
    { header: 'STATUS', key: 'status', width: 16 },
    { header: 'OPERADOR', key: 'operatorName', width: 24 },
  ];

  const ws = setupStyledSheet(
    wb,
    'Controle do Poço',
    'CONTROLE DO POÇO — CICLO DE USO (ETA - PREFEITURA CPRT / CENTRAL DE CONCRETO)',
    cols,
  );

  summary.rows.forEach((row, idx) => {
    const dataRow = ws.addRow([
      row.consumer,
      formatDateTimePtBr(row.startedAt),
      row.finishedAt ? formatDateTimePtBr(row.finishedAt) : 'Em uso',
      row.initialReading,
      row.finalReading ?? '-',
      row.consumption ?? '-',
      row.status === 'CONCLUIDO' ? 'Concluído' : 'Em andamento',
      row.operatorName,
    ]);
    const isCentral = row.consumer === 'Central de Concreto';
    styleDataRow(dataRow, idx % 2 === 1, [2, 3, 4, 5, 6, 7], isCentral);
  });

  const addTotalRow = (label: string, val: number) => {
    const r = ws.addRow([label, '', '', '', '', val, '', '']);
    r.height = 24;
    r.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
      cell.font = { bold: true, size: 10, color: { argb: NAVY }, name: 'Calibri' };
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 6 ? 'center' : 'left' };
      cell.border = THIN_BORDER;
    });
  };

  addTotalRow('TOTAL ETA - PREFEITURA CPRT (m³)', summary.totalPrefeitura);
  addTotalRow('TOTAL CENTRAL DE CONCRETO (m³)', summary.totalCentralConcreto);
  addTotalRow('TOTAL GERAL DO POÇO (m³)', summary.totalGeral);

  autoFitSheet(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function generateWellControlPdf(summary: WellControlSummary): Promise<Buffer> {
  return buildPdfBuffer((doc) => {
    const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    drawPdfHeader(
      doc,
      'CONTROLE DO POÇO — CICLO DE USO',
      'ETA - Prefeitura CPRT / Central de Concreto • Consórcio Ponte Rio Tocantins',
    );

    if (summary.rows.length === 0) {
      doc.fontSize(11).text('Nenhum ciclo encontrado para o período selecionado.');
      return;
    }

    drawPdfTableRow(
      doc,
      [
        { text: 'CONSUMIDOR', width: 105 },
        { text: 'INÍCIO', width: 85, align: 'center' },
        { text: 'TÉRMINO', width: 85, align: 'center' },
        { text: 'INICIAL', width: 58, align: 'center' },
        { text: 'FINAL', width: 58, align: 'center' },
        { text: 'CONSUMO', width: 62, align: 'center' },
        { text: 'STATUS', width: contentWidth - 453, align: 'center' },
      ],
      { isHeader: true },
    );

    summary.rows.forEach((row, i) => {
      drawPdfTableRow(
        doc,
        [
          { text: row.consumer, width: 105 },
          { text: formatDateTimePtBr(row.startedAt), width: 85, align: 'center' },
          {
            text: row.finishedAt ? formatDateTimePtBr(row.finishedAt) : 'Em uso',
            width: 85,
            align: 'center',
          },
          { text: `${row.initialReading} m³`, width: 58, align: 'center' },
          {
            text: row.finalReading !== null ? `${row.finalReading} m³` : '-',
            width: 58,
            align: 'center',
          },
          {
            text: row.consumption !== null ? `${row.consumption} m³` : '-',
            width: 62,
            align: 'center',
          },
          {
            text: row.status === 'CONCLUIDO' ? 'Concluído' : 'Em andamento',
            width: contentWidth - 453,
            align: 'center',
          },
        ],
        { isZebra: i % 2 === 1, isWarning: row.consumer === 'Central de Concreto' },
      );
    });

    doc.moveDown(0.8);
    const boxY = doc.y;
    doc
      .rect(doc.page.margins.left, boxY, contentWidth, 48)
      .fillAndStroke(`#${HEADER_BG}`, `#${BORDER_COLOR}`);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(`#${NAVY}`)
      .text(
        `Total ETA - Prefeitura CPRT: ${summary.totalPrefeitura} m³   |   Total Central de Concreto: ${summary.totalCentralConcreto} m³`,
        doc.page.margins.left + 12,
        boxY + 10,
        { width: contentWidth - 24, align: 'right' },
      );
    doc
      .fontSize(10.5)
      .text(
        `Total Geral do Poço no Período: ${summary.totalGeral} m³`,
        doc.page.margins.left + 12,
        boxY + 26,
        { width: contentWidth - 24, align: 'right' },
      );
  });
}
