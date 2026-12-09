import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Image as ImageIcon, RotateCw, Sparkles } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { compressImageFile } from '../../utils/image';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';

interface PhotoOcrCaptureProps {
  mode: 'hydrometer' | 'plate';
  label: string;
  value: string;
  confirmed: boolean;
  photoId: string | null;
  onChangeValue: (val: string) => void;
  onChangeConfirmed: (confirmed: boolean) => void;
  onUploaded: (result: { mediaId: string; ocrValue: string | null }) => void;
}

export function PhotoOcrCapture({
  mode,
  label,
  value,
  confirmed,
  photoId,
  onChangeValue,
  onChangeConfirmed,
  onUploaded,
}: PhotoOcrCaptureProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [readingAi, setReadingAi] = useState(false);
  const [autoAi, setAutoAi] = useState(true);
  const [ocrInfo, setOcrInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAiOnMedia = async (mediaId: string) => {
    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;

    setReadingAi(true);
    setError(null);
    setOcrInfo(null);

    try {
      if (mode === 'hydrometer') {
        const res = await apiRequest<{
          ocr: {
            reading: number | null;
            rotationDetected: number;
            confidence: string;
            warning?: string;
          };
        }>(`/ocr/hydrometer/${mediaId}`, {
          method: 'POST',
          signal: controller.signal,
        });

        setRotation(res.ocr.rotationDetected ?? 0);
        const ocrStr = res.ocr.reading !== null ? String(res.ocr.reading) : null;
        if (ocrStr) onChangeValue(ocrStr);
        onUploaded({ mediaId, ocrValue: ocrStr });
        setOcrInfo(
          res.ocr.warning ||
            (ocrStr
              ? `Leitura extraída automaticamente (${ocrStr} m³). Confira na foto antes de confirmar.`
              : 'Não foi possível ler automaticamente. Digite a leitura manualmente.'),
        );
      } else {
        const res = await apiRequest<{
          ocr: { plate: string | null; confidence: string; warning?: string };
        }>(`/ocr/plate/${mediaId}`, {
          method: 'POST',
          signal: controller.signal,
        });

        setRotation(0);
        if (res.ocr.plate) onChangeValue(res.ocr.plate);
        onUploaded({ mediaId, ocrValue: res.ocr.plate });
        setOcrInfo(
          res.ocr.warning ||
            (res.ocr.plate
              ? `Placa extraída automaticamente (${res.ocr.plate}). Confira na foto antes de confirmar.`
              : 'Não foi possível ler a placa automaticamente. Digite manualmente.'),
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setOcrInfo('Leitura com IA cancelada. Preencha o campo manualmente.');
      } else {
        setOcrInfo('IA indisponível ou lenta no momento. Preencha o campo manualmente.');
      }
    } finally {
      setReadingAi(false);
      ocrAbortRef.current = null;
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    ocrAbortRef.current?.abort();
    setError(null);
    setOcrInfo(null);
    setUploading(true);
    onChangeConfirmed(false);

    try {
      const compressed = await compressImageFile(file);
      const localUrl = URL.createObjectURL(compressed);
      setPreviewUrl(localUrl);
      setRotation(0);

      // Always upload the photo fast first so manual entry works even without AI
      const formData = new FormData();
      formData.append('file', compressed, `${mode}.jpg`);
      const media = await apiRequest<{ id: string }>('/media', {
        method: 'POST',
        body: formData,
      });

      onUploaded({ mediaId: media.id, ocrValue: null });
      setUploading(false);

      if (autoAi) {
        await runAiOnMedia(media.id);
      } else {
        setOcrInfo('Foto anexada. Preencha o campo manualmente ou clique em "Ler com IA" se desejar.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar foto');
      setUploading(false);
    }
  };

  const handleSkipAi = () => {
    ocrAbortRef.current?.abort();
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</p>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={autoAi}
              onChange={(e) => setAutoAi(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-sky-600"
            />
            <span>Ler automaticamente com IA ao enviar foto</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="primary"
            loading={uploading}
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" />
            Câmera
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={uploading}
            onClick={() => galleryInputRef.current?.click()}
          >
            <ImageIcon className="h-4 w-4" />
            Galeria
          </Button>
          {photoId && !readingAi && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => runAiOnMedia(photoId)}
              title="Extrair leitura/placa usando IA"
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              Ler com IA
            </Button>
          )}
          {readingAi && (
            <Button type="button" size="sm" variant="outline" onClick={handleSkipAi}>
              Pular IA / Manual
            </Button>
          )}
          {previewUrl && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="Girar visualização da foto"
            >
              <RotateCw className="h-4 w-4" />
              Girar
            </Button>
          )}
        </div>
      </div>

      {previewUrl && (
        <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900/90 p-2">
          <img
            src={previewUrl}
            alt={label}
            style={{ transform: `rotate(${rotation}deg)` }}
            className="max-h-56 object-contain transition-transform"
          />
        </div>
      )}

      {readingAi && (
        <Alert tone="info">
          Lendo foto com IA... Se a internet estiver lenta, clique em <strong>Pular IA / Manual</strong> ou já preencha o campo abaixo.
        </Alert>
      )}
      {ocrInfo && !readingAi && <Alert tone="info">{ocrInfo}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <Input
          label={
            mode === 'hydrometer'
              ? 'Número do Hidrômetro em m³ (corrija se necessário)'
              : 'Placa do Caminhão (corrija se necessário)'
          }
          type="text"
          inputMode={mode === 'hydrometer' ? 'numeric' : 'text'}
          placeholder={mode === 'hydrometer' ? 'Ex: 3989' : 'Ex: ABC1D23'}
          value={value}
          onChange={(e) => {
            const nextVal =
              mode === 'plate'
                ? e.target.value.toUpperCase()
                : e.target.value.replace(/[^0-9]/g, '');
            onChangeValue(nextVal);
            onChangeConfirmed(false);
          }}
        />

        <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={!value.trim() || !photoId}
            onChange={(e) => onChangeConfirmed(e.target.checked)}
            className="h-4 w-4 rounded accent-sky-600"
          />
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            {mode === 'hydrometer'
              ? 'Confirmo que o número confere com o hidrômetro'
              : 'Confirmo que a placa confere com a foto'}
          </span>
        </label>
      </div>
    </div>
  );
}
