import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { POP_SAFETY_ALERTS } from '@controle-eta/shared';

export function PopAlertBanner({ title }: { title: string }) {
  return (
    <div className="space-y-3 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            Procedimento Operacional Padrão (POP)
          </p>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
        </div>
        <span className="rounded-lg bg-amber-200/70 dark:bg-amber-900/60 px-2.5 py-1 text-[11px] font-semibold text-amber-950 dark:text-amber-200">
          {POP_SAFETY_ALERTS.sequential}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex items-start gap-2 rounded-xl bg-white/80 dark:bg-slate-900/70 p-2.5 text-xs text-amber-950 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <span>{POP_SAFETY_ALERTS.epi}</span>
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 p-2.5 text-xs text-rose-900 dark:text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
          <span>{POP_SAFETY_ALERTS.emergency}</span>
        </div>
      </div>
    </div>
  );
}
