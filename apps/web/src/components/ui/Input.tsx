import { useRef, type InputHTMLAttributes } from 'react';
import { Calendar } from 'lucide-react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className = '', id, type, ...rest }: InputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');
  const isDate = type === 'date';

  const openDatePicker = () => {
    const el = inputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // Fallback if browser blocks showPicker
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-slate-700 dark:text-slate-300"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type={type}
          className={`w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-60 ${isDate ? 'pr-10 dark:[color-scheme:dark]' : ''} ${error ? 'border-rose-500' : ''} ${className}`}
          {...rest}
        />
        {isDate && (
          <button
            type="button"
            onClick={openDatePicker}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-sky-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-sky-400 cursor-pointer"
            aria-label="Abrir calendário"
            title="Escolher data no calendário"
          >
            <Calendar className="h-4 w-4" />
          </button>
        )}
      </div>
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
