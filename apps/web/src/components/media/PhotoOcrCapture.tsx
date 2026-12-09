import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Image as ImageIcon, RotateCw } from 'lucide-react';
import { apiRequest } from '../../services/api';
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

async function compressImageFile(file: File, maxDimension = 1400): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.8);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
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
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [ocrInfo, setOcrInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setOcrInfo(null);
    setLoading(true);
    onChangeConfirmed(false);

    try {
      const compressed = await compressImageFile(file);
      const localUrl = URL.createObjectURL(compressed);
      setPreviewUrl(localUrl);

      const formData = new FormData();
      formData.append('file', compressed, `${mode}.jpg`);

      if (mode === 'hydrometer') {
        const res = await apiRequest<{
          media: { id: string };
          ocr: {
            reading: number | null;
            rotationDetected: number;
            confidence: string;
            warning?: string;
          };
        }>('/ocr/hydrometer', { method: 'POST', body: formData });

        setRotation(res.ocr.rotationDetected ?? 0);
        const ocrStr = res.ocr.reading !== null ? String(res.ocr.reading) : null;
        if (ocrStr) onChangeValue(ocrStr);
        onUploaded({ mediaId: res.media.id, ocrValue: ocrStr });
        setOcrInfo(
          res.ocr.warning ||
            (ocrStr
              ? `Leitura extraída automaticamente (${ocrStr} m³). Confira na foto antes de confirmar.`
              : 'Foto salva. Digite a leitura manualmente.'),
        );
      } else {
        const res = await apiRequest<{
          media: { id: string };
          ocr: { plate: string | null; confidence: string; warning?: string };
        }>('/ocr/plate', { method: 'POST', body: formData });

        setRotation(0);
        if (res.ocr.plate) onChangeValue(res.ocr.plate);
        onUploaded({ mediaId: res.media.id, ocrValue: res.ocr.plate });
        setOcrInfo(
          res.ocr.warning ||
            (res.ocr.plate
              ? `Placa extraída automaticamente (${res.ocr.plate}). Confira na foto antes de confirmar.`
              : 'Foto salva. Digite a placa manualmente.'),
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar foto');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</p>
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
            loading={loading}
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" />
            Câmera
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={loading}
            onClick={() => galleryInputRef.current?.click()}
          >
            <ImageIcon className="h-4 w-4" />
            Galeria
          </Button>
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

      {ocrInfo && <Alert tone="info">{ocrInfo}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <Input
          label={mode === 'hydrometer' ? 'Número do Hidrômetro em m³ (corrija se necessário)' : 'Placa do Caminhão (corrija se necessário)'}
          type={mode === 'hydrometer' ? 'text' : 'text'}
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
