import { useEffect, useState } from 'react';
import { Search, UserCheck } from 'lucide-react';
import { apiRequest } from '../../services/api';

export interface EmployeeOption {
  id: string;
  chapa: string;
  name: string;
  roleTitle: string;
}

interface EmployeeAutocompleteProps {
  selected: EmployeeOption | null;
  onSelect: (emp: EmployeeOption | null) => void;
}

export function EmployeeAutocomplete({ selected, onSelect }: EmployeeAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<EmployeeOption[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      apiRequest<EmployeeOption[]>(
        `/employees?activeOnly=true&limit=20&search=${encodeURIComponent(query)}`,
      )
        .then(setOptions)
        .catch(() => setOptions([]));
    }, 220);

    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="relative space-y-1.5">
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
        Motorista (Colaborador)
      </label>

      {selected ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-sm">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{selected.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Matrícula: {selected.chapa} • {selected.roleTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery('');
            }}
            className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
          >
            Trocar
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 180)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="Buscar motorista por nome ou matrícula..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />

          {open && (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
              {options.length === 0 ? (
                <p className="p-3 text-xs text-slate-500">
                  Nenhum colaborador ativo encontrado. Cadastre ou importe na tela de Colaboradores.
                </p>
              ) : (
                options.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onMouseDown={() => {
                      onSelect(emp);
                      setOpen(false);
                    }}
                    className="flex w-full flex-col items-start px-3.5 py-2 text-left hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      {emp.name}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Matrícula: {emp.chapa} • {emp.roleTitle}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
