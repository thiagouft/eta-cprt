import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  ROLE_LABELS,
  createProfileSchema,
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

interface ProfileRow {
  id: string;
  name: string;
  description: string | null;
  permissions: UserPermissions;
  isMaster: boolean;
}

interface UserRow {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  profileId: string | null;
  profileName: string;
  permissions: UserPermissions;
  mustChangePassword: boolean;
  active: boolean;
}

type ActiveTab = 'users' | 'profiles';

function samePermissions(a: UserPermissions, b: UserPermissions): boolean {
  return PERMISSION_KEYS.every((k) => Boolean(a[k]) === Boolean(b[k]));
}

export function UsersPage() {
  const [tab, setTab] = useState<ActiveTab>('users');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);

  // Create user state
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [userPerms, setUserPerms] = useState<UserPermissions>({
    ...DEFAULT_ROLE_PERMISSIONS.OPERATOR,
  });
  const [savingUser, setSavingUser] = useState(false);

  // Edit user permissions modal
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [savingEditUser, setSavingEditUser] = useState(false);

  // Reset password modal
  const [resetUser, setResetUser] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetMustChange, setResetMustChange] = useState(true);
  const [savingReset, setSavingReset] = useState(false);

  // Create profile state
  const [profileName, setProfileName] = useState('');
  const [profileDesc, setProfileDesc] = useState('');
  const [profilePerms, setProfilePerms] = useState<UserPermissions>({
    ...DEFAULT_ROLE_PERMISSIONS.OPERATOR,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Edit profile modal
  const [editingProfile, setEditingProfile] = useState<ProfileRow | null>(null);
  const [savingEditProfile, setSavingEditProfile] = useState(false);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    const [uList, pList] = await Promise.all([
      apiRequest<UserRow[]>('/users'),
      apiRequest<ProfileRow[]>('/profiles'),
    ]);
    setUsers(uList);
    setProfiles(pList);

    if (!selectedProfileId && pList.length > 0) {
      const op = pList.find((p) => p.name === ROLE_LABELS.OPERATOR) ?? pList[0];
      setSelectedProfileId(op.id);
      setUserPerms({ ...op.permissions });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedProfile = profiles.find((p) => p.id === selectedProfileId) ?? null;

  const handleSelectProfileForNewUser = (profileId: string) => {
    setSelectedProfileId(profileId);
    const prof = profiles.find((p) => p.id === profileId);
    if (prof) {
      setUserPerms({ ...prof.permissions });
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const overrides =
      selectedProfile && !samePermissions(userPerms, selectedProfile.permissions)
        ? userPerms
        : null;

    const parsed = createUserSchema.safeParse({
      username,
      name,
      password,
      role: selectedProfile?.isMaster ? 'MASTER' : 'OPERATOR',
      profileId: selectedProfileId || null,
      permissions: overrides,
      active: true,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Verifique os dados informados.');
      return;
    }

    setSavingUser(true);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccessMsg(`Usuário "${name}" (${username}) criado com sucesso!`);
      setUsername('');
      setName('');
      setPassword('');
      if (selectedProfile) setUserPerms({ ...selectedProfile.permissions });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar usuário');
    } finally {
      setSavingUser(false);
    }
  };

  const toggleUserActive = async (u: UserRow) => {
    setError(null);
    setSuccessMsg(null);
    await apiRequest(`/users/${u.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !u.active }),
    });
    setSuccessMsg(`Usuário "${u.name}" ${!u.active ? 'ativado' : 'desativado'} com sucesso!`);
    await loadAll();
  };

  const handleSaveUserPermissions = async () => {
    if (!editingUser) return;
    setError(null);
    setSuccessMsg(null);
    setSavingEditUser(true);
    try {
      const prof = profiles.find((p) => p.id === editingUser.profileId);
      const overrides =
        prof && !samePermissions(editingUser.permissions, prof.permissions)
          ? editingUser.permissions
          : null;

      await apiRequest(`/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          profileId: editingUser.profileId,
          permissions: overrides,
        }),
      });
      setSuccessMsg(`Permissões de "${editingUser.name}" atualizadas com sucesso!`);
      setEditingUser(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar permissões');
    } finally {
      setSavingEditUser(false);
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
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao resetar senha');
    } finally {
      setSavingReset(false);
    }
  };

  const handleCreateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const parsed = createProfileSchema.safeParse({
      name: profileName,
      description: profileDesc || null,
      permissions: profilePerms,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Verifique os dados do perfil.');
      return;
    }

    setSavingProfile(true);
    try {
      await apiRequest('/profiles', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccessMsg(`Perfil "${profileName}" criado com sucesso!`);
      setProfileName('');
      setProfileDesc('');
      setProfilePerms({ ...DEFAULT_ROLE_PERMISSIONS.OPERATOR });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar perfil');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveEditProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProfile) return;
    setError(null);
    setSuccessMsg(null);
    setSavingEditProfile(true);
    try {
      await apiRequest(`/profiles/${editingProfile.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingProfile.name,
          description: editingProfile.description,
          permissions: editingProfile.permissions,
        }),
      });
      setSuccessMsg(`Perfil "${editingProfile.name}" atualizado! Usuários vinculados já herdaram as alterações.`);
      setEditingProfile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar perfil');
    } finally {
      setSavingEditProfile(false);
    }
  };

  const handleDeleteProfile = async (prof: ProfileRow) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest(`/profiles/${prof.id}`, { method: 'DELETE' });
      setSuccessMsg(`Perfil "${prof.name}" excluído com sucesso!`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir perfil');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Usuários e Perfis
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Crie e personalize perfis de acesso e gerencie os usuários do sistema.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={tab === 'users' ? 'primary' : 'outline'}
          onClick={() => setTab('users')}
        >
          Usuários ({users.length})
        </Button>
        <Button
          type="button"
          variant={tab === 'profiles' ? 'primary' : 'outline'}
          onClick={() => setTab('profiles')}
        >
          Perfis de Acesso ({profiles.length})
        </Button>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {successMsg && <Alert tone="success">{successMsg}</Alert>}

      {tab === 'users' ? (
        <>
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 text-sm font-bold text-slate-800 dark:text-slate-200">
              Cadastrar Novo Usuário
            </h2>

            <form onSubmit={handleCreateUser} className="space-y-4">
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
                    Perfil de Acesso
                  </label>
                  <select
                    value={selectedProfileId}
                    onChange={(e) => handleSelectProfileForNewUser(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Permissões do Usuário (herdadas do perfil, personalizáveis se necessário)
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {PERMISSION_KEYS.map((key) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={userPerms[key]}
                        disabled={selectedProfile?.isMaster}
                        onChange={() =>
                          setUserPerms((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className="h-4 w-4 rounded accent-sky-600"
                      />
                      {PERMISSION_LABELS[key]}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={savingUser}>
                  <Plus className="h-4 w-4" />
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
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium">{u.username}</td>
                      <td className="px-4 py-3">{u.name}</td>
                      <td className="px-4 py-3">
                        <Badge tone="info">{u.profileName || ROLE_LABELS[u.role]}</Badge>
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
                          onClick={() =>
                            setEditingUser({ ...u, permissions: { ...u.permissions } })
                          }
                        >
                          Permissões
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleUserActive(u)}
                        >
                          {u.active ? 'Desativar' : 'Ativar'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <>
          <Card className="p-4 sm:p-6">
            <h2 className="mb-4 text-sm font-bold text-slate-800 dark:text-slate-200">
              Criar Novo Perfil de Acesso
            </h2>
            <form onSubmit={handleCreateProfile} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Nome do Perfil"
                  placeholder="Ex: Encarregado ETA, Auditor, Somente Pipa"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  required
                />
                <Input
                  label="Descrição (opcional)"
                  placeholder="Breve resumo do que este perfil acessa"
                  value={profileDesc}
                  onChange={(e) => setProfileDesc(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Marque as permissões deste perfil
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {PERMISSION_KEYS.map((key) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={profilePerms[key]}
                        onChange={() =>
                          setProfilePerms((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className="h-4 w-4 rounded accent-sky-600"
                      />
                      {PERMISSION_LABELS[key]}
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={savingProfile}>
                  <Plus className="h-4 w-4" />
                  Criar Perfil
                </Button>
              </div>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Perfil</th>
                    <th className="px-4 py-3">Permissões Ativas</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {profiles.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 align-top">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</p>
                        {p.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {p.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {PERMISSION_KEYS.filter((k) => p.permissions[k]).map((k) => (
                            <Badge key={k} tone="info">
                              {PERMISSION_LABELS[k]}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1 align-top">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setEditingProfile({ ...p, permissions: { ...p.permissions } })
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </Button>
                        {!p.isMaster && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            onClick={() => handleDeleteProfile(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Excluir
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Modal: Editar perfil/permissões do usuário */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={editingUser ? `Perfil e Permissões — ${editingUser.name}` : 'Permissões'}
      >
        {editingUser && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Perfil de Acesso
              </label>
              <select
                value={editingUser.profileId ?? ''}
                onChange={(e) => {
                  const nextProf = profiles.find((p) => p.id === e.target.value);
                  if (!nextProf) return;
                  setEditingUser({
                    ...editingUser,
                    profileId: nextProf.id,
                    profileName: nextProf.name,
                    permissions: { ...nextProf.permissions },
                  });
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Permissões Individuais
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {PERMISSION_KEYS.map((key) => {
                  const prof = profiles.find((p) => p.id === editingUser.profileId);
                  return (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editingUser.permissions[key]}
                        disabled={prof?.isMaster}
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
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                Cancelar
              </Button>
              <Button type="button" loading={savingEditUser} onClick={handleSaveUserPermissions}>
                Salvar Permissões
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Editar perfil dinâmico */}
      <Modal
        open={Boolean(editingProfile)}
        onClose={() => setEditingProfile(null)}
        title={editingProfile ? `Editar Perfil — ${editingProfile.name}` : 'Editar Perfil'}
      >
        {editingProfile && (
          <form onSubmit={handleSaveEditProfile} className="space-y-4">
            <Input
              label="Nome do Perfil"
              value={editingProfile.name}
              onChange={(e) =>
                setEditingProfile({ ...editingProfile, name: e.target.value })
              }
              required
            />
            <Input
              label="Descrição (opcional)"
              value={editingProfile.description ?? ''}
              onChange={(e) =>
                setEditingProfile({ ...editingProfile, description: e.target.value })
              }
            />
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Permissões do Perfil
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {PERMISSION_KEYS.map((key) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={editingProfile.permissions[key]}
                      disabled={editingProfile.isMaster}
                      onChange={() =>
                        setEditingProfile({
                          ...editingProfile,
                          permissions: {
                            ...editingProfile.permissions,
                            [key]: !editingProfile.permissions[key],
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
              <Button type="button" variant="outline" onClick={() => setEditingProfile(null)}>
                Cancelar
              </Button>
              <Button type="submit" loading={savingEditProfile}>
                Salvar Alterações
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Resetar senha */}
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
