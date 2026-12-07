import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CHECKLIST_QUESTIONS,
  CHECKLIST_SECTIONS,
  createChecklistSchema,
} from '@controle-eta/shared';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/api';
import { formatDateTimePtBr } from '../utils/date';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Alert } from '../components/ui/Alert';
import { SuccessModal } from '../components/ui/SuccessModal';

interface AnswerState {
  answer: boolean | null;
  equipmentName: string;
  defectDescription: string;
  observation: string;
}

export function ChecklistPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [answers, setAnswers] = useState<Record<string, AnswerState>>(() =>
    Object.fromEntries(
      CHECKLIST_QUESTIONS.map((q) => [
        q.code,
        { answer: null, equipmentName: '', defectDescription: '', observation: '' },
      ]),
    ),
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);

  const updateItem = (code: string, patch: Partial<AnswerState>) => {
    setAnswers((prev) => ({
      ...prev,
      [code]: { ...prev[code], ...patch },
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const unanswered = CHECKLIST_QUESTIONS.find((q) => answers[q.code].answer === null);
    if (unanswered) {
      setError(`Responda todas as perguntas. Pendente: "${unanswered.question}"`);
      return;
    }

    const payload = {
      items: CHECKLIST_QUESTIONS.map((q) => ({
        itemCode: q.code,
        answer: answers[q.code].answer as boolean,
        equipmentName: answers[q.code].equipmentName || null,
        defectDescription: answers[q.code].defectDescription || null,
        observation: answers[q.code].observation || null,
      })),
    };

    const parsed = createChecklistSchema.safeParse(payload);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setError(firstIssue?.message ?? 'Verifique os campos obrigatórios de observação.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/checklists', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar checklist');
    } finally {
      setSaving(false);
    }
  };

  const sections: Array<1 | 2> = [1, 2];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            CHECK-LIST DIÁRIO – ESTAÇÃO DE TRATAMENTO DE ÁGUA
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Operador Responsável: <strong>{user?.name}</strong> • Data/Hora:{' '}
            <strong>{formatDateTimePtBr(new Date())}</strong>
          </p>
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {success && <Alert tone="success">Check-list registrado com sucesso!</Alert>}

      {sections.map((sectionNum) => (
        <Card key={sectionNum} className="p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-sky-800 dark:text-sky-300 border-b border-slate-200 dark:border-slate-800 pb-2">
            {CHECKLIST_SECTIONS[sectionNum]}
          </h2>

          <div className="space-y-3">
            {CHECKLIST_QUESTIONS.filter((q) => q.section === sectionNum).map((q) => {
              const state = answers[q.code];
              const needsObservation =
                state.answer !== null && state.answer === q.triggerObservationOn;

              return (
                <div
                  key={q.code}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    needsObservation
                      ? 'border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20'
                      : 'border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      {q.question}
                    </p>

                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => updateItem(q.code, { answer: true })}
                        className={`rounded-xl px-4 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                          state.answer === true
                            ? q.triggerObservationOn
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        SIM
                      </button>
                      <button
                        type="button"
                        onClick={() => updateItem(q.code, { answer: false })}
                        className={`rounded-xl px-4 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                          state.answer === false
                            ? !q.triggerObservationOn
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        NÃO
                      </button>
                    </div>
                  </div>

                  {needsObservation && (
                    <div className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-900/60 space-y-2.5">
                      {q.hasEquipmentSubfields ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input
                            label="1.1 Qual equipamento?"
                            placeholder="Descreva o equipamento"
                            value={state.equipmentName}
                            onChange={(e) => updateItem(q.code, { equipmentName: e.target.value })}
                            required
                          />
                          <Input
                            label="1.2 Qual defeito?"
                            placeholder="Descreva o defeito apresentado"
                            value={state.defectDescription}
                            onChange={(e) =>
                              updateItem(q.code, { defectDescription: e.target.value })
                            }
                            required
                          />
                        </div>
                      ) : (
                        <Input
                          label="Observação / Detalhes (obrigatório)"
                          placeholder="Explique o problema ou não conformidade encontrada"
                          value={state.observation}
                          onChange={(e) => updateItem(q.code, { observation: e.target.value })}
                          required
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ))}

      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => navigate('/')}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" loading={saving}>
          Salvar Check-list Diário
        </Button>
      </div>

      <SuccessModal
        open={success}
        onClose={() => navigate('/')}
        heading="Check-list Diário salvo com sucesso!"
        description={`Registrado por ${user?.name ?? 'Operador'} em ${formatDateTimePtBr(new Date())}.`}
        autoRedirectMs={2000}
        primaryAction={{ label: 'Voltar ao Início', onClick: () => navigate('/') }}
      />
    </form>
  );
}
