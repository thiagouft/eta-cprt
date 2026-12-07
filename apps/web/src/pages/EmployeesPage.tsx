import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Upload } from 'lucide-react';
import { apiRequest } from '../services/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';

interface EmployeeRow {
  id: string;
  chapa: string;
  name: string;
  roleTitle: string;
  active: boolean;
}

interface ImportSummary {
  totalRows: number;
  inserted: number;
  updated: number;
  inactivated: number;
  ignoredDismissed: number;
  errors: number;
}

export function EmployeesPage() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(false);

  const [chapa, setChapa] = useState('');
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<EmployeeRow[]>(
        `/employees?limit=100&search=${encodeURIComponent(search)}`,
      );
      setEmployees(data);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadEmployees, 220);
    return () => clearTimeout(t);
  }, [loadEmployees]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      await apiRequest('/employees', {
        method: 'POST',
        body: JSON.stringify({ chapa, name, roleTitle, active: true }),
      });
      setSuccessMsg(`Colaborador "${name}" (${chapa}) cadastrado com sucesso!`);
      setChapa('');
      setName('');
      setRoleTitle('');
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar colaborador');
    } finally {
      setSaving(false);
    }
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setImportSummary(null);
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiRequest<{ summary: ImportSummary }>('/employees/import', {
        method: 'POST',
        body: formData,
      });
      setImportSummary(res.summary);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar planilha');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggleActive = async (emp: EmployeeRow) => {
    setError(null);
    setSuccessMsg(null);
    await apiRequest(`/employees/${emp.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !emp.active }),
    });
    setSuccessMsg(
      `Colaborador "${emp.name}" ${!emp.active ? 'reativado' : 'inativado'} com sucesso!`,
    );
    await loadEmployees();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Colaboradores</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cadastro manual e importação de planilha (.XLS / .XLSX) com Matrícula, Nome e Função.
          </p>
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".xls,.xlsx"
            className="hidden"
            onChange={(e) => handleImport(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="secondary"
            loading={importing}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            Importar Planilha (.XLS / .XLSX)
          </Button>
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {successMsg && <Alert tone="success">{successMsg}</Alert>}

      {importSummary && (
        <Alert tone="success" title="Importação concluída">
          Total lido: <strong>{importSummary.totalRows}</strong> • Inseridos:{' '}
          <strong>{importSummary.inserted}</strong> • Atualizados:{' '}
          <strong>{importSummary.updated}</strong> • Inativados (Demitidos):{' '}
          <strong>{importSummary.inactivated}</strong> • Ignorados (Demitidos):{' '}
          <strong>{importSummary.ignoredDismissed}</strong>
        </Alert>
      )}

      <Card className="p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-200">
          Novo Colaborador (Manual)
        </h2>
        <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <Input
            label="Matrícula (Chapa)"
            value={chapa}
            onChange={(e) => setChapa(e.target.value)}
            required
          />
          <Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input
            label="Função"
            value={roleTitle}
            onChange={(e) => setRoleTitle(e.target.value)}
            required
          />
          <Button type="submit" loading={saving}>
            <Plus className="h-4 w-4" />
            Cadastrar
          </Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 p-4">
          <Input
            placeholder="Pesquisar por matrícula, nome ou função..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Matrícula</th>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Função</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Carregando...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Nenhum colaborador cadastrado.
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-xs">{emp.chapa}</td>
                    <td className="px-4 py-3 font-medium">{emp.name}</td>
                    <td className="px-4 py-3">{emp.roleTitle}</td>
                    <td className="px-4 py-3">
                      <Badge tone={emp.active ? 'success' : 'neutral'}>
                        {emp.active ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleActive(emp)}
                      >
                        {emp.active ? 'Inativar' : 'Reativar'}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
