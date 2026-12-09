import { describe, expect, it } from 'vitest';
import { buildWellControlCycles } from '../services/well-control.service.js';

describe('buildWellControlCycles', () => {
  it('alternates ETA - Prefeitura CPRT and Central de Concreto cycles and sums totals', () => {
    const t1 = {
      id: '1',
      operatorName: 'João',
      status: 'CONCLUIDO',
      startedAt: new Date('2026-12-07T08:00:00Z'),
      finishedAt: new Date('2026-12-07T09:00:00Z'),
      initialReading: '3989',
      finalReading: '4009',
      consumption: '20',
    };
    const t2 = {
      id: '2',
      operatorName: 'Maria',
      status: 'CONCLUIDO',
      startedAt: new Date('2026-12-07T14:00:00Z'),
      finishedAt: new Date('2026-12-07T15:00:00Z'),
      initialReading: '4050',
      finalReading: '4085',
      consumption: '35',
    };

    const summary = buildWellControlCycles([t2, t1]); // unsorted input

    expect(summary.rows).toHaveLength(4);
    expect(summary.rows[0]).toMatchObject({
      consumer: 'ETA - Prefeitura CPRT',
      initialReading: 3989,
      finalReading: 4009,
      consumption: 20,
      status: 'CONCLUIDO',
    });
    expect(summary.rows[1]).toMatchObject({
      consumer: 'Central de Concreto',
      initialReading: 4009,
      finalReading: 4050,
      consumption: 41,
      status: 'CONCLUIDO',
    });
    expect(summary.rows[2]).toMatchObject({
      consumer: 'ETA - Prefeitura CPRT',
      initialReading: 4050,
      finalReading: 4085,
      consumption: 35,
      status: 'CONCLUIDO',
    });
    expect(summary.rows[3]).toMatchObject({
      consumer: 'Central de Concreto',
      initialReading: 4085,
      finalReading: null,
      consumption: null,
      status: 'EM_ANDAMENTO',
    });

    expect(summary.totalPrefeitura).toBe(55);
    expect(summary.totalCentralConcreto).toBe(41);
    expect(summary.totalGeral).toBe(96);
  });

  it('skips Central de Concreto row when there is zero consumption between treatments', () => {
    const t1 = {
      id: '1',
      operatorName: 'João',
      status: 'CONCLUIDO',
      startedAt: new Date('2026-12-07T08:00:00Z'),
      finishedAt: new Date('2026-12-07T09:00:00Z'),
      initialReading: '3989',
      finalReading: '4009',
      consumption: '20',
    };
    const t2 = {
      id: '2',
      operatorName: 'Maria',
      status: 'CONCLUIDO',
      startedAt: new Date('2026-12-07T14:00:00Z'),
      finishedAt: new Date('2026-12-07T15:00:00Z'),
      initialReading: '4009',
      finalReading: '4029',
      consumption: '20',
    };

    const summary = buildWellControlCycles([t1, t2]);
    const centralCompleted = summary.rows.filter(
      (r) => r.consumer === 'Central de Concreto' && r.status === 'CONCLUIDO',
    );
    expect(centralCompleted).toHaveLength(0);
    expect(summary.totalPrefeitura).toBe(40);
    expect(summary.totalCentralConcreto).toBe(0);
  });
});
