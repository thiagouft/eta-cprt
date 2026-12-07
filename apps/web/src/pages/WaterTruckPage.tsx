import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  WATER_TRUCK_POP_STEPS,
  createWaterTruckSupplySchema,
  type PopStepDef,
} from '@controle-eta/shared';
import { apiRequest } from '../services/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Alert } from '../components/ui/Alert';
import { SuccessModal } from '../components/ui/SuccessModal';
import { PopAlertBanner } from '../components/pop/PopAlertBanner';
import { PopStepper } from '../components/pop/PopStepper';
import { PhotoOcrCapture } from '../components/media/PhotoOcrCapture';
import { SignaturePad } from '../components/media/SignaturePad';
import {
  EmployeeAutocomplete,
  type EmployeeOption,
} from '../components/forms/EmployeeAutocomplete';

function formatThousandsInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('pt-BR');
}

function parseThousandsInput(formatted: string): number {
  const digits = formatted.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function WaterTruckPage() {
  const navigate = useNavigate();

  const [popSteps, setPopSteps] = useState<Record<string, string>>({});
  const [plate, setPlate] = useState('');
  const [plateOcr, setPlateOcr] = useState<string | null>(null);
  const [plateConfirmed, setPlateConfirmed] = useState(false);
  const [truckPhotoId, setTruckPhotoId] = useState<string | null>(null);

  const [estimatedVolume, setEstimatedVolume] = useState('');
  const [tankVolume, setTankVolume] = useState('');
  const [driver, setDriver] = useState<EmployeeOption | null>(null);
  const [signatureId, setSignatureId] = useState<string | null>(null);
  const [observation, setObservation] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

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
    if (step.actionType === 'DRIVER_SIGNATURE') {
      return Boolean(signatureId);
    }
    return true;
  };

  const allPopComplete = WATER_TRUCK_POP_STEPS.every((s) => Boolean(popSteps[s.code]));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!allPopComplete) {
      setError('Conclua todas as 14 etapas do POP em ordem sequencial.');
      return;
    }

    const parsed = createWaterTruckSupplySchema.safeParse({
      plate,
      plateOcr,
      plateConfirmed,
      truckPhotoId,
      estimatedVolume: parseThousandsInput(estimatedVolume),
      tankVolume: parseThousandsInput(tankVolume),
      driverId: driver?.id,
      driverSignatureId: signatureId,
      popSteps,
      observation: observation || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/water-trucks', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar abastecimento');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          ABASTECIMENTO DE PIPA
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Controle de volumes retirados, identificação do caminhão e assinatura do motorista
        </p>
      </div>

      <PopAlertBanner title="ABASTECIMENTO DE PIPA — ETA" />

      {error && <Alert tone="danger">{error}</Alert>}
      {success && <Alert tone="success">Abastecimento registrado com sucesso!</Alert>}

      <Card className="p-4 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Dados do Caminhão e Abastecimento
        </h3>

        <PhotoOcrCapture
          mode="plate"
          label="Foto Frontal do Caminhão (Placa)"
          value={plate}
          confirmed={plateConfirmed}
          photoId={truckPhotoId}
          onChangeValue={setPlate}
          onChangeConfirmed={setPlateConfirmed}
          onUploaded={({ mediaId, ocrValue }) => {
            setTruckPhotoId(mediaId);
            setPlateOcr(ocrValue);
          }}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Volume Estimado (l)"
            type="text"
            inputMode="numeric"
            placeholder="Ex: 10.000"
            value={estimatedVolume}
            onChange={(e) => setEstimatedVolume(formatThousandsInput(e.target.value))}
            required
          />
          <Input
            label="Volume do Tanque (l)"
            type="text"
            inputMode="numeric"
            placeholder="Ex: 20.000"
            value={tankVolume}
            onChange={(e) => setTankVolume(formatThousandsInput(e.target.value))}
            required
          />
        </div>

        <EmployeeAutocomplete selected={driver} onSelect={setDriver} />

        <Input
          label="Observação (opcional)"
          placeholder="Anotações adicionais do abastecimento"
          value={observation}
          onChange={(e) => setObservation(e.target.value)}
        />
      </Card>

      <Card className="p-4 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Etapas do POP (01 a 14)
        </h3>

        <PopStepper
          steps={WATER_TRUCK_POP_STEPS}
          completedSteps={popSteps}
          onToggleStep={toggleStep}
          canCompleteStep={canCompleteStep}
          renderStepContent={(step, unlocked) =>
            step.actionType === 'DRIVER_SIGNATURE' && unlocked ? (
              <SignaturePad
                signatureId={signatureId}
                onSaved={(id) => setSignatureId(id)}
                onCleared={() => setSignatureId(null)}
              />
            ) : null
          }
        />
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => navigate('/')}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" loading={saving} disabled={!allPopComplete}>
          Finalizar e Salvar Abastecimento
        </Button>
      </div>

      <SuccessModal
        open={success}
        onClose={() => navigate('/')}
        heading="Abastecimento de Pipa salvo com sucesso!"
        description={`Placa ${plate} • Motorista: ${driver?.name ?? '-'} • Volumes: ${estimatedVolume} l / ${tankVolume} l.`}
        autoRedirectMs={2000}
        primaryAction={{ label: 'Voltar ao Início', onClick: () => navigate('/') }}
      />
    </form>
  );
}
