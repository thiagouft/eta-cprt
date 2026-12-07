import { useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  ROLE_LABELS,
  USER_ROLES,
  createUserSchema,
  type PermissionKey,
  type UserPermissions,
  type UserRole,
} from '@controle-eta/shared';
import { apiRequest } from '../services/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';

interface UserRow {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  permissions: UserPermissions;
  mustChangePassword: boolean;
  active: boolean;
}

export function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('OPERATOR');
  const [permissions, setPermissions] = useState<UserPermissions>({
    ...DEFAULT_ROLE_PERMISSIONS.OPERATOR,
  });

  const [saving, setSaving] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetMustChange, setResetMustChange] = useState(true);
  const [savingReset, setSavingReset] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = async () => {
    setUsers(await apiRequest<UserRow[]>('/users'));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    setPermissions({ ...DEFAULT_ROLE_PERMISSIONS[nextRole] });
  };

  const togglePerm = (key: PermissionKey) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const parsed = createUserSchema.safeParse({
      username,
      name,
      password,
      role,
      permissions,
      active: true,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccessMsg(`Usuário "${name}" (${username}) criado com sucesso!`);
      setUsername('');
      setName('');
      setPassword('');
      handleRoleChange('OPERATOR');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar usuário');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: UserRow) => {
    setError(null);
    setSuccessMsg(null);
    await apiRequest(`/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !u.active }),
    });
    setSuccessMsg(`Usuário "${u.name}" ${!u.active ? 'ativado' : 'desativado'} com sucesso!`);
    await loadUsers();
  };

  const handleSavePermissions = async () => {
    if (!editingUser) return;
    setError(null);
    setSuccessMsg(null);
    setSavingEdit(true);
    try {
      await apiRequest(`/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role: editingUser.role,
          permissions: editingUser.permissions,
        }),
      });
      setSuccessMsg(`Permissões de "${editingUser.name}" atualizadas com sucesso!`);
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar permissões');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setError(null);
    setSuccessMsg(null);
    setSavingReset(true);
    try {
      await apiRequest(`/users/${resetUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({
          password: resetPassword,
          mustChangePassword: resetMustChange,
        }),
      });
      setSuccessMsg(
        `Senha de "${resetUser.name}" redefinida com sucesso.${resetMustChange ? ' Será exigida a troca no próximo login.' : ''}`,
      );
      setResetUser(null);
      setResetPassword('');
      setResetMustChange(true);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao resetar senha');
    } finally {
      setSavingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Usuários e Permissões
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Gerencie perfis (Master, Gestor/Editor, Operador, Relatórios) e permissões granulares.
        </p>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {successMsg && <Alert tone="success">{successMsg}</Alert>}

      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 text-sm font-bold text-slate-800 dark:text-slate-200">
          Cadastrar Novo Usuário
        </h2>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="Usuário (login)"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            <Input
              label="Nome Completo"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="Senha Inicial"
              type="password"
              placeholder="Mínimo 6 caracteres"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Perfil Base
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Permissões Granulares
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_KEYS.map((key) => (
                <label
                  key={key}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={permissions[key]}
                    disabled={role === 'MASTER'}
                    onChange={() => togglePerm(key)}
                    className="h-4 w-4 rounded accent-sky-600"
                  />
                  {PERMISSION_LABELS[key]}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Criar Usuário
            </Button>
          </div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Perfil</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium">{u.username}</td>
                  <td className="px-4 py-3">{u.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone="info">{ROLE_LABELS[u.role]}</Badge>
                  </td>
                  <td className="px-4 py-3 space-x-1">
                    <Badge tone={u.active ? 'success' : 'neutral'}>
                      {u.active ? 'Ativo' : 'Inativo'}
                    </Badge>
                    {u.mustChangePassword && <Badge tone="warning">Troca pendente</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setResetUser(u);
                        setResetPassword('');
                        setResetMustChange(true);
                      }}
                    >
                      Resetar Senha
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingUser({ ...u, permissions: { ...u.permissions } })}
                    >
                      Permissões
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => toggleActive(u)}>
                      {u.active ? 'Desativar' : 'Ativar'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={editingUser ? `Perfil e Permissões — ${editingUser.name}` : 'Permissões'}
      >
        {editingUser && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Perfil Base
              </label>
              <select
                value={editingUser.role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setEditingUser({
                    ...editingUser,
                    role: nextRole,
                    permissions: { ...DEFAULT_ROLE_PERMISSIONS[nextRole] },
                  });
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Permissões Granulares
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {PERMISSION_KEYS.map((key) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={editingUser.permissions[key]}
                      disabled={editingUser.role === 'MASTER'}
                      onChange={() =>
                        setEditingUser({
                          ...editingUser,
                          permissions: {
                            ...editingUser.permissions,
                            [key]: !editingUser.permissions[key],
                          },
                        })
                      }
                      className="h-4 w-4 rounded accent-sky-600"
                    />
                    {PERMISSION_LABELS[key]}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                Cancelar
              </Button>
              <Button type="button" loading={savingEdit} onClick={handleSavePermissions}>
                Salvar Permissões
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title={resetUser ? `Resetar Senha — ${resetUser.name}` : 'Resetar Senha'}
      >
        {resetUser && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <Input
              label="Nova Senha Provisória (mínimo 6 caracteres)"
              type="password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              minLength={6}
              required
            />
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={resetMustChange}
                onChange={(e) => setResetMustChange(e.target.checked)}
                className="h-4 w-4 rounded accent-sky-600"
              />
              Exigir troca de senha no próximo login
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setResetUser(null)}>
                Cancelar
              </Button>
              <Button type="submit" loading={savingReset}>
                Confirmar Reset de Senha
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
