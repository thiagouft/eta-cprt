import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TREATMENT_POP_STEPS,
  calculateConsumption,
  type PopStepDef,
} from '@controle-eta/shared';
import { apiRequest } from '../services/api';
import { formatDateTimePtBr } from '../utils/date';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { SuccessModal } from '../components/ui/SuccessModal';
import { PopAlertBanner } from '../components/pop/PopAlertBanner';
import { PopStepper } from '../components/pop/PopStepper';
import { PhotoOcrCapture } from '../components/media/PhotoOcrCapture';

interface ActiveTreatment {
  id: string;
  startedAt: string;
  initialReading: string;
  initialPhotoId: string;
  popSteps: Record<string, string>;
  observation: string | null;
  operatorName: string;
}

export function TreatmentPage() {
  const navigate = useNavigate();
  const [activeTreatment, setActiveTreatment] = useState<ActiveTreatment | null>(null);
  const [loadingActive, setLoadingActive] = useState(true);

  const [popSteps, setPopSteps] = useState<Record<string, string>>({});
  const [initialReading, setInitialReading] = useState('');
  const [initialReadingOcr, setInitialReadingOcr] = useState<string | null>(null);
  const [initialPhotoId, setInitialPhotoId] = useState<string | null>(null);
  const [initialConfirmed, setInitialConfirmed] = useState(false);

  const [finalReading, setFinalReading] = useState('');
  const [finalReadingOcr, setFinalReadingOcr] = useState<string | null>(null);
  const [finalPhotoId, setFinalPhotoId] = useState<string | null>(null);
  const [finalConfirmed, setFinalConfirmed] = useState(false);

  const [observation, setObservation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successModal, setSuccessModal] = useState<{
    heading: string;
    description: string;
    finished: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ active: ActiveTreatment | null }>('/treatments/active')
      .then((res) => {
        if (res.active) {
          setActiveTreatment(res.active);
          setPopSteps(res.active.popSteps ?? {});
          setInitialReading(res.active.initialReading);
          setInitialPhotoId(res.active.initialPhotoId);
          setInitialConfirmed(true);
          setObservation(res.active.observation ?? '');
        }
      })
      .finally(() => setLoadingActive(false));
  }, []);

  const phase1Steps = TREATMENT_POP_STEPS.filter((s) => s.phase === 'START');
  const phase2Steps = TREATMENT_POP_STEPS.filter((s) => s.phase === 'FINISH');

  const toggleStep = (code: string) => {
    setPopSteps((prev) => {
      if (prev[code]) {
        const copy = { ...prev };
        delete copy[code];
        return copy;
      }
      return { ...prev, [code]: new Date().toISOString() };
    });
  };

  const canCompleteStep = (step: PopStepDef) => {
    if (step.actionType === 'HYDROMETER_INITIAL') {
      return Boolean(initialPhotoId && initialReading.trim() && initialConfirmed);
    }
    if (step.actionType === 'HYDROMETER_FINAL') {
      return Boolean(finalPhotoId && finalReading.trim() && finalConfirmed);
    }
    return true;
  };

  const phase1Complete = phase1Steps.every((s) => Boolean(popSteps[s.code]));
  const phase2Complete = phase2Steps.every((s) => Boolean(popSteps[s.code]));

  const estimatedConsumption =
    activeTreatment && finalReading.trim() !== '' && Number(finalReading) >= Number(activeTreatment.initialReading)
      ? calculateConsumption(Number(activeTreatment.initialReading), Number(finalReading))
      : null;

  const handleStart = async () => {
    setError(null);
    if (!phase1Complete) {
      setError('Conclua todas as etapas 01 a 08 em ordem sequencial antes de iniciar o tratamento.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiRequest<ActiveTreatment>('/treatments/start', {
        method: 'POST',
        body: JSON.stringify({
          initialReading: Number(initialReading),
          initialReadingOcr: initialReadingOcr ? Number(initialReadingOcr) : null,
          initialPhotoId,
          readingConfirmed: true,
          popSteps,
          observation: observation || null,
        }),
      });
      setActiveTreatment(created);
      setSuccessModal({
        heading: 'Início do tratamento salvo com sucesso!',
        description: `Medição inicial ${initialReading} m³ registrada. Acompanhe a operação e finalize após desligar a bomba.`,
        finished: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar tratamento');
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    if (!activeTreatment) return;
    setError(null);
    if (!phase2Complete) {
      setError('Conclua as etapas 09, 10 e 11 (incluindo a foto da medição final) para encerrar.');
      return;
    }
    if (Number(finalReading) < Number(activeTreatment.initialReading)) {
      setError('A medição final não pode ser menor que a medição inicial.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/treatments/${activeTreatment.id}/finish`, {
        method: 'POST',
        body: JSON.stringify({
          finalReading: Number(finalReading),
          finalReadingOcr: finalReadingOcr ? Number(finalReadingOcr) : null,
          finalPhotoId,
          readingConfirmed: true,
          popSteps,
          observation: observation || null,
        }),
      });
      setSuccessModal({
        heading: 'Tratamento concluído e salvo com sucesso!',
        description: `Medição final ${finalReading} m³ • Consumo calculado: ${estimatedConsumption ?? '-'} m³.`,
        finished: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao concluir tratamento');
    } finally {
      setSaving(false);
    }
  };

  if (loadingActive) {
    return <p className="text-sm text-slate-500">Verificando tratamento em andamento...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            TRATAMENTO DE ÁGUA — ETA
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Procedimento sequencial e medição diária de hidrômetro
          </p>
        </div>
        <Badge tone={activeTreatment ? 'warning' : 'info'}>
          {activeTreatment ? 'Em andamento (aguardando medição final)' : 'Novo Tratamento'}
        </Badge>
      </div>

      <PopAlertBanner title="TRATAMENTO DE ÁGUA — ETA" />

      {error && <Alert tone="danger">{error}</Alert>}

      {!activeTreatment ? (
        <Card className="p-4 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Fase 1 — Início do Tratamento (Etapas 01 a 08)
          </h3>

          <PopStepper
            steps={phase1Steps}
            completedSteps={popSteps}
            onToggleStep={toggleStep}
            canCompleteStep={canCompleteStep}
            renderStepContent={(step, unlocked) =>
              step.actionType === 'HYDROMETER_INITIAL' && unlocked ? (
                <PhotoOcrCapture
                  mode="hydrometer"
                  label="Foto do Hidrômetro — Medição Inicial"
                  value={initialReading}
                  confirmed={initialConfirmed}
                  photoId={initialPhotoId}
                  onChangeValue={(val) => {
                    setInitialReading(val);
                  }}
                  onChangeConfirmed={(confirmed) => {
                    setInitialConfirmed(confirmed);
                    setPopSteps((prev) => {
                      const next = { ...prev };
                      if (confirmed && initialPhotoId && initialReading.trim()) {
                        next['05'] = next['05'] ?? new Date().toISOString();
                      } else {
                        delete next['05'];
                      }
                      return next;
                    });
                  }}
                  onUploaded={({ mediaId, ocrValue }) => {
                    setInitialPhotoId(mediaId);
                    setInitialReadingOcr(ocrValue);
                  }}
                />
              ) : null
            }
          />

          <Input
            label="Observação (opcional)"
            placeholder="Anotações sobre o início do tratamento"
            value={observation}
            onChange={(e) => setObservation(e.target.value)}
          />

          {error && <Alert tone="danger">{error}</Alert>}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => navigate('/')}>
              Voltar
            </Button>
            <Button type="button" size="lg" loading={saving} disabled={!phase1Complete} onClick={handleStart}>
              Registrar Início do Tratamento
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 p-3.5 text-sm flex flex-wrap gap-4 justify-between">
            <div>
              <p className="text-xs text-slate-500">Horário de Início</p>
              <p className="font-semibold">
                {formatDateTimePtBr(activeTreatment.startedAt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Medição Inicial</p>
              <p className="font-semibold">{Math.trunc(Number(activeTreatment.initialReading))} m³</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Consumo Calculado</p>
              <p className="font-bold text-teal-700 dark:text-teal-300">
                {estimatedConsumption !== null ? `${estimatedConsumption} m³` : 'Aguardando medição final'}
              </p>
            </div>
          </div>

          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Fase 2 — Encerramento do Tratamento (Etapas 09 a 11)
          </h3>

          <PopStepper
            steps={phase2Steps}
            completedSteps={popSteps}
            onToggleStep={toggleStep}
            canCompleteStep={canCompleteStep}
            renderStepContent={(step, unlocked) =>
              step.actionType === 'HYDROMETER_FINAL' && unlocked ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Medição Inicial registrada:{' '}
                      <strong className="text-sky-800 dark:text-sky-200">
                        {Math.trunc(Number(activeTreatment.initialReading))} m³
                      </strong>
                    </span>
                    {finalReading.trim() !== '' && (
                      <span>
                        {Number(finalReading) >= Number(activeTreatment.initialReading) ? (
                          <strong className="text-emerald-700 dark:text-emerald-300">
                            Consumo: {estimatedConsumption} m³
                          </strong>
                        ) : (
                          <strong className="text-rose-600 dark:text-rose-400">
                            Atenção: valor menor que a medição inicial!
                          </strong>
                        )}
                      </span>
                    )}
                  </div>
                  <PhotoOcrCapture
                    mode="hydrometer"
                    label="Foto do Hidrômetro — Medição Final"
                    value={finalReading}
                    confirmed={finalConfirmed}
                    photoId={finalPhotoId}
                    onChangeValue={(val) => {
                      setFinalReading(val);
                    }}
                    onChangeConfirmed={(confirmed) => {
                      setFinalConfirmed(confirmed);
                      setPopSteps((prev) => {
                        const next = { ...prev };
                        if (confirmed && finalPhotoId && finalReading.trim()) {
                          next['11'] = next['11'] ?? new Date().toISOString();
                        } else {
                          delete next['11'];
                        }
                        return next;
                      });
                    }}
                    onUploaded={({ mediaId, ocrValue }) => {
                      setFinalPhotoId(mediaId);
                      setFinalReadingOcr(ocrValue);
                    }}
                  />
                </div>
              ) : null
            }
          />

          <Input
            label="Observação final (opcional)"
            placeholder="Ocorrências durante o tratamento"
            value={observation}
            onChange={(e) => setObservation(e.target.value)}
          />

          {error && <Alert tone="danger">{error}</Alert>}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => navigate('/')}>
              Voltar
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              loading={saving}
              disabled={!phase2Complete}
              onClick={handleFinish}
            >
              Concluir Tratamento
            </Button>
          </div>
        </Card>
      )}
      <SuccessModal
        open={Boolean(successModal)}
        onClose={() => {
          setSuccessModal(null);
          navigate('/');
        }}
        heading={successModal?.heading ?? ''}
        description={successModal?.description}
        autoRedirectMs={2000}
        primaryAction={{
          label: 'Voltar ao Início',
          onClick: () => {
            setSuccessModal(null);
            navigate('/');
          },
        }}
      />
    </div>
  );
}
