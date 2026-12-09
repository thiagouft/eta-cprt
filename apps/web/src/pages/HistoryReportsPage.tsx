import { useCallback, useEffect, useState } from 'react';
import { Eye, FileSpreadsheet, FileText, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiDownload, apiRequest } from '../services/api';
import { formatDateTimePtBr } from '../utils/date';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Alert } from '../components/ui/Alert';
import { AuthImage } from '../components/media/AuthImage';

type TabKey = 'checklists' | 'treatments' | 'water-trucks' | 'chlorine' | 'well-control';

interface ChecklistSummary {
  id: string;
  recordedAt: string;
  hasNonConformity: boolean;
  operatorName: string;
}

interface ChecklistDetail extends ChecklistSummary {
  items: Array<{
    itemCode: string;
    questionText: string;
    answer: boolean;
    isNonConformity: boolean;
    equipmentName: string | null;
    defectDescription: string | null;
    observation: string | null;
  }>;
}

interface TreatmentRow {
  id: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  initialReading: string;
  finalReading: string | null;
  consumption: string | null;
  initialPhotoId: string;
  finalPhotoId: string | null;
  observation: string | null;
  operatorName: string;
}

interface WaterTruckRow {
  id: string;
  suppliedAt: string;
  plate: string;
  estimatedVolume: string;
  tankVolume: string;
  driverName: string;
  driverChapa: string;
  operatorName: string;
  truckPhotoId: string;
  driverSignatureId: string;
  observation: string | null;
}

interface ChlorineRow {
  id: string;
  recordedAt: string;
  analysis: string;
  result: string;
  unit: string;
  photoId: string;
  operatorName: string;
}

interface WellControlSummaryDto {
  rows: Array<{
    consumer: 'ETA - Prefeitura CPRT' | 'Central de Concreto';
    startedAt: string;
    finishedAt: string | null;
    initialReading: number;
    finalReading: number | null;
    consumption: number | null;
    operatorName: string;
    status: 'CONCLUIDO' | 'EM_ANDAMENTO';
  }>;
  totalPrefeitura: number;
  totalCentralConcreto: number;
  totalGeral: number;
}

export function HistoryReportsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>('checklists');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(false);

  const [checklists, setChecklists] = useState<ChecklistSummary[]>([]);
  const [treatments, setTreatments] = useState<TreatmentRow[]>([]);
  const [waterTrucks, setWaterTrucks] = useState<WaterTruckRow[]>([]);
  const [chlorineRows, setChlorineRows] = useState<ChlorineRow[]>([]);
  const [wellControl, setWellControl] = useState<WellControlSummaryDto | null>(null);

  const [selectedChecklist, setSelectedChecklist] = useState<ChecklistDetail | null>(null);
  const [selectedTreatment, setSelectedTreatment] = useState<TreatmentRow | null>(null);
  const [selectedTruck, setSelectedTruck] = useState<WaterTruckRow | null>(null);
  const [selectedChlorine, setSelectedChlorine] = useState<ChlorineRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    rowTab: TabKey;
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    return params.toString();
  }, [startDate, endDate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = buildQuery();
      const suffix = q ? `?${q}` : '';
      if (tab === 'checklists') {
        setChecklists(await apiRequest<ChecklistSummary[]>(`/checklists${suffix}`));
      } else if (tab === 'treatments') {
        setTreatments(await apiRequest<TreatmentRow[]>(`/treatments${suffix}`));
      } else if (tab === 'water-trucks') {
        setWaterTrucks(await apiRequest<WaterTruckRow[]>(`/water-trucks${suffix}`));
      } else if (tab === 'chlorine') {
        setChlorineRows(await apiRequest<ChlorineRow[]>(`/chlorine${suffix}`));
      } else {
        setWellControl(await apiRequest<WellControlSummaryDto>(`/well-control${suffix}`));
      }
    } finally {
      setLoading(false);
    }
  }, [tab, buildQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportPeriod = async (format: 'xlsx' | 'pdf') => {
    const q = buildQuery();
    const sep = q ? `&${q}` : '';
    const filenameMap: Record<Exclude<TabKey, 'water-trucks'>, string> = {
      checklists: `historico-checklist-eta.${format}`,
      treatments: `historico-tratamento-eta.${format}`,
      chlorine: `historico-cloro-residual.${format}`,
      'well-control': `relatorio-controle-poco.${format}`,
    };
    if (tab === 'water-trucks') return;
    await apiDownload(`/reports/${tab}?format=${format}${sep}`, filenameMap[tab]);
  };

  const handleExportRow = async (
    rowTab: TabKey,
    id: string,
    format: 'xlsx' | 'pdf',
    dateIso: string,
    extra?: string,
  ) => {
    const datePart = dateIso.slice(0, 10);
    const prefixMap: Record<TabKey, string> = {
      checklists: 'checklist-eta',
      treatments: 'tratamento-eta',
      'water-trucks': `abastecimento-pipa${extra ? `-${extra}` : ''}`,
      chlorine: 'cloro-residual',
      'well-control': 'controle-poco',
    };
    await apiDownload(
      `/reports/${rowTab}/${id}?format=${format}`,
      `${prefixMap[rowTab]}-${datePart}.${format}`,
    );
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedbackMsg(null);
    setFeedbackError(null);
    try {
      await apiRequest(`/${deleteTarget.rowTab}/${deleteTarget.id}`, { method: 'DELETE' });
      setFeedbackMsg(`Registro "${deleteTarget.label}" excluído com sucesso.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao excluir registro');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const renderExportButtons = (
    rowTab: TabKey,
    id: string,
    dateIso: string,
    extra?: string,
  ) => {
    const label = `${formatDateTimePtBr(dateIso)}${extra ? ` (${extra})` : ''}`;
    return (
      <>
        {user?.permissions.exportReports && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Gerar Excel deste registro"
              aria-label="Gerar Excel deste registro"
              className="px-2.5"
              onClick={() => handleExportRow(rowTab, id, 'xlsx', dateIso, extra)}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              title="Gerar PDF deste registro"
              aria-label="Gerar PDF deste registro"
              className="px-2.5"
              onClick={() => handleExportRow(rowTab, id, 'pdf', dateIso, extra)}
            >
              <FileText className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </Button>
          </>
        )}
        {user?.permissions.deleteRecords && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            title="Excluir este registro"
            aria-label="Excluir este registro"
            className="px-2.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            onClick={() => setDeleteTarget({ rowTab, id, label })}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </>
    );
  };

  const openChecklistDetail = async (id: string) => {
    const detail = await apiRequest<ChecklistDetail>(`/checklists/${id}`);
    setSelectedChecklist(detail);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Histórico e Relatórios
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Pesquise registros por período, visualize evidências fotográficas e exporte em Excel ou PDF.
        </p>
      </div>

      {feedbackMsg && <Alert tone="success">{feedbackMsg}</Alert>}
      {feedbackError && <Alert tone="danger">{feedbackError}</Alert>}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['checklists', 'Check-list Diário'],
            ['treatments', 'Tratamento de Água'],
            ['water-trucks', 'Abastecimento de Pipa'],
            ['chlorine', 'Cloro Residual Livre'],
            ['well-control', 'Controle do Poço'],
          ] as Array<[TabKey, string]>
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            variant={tab === key ? 'primary' : 'outline'}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      <Card className="p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Input
            label="Data Inicial"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="Data Final"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          <Button type="button" variant="outline" onClick={loadData}>
            Filtrar
          </Button>
          {(startDate || endDate) && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
            >
              Limpar
            </Button>
          )}
        </div>

        {user?.permissions.exportReports && tab !== 'water-trucks' && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => handleExportPeriod('xlsx')}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel (Período)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleExportPeriod('pdf')}
            >
              <FileText className="h-4 w-4" />
              PDF (Período)
            </Button>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Carregando registros...</p>
        ) : tab === 'checklists' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Operador</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {checklists.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      Nenhum check-list encontrado.
                    </td>
                  </tr>
                ) : (
                  checklists.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">{formatDateTimePtBr(row.recordedAt)}</td>
                      <td className="px-4 py-3 font-medium">{row.operatorName}</td>
                      <td className="px-4 py-3">
                        <Badge tone={row.hasNonConformity ? 'warning' : 'success'}>
                          {row.hasNonConformity ? 'Com Não Conformidade' : 'Conforme'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                          {renderExportButtons('checklists', row.id, row.recordedAt)}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Ver detalhes"
                            aria-label="Ver detalhes"
                            className="px-2.5"
                            onClick={() => openChecklistDetail(row.id)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'treatments' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Início</th>
                  <th className="px-4 py-3">Operador</th>
                  <th className="px-4 py-3">Inicial (m³)</th>
                  <th className="px-4 py-3">Final (m³)</th>
                  <th className="px-4 py-3">Consumo (m³)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {treatments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      Nenhuma medição encontrada.
                    </td>
                  </tr>
                ) : (
                  treatments.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDateTimePtBr(row.startedAt)}
                      </td>
                      <td className="px-4 py-3 font-medium">{row.operatorName}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {Math.trunc(Number(row.initialReading))} m³
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {row.finalReading ? `${Math.trunc(Number(row.finalReading))} m³` : '-'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-teal-700 dark:text-teal-300">
                        {row.consumption ? `${Math.trunc(Number(row.consumption))} m³` : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={row.status === 'CONCLUIDO' ? 'success' : 'warning'}>
                          {row.status === 'CONCLUIDO' ? 'Concluído' : 'Em andamento'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                          {renderExportButtons('treatments', row.id, row.startedAt)}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Ver fotos e detalhes"
                            aria-label="Ver fotos e detalhes"
                            className="px-2.5"
                            onClick={() => setSelectedTreatment(row)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'water-trucks' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Placa</th>
                  <th className="px-4 py-3">Vol. Estimado (l)</th>
                  <th className="px-4 py-3">Vol. Tanque (l)</th>
                  <th className="px-4 py-3">Motorista</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {waterTrucks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      Nenhum abastecimento encontrado.
                    </td>
                  </tr>
                ) : (
                  waterTrucks.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">{formatDateTimePtBr(row.suppliedAt)}</td>
                      <td className="px-4 py-3 font-mono font-bold">{row.plate}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {Math.trunc(Number(row.estimatedVolume)).toLocaleString('pt-BR')} l
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {Math.trunc(Number(row.tankVolume)).toLocaleString('pt-BR')} l
                      </td>
                      <td className="px-4 py-3">
                        {row.driverName}{' '}
                        <span className="text-xs text-slate-400">({row.driverChapa})</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                          {renderExportButtons('water-trucks', row.id, row.suppliedAt, row.plate)}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Ver evidências"
                            aria-label="Ver evidências"
                            className="px-2.5"
                            onClick={() => setSelectedTruck(row)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'chlorine' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Operador</th>
                  <th className="px-4 py-3">Análise</th>
                  <th className="px-4 py-3">Resultado</th>
                  <th className="px-4 py-3">Unidade</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {chlorineRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      Nenhuma leitura de cloro encontrada.
                    </td>
                  </tr>
                ) : (
                  chlorineRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDateTimePtBr(row.recordedAt)}
                      </td>
                      <td className="px-4 py-3 font-medium">{row.operatorName}</td>
                      <td className="px-4 py-3">{row.analysis}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-700 dark:text-emerald-300">
                        {Number(row.result).toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="px-4 py-3">{row.unit}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-nowrap items-center justify-end gap-1.5">
                          {renderExportButtons('chlorine', row.id, row.recordedAt)}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            title="Ver foto da análise"
                            aria-label="Ver foto da análise"
                            className="px-2.5"
                            onClick={() => setSelectedChlorine(row)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-4">
            {wellControl && (
              <div className="grid gap-3 p-4 sm:grid-cols-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                <div className="rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">ETA - Prefeitura CPRT</p>
                  <p className="text-lg font-bold text-sky-700 dark:text-sky-300">
                    {wellControl.totalPrefeitura} m³
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Central de Concreto</p>
                  <p className="text-lg font-bold text-amber-700 dark:text-amber-300">
                    {wellControl.totalCentralConcreto} m³
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Geral do Poço</p>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                    {wellControl.totalGeral} m³
                  </p>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Consumidor</th>
                    <th className="px-4 py-3">Início</th>
                    <th className="px-4 py-3">Término</th>
                    <th className="px-4 py-3">Inicial (m³)</th>
                    <th className="px-4 py-3">Final (m³)</th>
                    <th className="px-4 py-3">Consumo (m³)</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {!wellControl || wellControl.rows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                        Nenhum ciclo encontrado para o período.
                      </td>
                    </tr>
                  ) : (
                    wellControl.rows.map((row, idx) => (
                      <tr
                        key={`${row.consumer}-${row.startedAt}-${idx}`}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                      >
                        <td className="px-4 py-3">
                          <Badge tone={row.consumer === 'ETA - Prefeitura CPRT' ? 'info' : 'warning'}>
                            {row.consumer}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {formatDateTimePtBr(row.startedAt)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {row.finishedAt ? formatDateTimePtBr(row.finishedAt) : 'Em uso'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">{row.initialReading} m³</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {row.finalReading !== null ? `${row.finalReading} m³` : '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold text-teal-700 dark:text-teal-300">
                          {row.consumption !== null ? `${row.consumption} m³` : '-'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={row.status === 'CONCLUIDO' ? 'success' : 'warning'}>
                            {row.status === 'CONCLUIDO' ? 'Concluído' : 'Em andamento'}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selectedChecklist)}
        onClose={() => setSelectedChecklist(null)}
        title="Detalhes do Check-list Diário"
      >
        {selectedChecklist && (
          <div className="space-y-3 text-sm">
            <p className="text-slate-500">
              <strong>Operador:</strong> {selectedChecklist.operatorName} •{' '}
              <strong>Data:</strong> {formatDateTimePtBr(selectedChecklist.recordedAt)}
            </p>
            <div className="space-y-2">
              {selectedChecklist.items.map((item) => (
                <div
                  key={item.itemCode}
                  className={`rounded-xl border p-3 ${
                    item.isNonConformity
                      ? 'border-amber-300 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{item.questionText}</span>
                    <Badge tone={item.isNonConformity ? 'warning' : 'success'}>
                      {item.answer ? 'SIM' : 'NÃO'}
                    </Badge>
                  </div>
                  {item.equipmentName && (
                    <p className="mt-1 text-xs">
                      <strong>Equipamento:</strong> {item.equipmentName} | <strong>Defeito:</strong>{' '}
                      {item.defectDescription}
                    </p>
                  )}
                  {item.observation && (
                    <p className="mt-1 text-xs">
                      <strong>Observação:</strong> {item.observation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(selectedTreatment)}
        onClose={() => setSelectedTreatment(null)}
        title="Evidências do Tratamento de Água"
      >
        {selectedTreatment && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="font-semibold">
                  Medição Inicial: {Math.trunc(Number(selectedTreatment.initialReading))} m³
                </p>
                <AuthImage
                  mediaId={selectedTreatment.initialPhotoId}
                  alt="Hidrômetro Inicial"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 object-contain max-h-60"
                />
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold">
                  Medição Final:{' '}
                  {selectedTreatment.finalReading
                    ? `${Math.trunc(Number(selectedTreatment.finalReading))} m³`
                    : 'Pendente'}
                </p>
                <AuthImage
                  mediaId={selectedTreatment.finalPhotoId}
                  alt="Hidrômetro Final"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 object-contain max-h-60"
                />
              </div>
            </div>
            {selectedTreatment.observation && (
              <p>
                <strong>Observação:</strong> {selectedTreatment.observation}
              </p>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(selectedTruck)}
        onClose={() => setSelectedTruck(null)}
        title="Evidências do Abastecimento de Pipa"
      >
        {selectedTruck && (
          <div className="space-y-4 text-sm">
            <p>
              <strong>Placa:</strong> {selectedTruck.plate} • <strong>Motorista:</strong>{' '}
              {selectedTruck.driverName} ({selectedTruck.driverChapa})
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="font-semibold">Foto Frontal do Caminhão</p>
                <AuthImage
                  mediaId={selectedTruck.truckPhotoId}
                  alt="Caminhão Pipa"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 object-contain max-h-60"
                />
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold">Assinatura do Motorista</p>
                <AuthImage
                  mediaId={selectedTruck.driverSignatureId}
                  alt="Assinatura do Motorista"
                  className="w-full rounded-xl border border-slate-200 bg-white object-contain max-h-40"
                />
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(selectedChlorine)}
        onClose={() => setSelectedChlorine(null)}
        title="Foto da Análise — Cloro Residual Livre"
      >
        {selectedChlorine && (
          <div className="space-y-3 text-sm">
            <p>
              <strong>Operador:</strong> {selectedChlorine.operatorName} •{' '}
              <strong>Data/Hora:</strong> {formatDateTimePtBr(selectedChlorine.recordedAt)}
            </p>
            <p>
              <strong>Resultado:</strong>{' '}
              {Number(selectedChlorine.result).toLocaleString('pt-BR', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              {selectedChlorine.unit}
            </p>
            <AuthImage
              mediaId={selectedChlorine.photoId}
              alt="Foto da Análise de Cloro"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 object-contain max-h-72"
            />
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirmar Exclusão"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-slate-300">
              Tem certeza que deseja excluir permanentemente o registro{' '}
              <strong>{deleteTarget.label}</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={deleting}
                onClick={handleDeleteConfirm}
              >
                Excluir Registro
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
