export const USER_ROLES = ['MASTER', 'EDITOR', 'OPERATOR', 'VIEWER'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSION_KEYS = [
  'operate',
  'viewHistory',
  'editRecords',
  'deleteRecords',
  'exportReports',
  'manageEmployees',
  'manageUsers',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
export type UserPermissions = Record<PermissionKey, boolean>;

export const ROLE_LABELS: Record<UserRole, string> = {
  MASTER: 'Master',
  EDITOR: 'Gestor / Editor',
  OPERATOR: 'Operador',
  VIEWER: 'Relatórios / Leitura',
};

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  operate: 'Executar controles (Checklist, Tratamento e Pipa)',
  viewHistory: 'Visualizar histórico completo',
  editRecords: 'Editar registros históricos',
  deleteRecords: 'Excluir registros históricos',
  exportReports: 'Exportar relatórios (Excel e PDF)',
  manageEmployees: 'Cadastrar e importar colaboradores',
  manageUsers: 'Gerenciar usuários e permissões',
};

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, UserPermissions> = {
  MASTER: {
    operate: true,
    viewHistory: true,
    editRecords: true,
    deleteRecords: true,
    exportReports: true,
    manageEmployees: true,
    manageUsers: true,
  },
  EDITOR: {
    operate: true,
    viewHistory: true,
    editRecords: true,
    deleteRecords: false,
    exportReports: true,
    manageEmployees: true,
    manageUsers: false,
  },
  OPERATOR: {
    operate: true,
    viewHistory: true,
    editRecords: false,
    deleteRecords: false,
    exportReports: false,
    manageEmployees: false,
    manageUsers: false,
  },
  VIEWER: {
    operate: false,
    viewHistory: true,
    editRecords: false,
    deleteRecords: false,
    exportReports: true,
    manageEmployees: false,
    manageUsers: false,
  },
};

export function resolvePermissions(
  role: UserRole,
  overrides?: Partial<UserPermissions> | null,
): UserPermissions {
  const base = DEFAULT_ROLE_PERMISSIONS[role];
  if (role === 'MASTER') {
    return { ...base };
  }
  return {
    ...base,
    ...(overrides ?? {}),
    // Only MASTER can manage users unless explicitly overridden
    manageUsers: overrides?.manageUsers ?? base.manageUsers,
  };
}

export function hasPermission(
  role: UserRole,
  overrides: Partial<UserPermissions> | null | undefined,
  permission: PermissionKey,
): boolean {
  return resolvePermissions(role, overrides)[permission];
}
