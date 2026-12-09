import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, Image as ImageIcon } from 'lucide-react';
import {
  CHLORINE_ANALYSIS_NAME,
  CHLORINE_UNIT,
  createChlorineReadingSchema,
} from '@controle-eta/shared';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/api';
import { compressImageFile } from '../utils/image';
import { formatDateTimePtBr } from '../utils/date';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Alert } from '../components/ui/Alert';
import { SuccessModal } from '../components/ui/SuccessModal';

export function ChlorinePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [photoId, setPhotoId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [result, setResult] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      setPreviewUrl(URL.createObjectURL(compressed));

      const formData = new FormData();
      formData.append('file', compressed, 'analise-cloro.jpg');
      const res = await apiRequest<{ id: string }>('/media', {
        method: 'POST',
        body: formData,
      });
      setPhotoId(res.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar foto da análise');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = createChlorineReadingSchema.safeParse({
      photoId,
      result,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Verifique os campos informados.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/chlorine', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar leitura');
    } finally {
      setSaving(false);
    }
  };

  const formattedResultPreview =
    result.trim() !== '' && Number.isFinite(Number(result.replace(',', '.')))
      ? Number(result.replace(',', '.')).toLocaleString('pt-BR', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : result;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          CONTROLE DIÁRIO DE CLORO RESIDUAL LIVRE
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Operador Responsável: <strong>{user?.name}</strong> • Data/Hora:{' '}
          <strong>{formatDateTimePtBr(new Date())}</strong>
        </p>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}

      {/* 1º Passo: Foto da Análise */}
      <Card className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              1º Passo
            </p>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Adicionar Foto da Análise
            </h2>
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
              variant="primary"
              size="sm"
              loading={uploading}
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera className="h-4 w-4" />
              Câmera
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={uploading}
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImageIcon className="h-4 w-4" />
              Galeria
            </Button>
          </div>
        </div>

        {previewUrl ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900/90 p-3">
            <img
              src={previewUrl}
              alt="Foto da análise de cloro"
              className="max-h-64 object-contain rounded-lg"
            />
            {photoId && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Foto da análise salva com sucesso
              </span>
            )}
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Tire ou envie a foto da análise para liberar o preenchimento do resultado.
          </div>
        )}
      </Card>

      {/* 2º Passo: Preencher o Resultado e Salvar */}
      <Card className={`p-4 sm:p-6 space-y-4 transition-opacity ${!photoId ? 'opacity-55' : ''}`}>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            2º Passo
          </p>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Preencher o Resultado da Análise
          </h2>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-sky-100/80 dark:bg-slate-800 text-xs font-bold uppercase text-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-4 py-3">Análise</th>
                <th className="px-4 py-3">Resultado</th>
                <th className="px-4 py-3">Unidade</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-white dark:bg-slate-900">
                <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                  {CHLORINE_ANALYSIS_NAME}
                </td>
                <td className="px-4 py-3 w-44">
                  <Input
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex: 1,60"
                    value={result}
                    disabled={!photoId}
                    onChange={(e) => setResult(e.target.value.replace(/[^0-9.,]/g, ''))}
                    required
                  />
                </td>
                <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-300">
                  {CHLORINE_UNIT}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => navigate('/')}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" loading={saving} disabled={!photoId || !result.trim()}>
          Salvar Leitura
        </Button>
      </div>

      <SuccessModal
        open={success}
        onClose={() => navigate('/')}
        heading="Leitura de Cloro salva com sucesso!"
        description={`${CHLORINE_ANALYSIS_NAME}: ${formattedResultPreview} ${CHLORINE_UNIT} • ${formatDateTimePtBr(new Date())}.`}
        autoRedirectMs={2000}
        primaryAction={{ label: 'Voltar ao Início', onClick: () => navigate('/') }}
      />
    </form>
  );
}
