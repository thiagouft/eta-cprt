export type WellConsumer = 'ETA - Prefeitura CPRT' | 'Central de Concreto';

export interface TreatmentForWellCycle {
  id: string;
  operatorName: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
  initialReading: string;
  finalReading: string | null;
  consumption: string | null;
}

export interface WellControlCycleRow {
  consumer: WellConsumer;
  startedAt: Date;
  finishedAt: Date | null;
  initialReading: number;
  finalReading: number | null;
  consumption: number | null;
  operatorName: string;
  status: 'CONCLUIDO' | 'EM_ANDAMENTO';
}

export interface WellControlSummary {
  rows: WellControlCycleRow[];
  totalPrefeitura: number;
  totalCentralConcreto: number;
  totalGeral: number;
}

export function buildWellControlCycles(
  treatmentsAsc: TreatmentForWellCycle[],
  filter?: { startDate?: Date; endDate?: Date },
): WellControlSummary {
  const ordered = [...treatmentsAsc].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  );

  const allCycles: WellControlCycleRow[] = [];

  for (let i = 0; i < ordered.length; i += 1) {
    const current = ordered[i];
    const next = i + 1 < ordered.length ? ordered[i + 1] : null;

    const initialInt = Math.trunc(Number(current.initialReading));
    const finalInt =
      current.finalReading !== null ? Math.trunc(Number(current.finalReading)) : null;
    const consInt =
      current.consumption !== null
        ? Math.trunc(Number(current.consumption))
        : finalInt !== null
          ? Math.max(0, finalInt - initialInt)
          : null;

    // 1. ETA - Prefeitura CPRT cycle (during water treatment)
    allCycles.push({
      consumer: 'ETA - Prefeitura CPRT',
      startedAt: current.startedAt,
      finishedAt: current.finishedAt,
      initialReading: initialInt,
      finalReading: finalInt,
      consumption: consInt,
      operatorName: current.operatorName,
      status: current.status === 'CONCLUIDO' ? 'CONCLUIDO' : 'EM_ANDAMENTO',
    });

    // 2. Central de Concreto cycle (from end of current treatment until start of next treatment)
    if (current.status === 'CONCLUIDO' && current.finishedAt && finalInt !== null) {
      if (next) {
        const nextInitialInt = Math.trunc(Number(next.initialReading));
        const centralConsumption = nextInitialInt - finalInt;
        if (centralConsumption > 0) {
          allCycles.push({
            consumer: 'Central de Concreto',
            startedAt: current.finishedAt,
            finishedAt: next.startedAt,
            initialReading: finalInt,
            finalReading: nextInitialInt,
            consumption: centralConsumption,
            operatorName: '-',
            status: 'CONCLUIDO',
          });
        }
      } else {
        allCycles.push({
          consumer: 'Central de Concreto',
          startedAt: current.finishedAt,
          finishedAt: null,
          initialReading: finalInt,
          finalReading: null,
          consumption: null,
          operatorName: '-',
          status: 'EM_ANDAMENTO',
        });
      }
    }
  }

  const filtered = allCycles.filter((row) => {
    if (filter?.startDate && row.startedAt < filter.startDate) return false;
    if (filter?.endDate && row.startedAt > filter.endDate) return false;
    return true;
  });

  let totalPrefeitura = 0;
  let totalCentralConcreto = 0;

  for (const r of filtered) {
    if (r.consumption !== null) {
      if (r.consumer === 'ETA - Prefeitura CPRT') totalPrefeitura += r.consumption;
      else totalCentralConcreto += r.consumption;
    }
  }

  return {
    rows: filtered,
    totalPrefeitura,
    totalCentralConcreto,
    totalGeral: totalPrefeitura + totalCentralConcreto,
  };
}
