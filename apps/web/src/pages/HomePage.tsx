import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Droplets, FlaskConical, Truck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/api';
import { Badge } from '../components/ui/Badge';

export function HomePage() {
  const { user } = useAuth();
  const [hasActiveTreatment, setHasActiveTreatment] = useState(false);

  useEffect(() => {
    if (!user?.permissions.operate) return;
    apiRequest<{ active: { id: string } | null }>('/treatments/active')
      .then((res) => setHasActiveTreatment(Boolean(res.active)))
      .catch(() => setHasActiveTreatment(false));
  }, [user]);

  const controlCards = [
    {
      to: '/checklist',
      title: 'CHECK-LIST DIÁRIO – ESTAÇÃO DE TRATAMENTO DE ÁGUA',
      description: 'Inspeção geral, segurança, verificação operacional e ambiental da ETA.',
      icon: ClipboardCheck,
      accent:
        'bg-sky-50 border-sky-200/80 hover:border-sky-400 dark:bg-sky-950/30 dark:border-sky-900/60 dark:hover:border-sky-700',
      iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-900/70 dark:text-sky-300',
    },
    {
      to: '/tratamento',
      title: 'TRATAMENTO DE ÁGUA – ETA',
      description: 'POP sequencial (11 etapas), leitura de hidrômetro inicial/final e cálculo de consumo.',
      icon: Droplets,
      badge: hasActiveTreatment ? 'Tratamento em andamento' : undefined,
      accent:
        'bg-teal-50 border-teal-200/80 hover:border-teal-400 dark:bg-teal-950/30 dark:border-teal-900/60 dark:hover:border-teal-700',
      iconBg: 'bg-teal-100 text-teal-700 dark:bg-teal-900/70 dark:text-teal-300',
    },
    {
      to: '/abastecimento',
      title: 'ABASTECIMENTO DE PIPA',
      description: 'POP sequencial (14 etapas), foto/OCR da placa frontal, volumes e assinatura do motorista.',
      icon: Truck,
      accent:
        'bg-indigo-50 border-indigo-200/80 hover:border-indigo-400 dark:bg-indigo-950/30 dark:border-indigo-900/60 dark:hover:border-indigo-700',
      iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300',
    },
    {
      to: '/cloro',
      title: 'CLORO RESIDUAL LIVRE – CONTROLE DIÁRIO',
      description: 'Registro diário com foto da análise e resultado em mg/L.',
      icon: FlaskConical,
      accent:
        'bg-emerald-50 border-emerald-200/80 hover:border-emerald-400 dark:bg-emerald-950/30 dark:border-emerald-900/60 dark:hover:border-emerald-700',
      iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/70 dark:text-emerald-300',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Olá, {user?.name}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Selecione o tipo de controle operacional que deseja realizar.
        </p>
      </div>

      {user?.permissions.operate && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {controlCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.to}
                to={card.to}
                className={`group flex flex-col justify-between rounded-2xl border p-5 transition-all shadow-sm hover:shadow-md ${card.accent}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.iconBg}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    {card.badge && <Badge tone="warning">{card.badge}</Badge>}
                  </div>
                  <h2 className="text-base font-bold leading-snug text-slate-900 dark:text-slate-100">
                    {card.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{card.description}</p>
                </div>
                <p className="mt-5 text-sm font-semibold text-sky-700 dark:text-sky-300 group-hover:translate-x-0.5 transition-transform">
                  Acessar controle →
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
