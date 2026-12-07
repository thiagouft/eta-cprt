import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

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
  signatureBuffer?: Buffer | null;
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

function buildPdfBuffer(render: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4' });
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

export function generateTreatmentsPdf(rows: TreatmentReportRow[]): Promise<Buffer> {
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
      .text(`Consumo Total no Período: ${Math.trunc(totalConsumption)} m³`, { align: 'right' });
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
        { align: 'right' },
      );
  });
}
