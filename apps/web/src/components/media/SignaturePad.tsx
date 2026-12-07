import { useEffect, useRef, useState } from 'react';
import { Check, Eraser } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { Button } from '../ui/Button';

interface SignaturePadProps {
  signatureId: string | null;
  onSaved: (mediaId: string) => void;
  onCleared: () => void;
}

export function SignaturePad({ signatureId, onSaved, onCleared }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setDrawing(false);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    onCleared();
  };

  const handleConfirm = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );
      if (!blob) return;

      const formData = new FormData();
      formData.append('file', blob, 'assinatura-motorista.png');

      const res = await apiRequest<{ id: string }>('/media', {
        method: 'POST',
        body: formData,
      });
      onSaved(res.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Assinatura do Motorista (assine com o dedo na tela)
        </p>
        {signatureId && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Assinatura salva ✓
          </span>
        )}
      </div>

      <canvas
        ref={canvasRef}
        width={600}
        height={200}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="w-full h-40 touch-none rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white cursor-crosshair"
      />

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={handleClear}>
          <Eraser className="h-4 w-4" />
          Limpar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={saving}
          disabled={!hasStroke}
          onClick={handleConfirm}
        >
          <Check className="h-4 w-4" />
          Confirmar Assinatura
        </Button>
      </div>
    </div>
  );
}
