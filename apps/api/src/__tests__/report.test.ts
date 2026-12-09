import { describe, expect, it } from 'vitest';
import {
  generateChecklistsExcel,
  generateChecklistsPdf,
  generateChecklistsPeriodExcel,
  generateChecklistsPeriodPdf,
  generateChlorineExcel,
  generateChlorinePdf,
  generateTreatmentsExcel,
  generateTreatmentsPdf,
  generateWaterTrucksExcel,
  generateWaterTrucksPdf,
  generateWellControlExcel,
  generateWellControlPdf,
} from '../services/report.service.js';
import { buildWellControlCycles } from '../services/well-control.service.js';

describe('report generators (Excel & PDF)', () => {
  it('generates valid Excel and PDF buffers for checklists', async () => {
    const sample = [
      {
        id: '1',
        recordedAt: new Date(),
        operatorName: 'João Operador',
        hasNonConformity: false,
        items: [
          {
            section: 1,
            itemCode: '1.1',
            questionText: '1. Os equipamentos apresentam algum mau funcionamento?',
            answer: false,
            isNonConformity: false,
            equipmentName: null,
            defectDescription: null,
            observation: null,
          },
        ],
      },
    ];

    const xlsx = await generateChecklistsExcel(sample);
    const pdf = await generateChecklistsPdf(sample);
    const periodXlsx = await generateChecklistsPeriodExcel(sample);
    const periodPdf = await generateChecklistsPeriodPdf(sample);
    expect(xlsx.length).toBeGreaterThan(500);
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    expect(periodXlsx.length).toBeGreaterThan(500);
    expect(periodPdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('generates valid Excel and PDF buffers for treatments and water trucks', async () => {
    const treatments = [
      {
        id: '1',
        operatorName: 'Maria ETA',
        status: 'CONCLUIDO',
        startedAt: new Date(),
        finishedAt: new Date(),
        initialReading: '1000',
        finalReading: '1050',
        consumption: '50',
        observation: 'Normal',
      },
    ];
    const trucks = [
      {
        id: '1',
        suppliedAt: new Date(),
        operatorName: 'Maria ETA',
        plate: 'ABC1D23',
        estimatedVolume: '10',
        tankVolume: '12',
        driverName: 'Carlos Motorista',
        driverChapa: '00400100001',
        observation: null,
      },
    ];

    expect((await generateTreatmentsExcel(treatments)).length).toBeGreaterThan(500);
    expect((await generateTreatmentsPdf(treatments)).subarray(0, 4).toString()).toBe('%PDF');
    expect((await generateWaterTrucksExcel(trucks)).length).toBeGreaterThan(500);
    expect((await generateWaterTrucksPdf(trucks)).subarray(0, 4).toString()).toBe('%PDF');

    const chlorine = [
      {
        id: '1',
        recordedAt: new Date(),
        operatorName: 'Maria ETA',
        analysis: 'Cloro Residual Livre',
        result: '1.60',
        unit: 'mg/L',
      },
    ];
    expect((await generateChlorineExcel(chlorine)).length).toBeGreaterThan(500);
    expect((await generateChlorinePdf(chlorine)).subarray(0, 4).toString()).toBe('%PDF');

    const wellSummary = buildWellControlCycles([
      {
        id: '1',
        operatorName: 'João',
        status: 'CONCLUIDO',
        startedAt: new Date(),
        finishedAt: new Date(),
        initialReading: '3989',
        finalReading: '4009',
        consumption: '20',
      },
    ]);
    expect((await generateWellControlExcel(wellSummary)).length).toBeGreaterThan(500);
    expect((await generateWellControlPdf(wellSummary)).subarray(0, 4).toString()).toBe('%PDF');
  });
});
