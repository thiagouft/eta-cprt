import type { ReactNode } from 'react';
import { Check, Lock } from 'lucide-react';
import type { PopStepDef } from '@controle-eta/shared';

interface PopStepperProps {
  steps: readonly PopStepDef[];
  completedSteps: Record<string, string>;
  onToggleStep: (code: string) => void;
  /** Optional guard returning true if step can be marked complete (e.g. photo/signature done) */
  canCompleteStep?: (step: PopStepDef) => boolean;
  /** Optional inline content rendered inside specific steps (e.g. step 05 hydrometer or step 13 signature) */
  renderStepContent?: (step: PopStepDef, unlocked: boolean) => ReactNode;
}

export function PopStepper({
  steps,
  completedSteps,
  onToggleStep,
  canCompleteStep,
  renderStepContent,
}: PopStepperProps) {
  return (
    <div className="space-y-2.5">
      {steps.map((step, index) => {
        const isDone = Boolean(completedSteps[step.code]);
        const prevStep = index > 0 ? steps[index - 1] : null;
        const isUnlocked = index === 0 || Boolean(prevStep && completedSteps[prevStep.code]);
        const allowed = canCompleteStep ? canCompleteStep(step) : true;

        return (
          <div
            key={step.code}
            className={`rounded-xl border p-3.5 transition-all ${
              isDone
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20'
                : isUnlocked
                  ? 'border-sky-200 dark:border-sky-900/60 bg-white dark:bg-slate-900'
                  : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-slate-900/40 opacity-65'
            }`}
          >
            <div className="flex items-start gap-3">
              <button
                type="button"
                disabled={!isUnlocked || (!isDone && !allowed)}
                onClick={() => onToggleStep(step.code)}
                aria-label={`Etapa ${step.code}`}
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  isDone
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : isUnlocked
                      ? 'border-sky-400 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-300'
                      : 'border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                {isDone ? <Check className="h-4 w-4" /> : isUnlocked ? step.code : <Lock className="h-3.5 w-3.5" />}
              </button>

              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`text-sm font-medium leading-snug ${
                      isDone
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <span className="mr-1.5 font-bold text-slate-500 dark:text-slate-400">
                      {step.code}.
                    </span>
                    {step.label}
                  </p>
                  {isDone && (
                    <span className="shrink-0 text-[11px] text-emerald-700 dark:text-emerald-400">
                      {new Date(completedSteps[step.code]).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>

                {renderStepContent && renderStepContent(step, isUnlocked)}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
