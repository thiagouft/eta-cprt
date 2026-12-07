import { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

interface SuccessModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  heading: string;
  description?: string;
  autoRedirectMs?: number;
  primaryAction?: { label: string; onClick: () => void };
}

export function SuccessModal({
  open,
  onClose,
  title = 'Registro Concluído',
  heading,
  description,
  autoRedirectMs,
  primaryAction,
}: SuccessModalProps) {
  useEffect(() => {
    if (!open || !autoRedirectMs) return;
    const timer = setTimeout(onClose, autoRedirectMs);
    return () => clearTimeout(timer);
  }, [open, autoRedirectMs, onClose]);

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="flex flex-col items-center text-center space-y-4 py-2">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <div className="space-y-1">
          <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100">{heading}</h4>
          {description && (
            <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p>
          )}
          {autoRedirectMs && (
            <p className="pt-1 text-xs text-slate-400 dark:text-slate-500">
              Voltando automaticamente para o início...
            </p>
          )}
        </div>
        {primaryAction && (
          <div className="flex justify-center pt-1">
            <Button type="button" variant="secondary" onClick={primaryAction.onClick}>
              {primaryAction.label}
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
