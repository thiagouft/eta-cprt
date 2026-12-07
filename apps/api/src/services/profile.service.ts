import { eq, isNull } from 'drizzle-orm';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS,
  resolvePermissions,
  type UserPermissions,
  type UserRole,
} from '@controle-eta/shared';
import type { Database } from '../db/index.js';
import { profiles, users } from '../db/schema.js';

const DEFAULT_PROFILES: Array<{
  role: UserRole;
  name: string;
  description: string;
  isMaster: boolean;
}> = [
  {
    role: 'MASTER',
    name: ROLE_LABELS.MASTER,
    description: 'Acesso total ao sistema e gestão de usuários e perfis',
    isMaster: true,
  },
  {
    role: 'EDITOR',
    name: ROLE_LABELS.EDITOR,
    description: 'Executa controles, edita registros, importa colaboradores e exporta relatórios',
    isMaster: false,
  },
  {
    role: 'OPERATOR',
    name: ROLE_LABELS.OPERATOR,
    description: 'Executa checklists, tratamento de água e abastecimento de pipa',
    isMaster: false,
  },
  {
    role: 'VIEWER',
    name: ROLE_LABELS.VIEWER,
    description: 'Consulta histórico e exporta relatórios',
    isMaster: false,
  },
];

let profilesReadyPromise: Promise<void> | null = null;

export function ensureDefaultProfiles(db: Database): Promise<void> {
  if (!profilesReadyPromise) {
    profilesReadyPromise = (async () => {
      const existing = await db.select().from(profiles);
      const byName = new Map(existing.map((p) => [p.name, p]));
      const roleToProfileId = new Map<UserRole, string>();

      for (const def of DEFAULT_PROFILES) {
        const found = byName.get(def.name);
        if (found) {
          roleToProfileId.set(def.role, found.id);
        } else {
          const [created] = await db
            .insert(profiles)
            .values({
              name: def.name,
              description: def.description,
              permissions: DEFAULT_ROLE_PERMISSIONS[def.role],
              isMaster: def.isMaster,
            })
            .returning();
          roleToProfileId.set(def.role, created.id);
        }
      }

      // Backfill existing users that have no profileId yet
      const unlinked = await db.select().from(users).where(isNull(users.profileId));
      for (const u of unlinked) {
        const targetId = roleToProfileId.get(u.role);
        if (targetId) {
          await db.update(users).set({ profileId: targetId }).where(eq(users.id, u.id));
        }
      }
    })().catch((err) => {
      profilesReadyPromise = null;
      throw err;
    });
  }

  return profilesReadyPromise;
}

export function computeEffectivePermissions(params: {
  role: UserRole;
  userOverrides?: Partial<UserPermissions> | null;
  profile?: { isMaster: boolean; permissions: UserPermissions } | null;
}): UserPermissions {
  if (!params.profile) {
    return resolvePermissions(params.role, params.userOverrides);
  }
  if (params.profile.isMaster) {
    return { ...DEFAULT_ROLE_PERMISSIONS.MASTER };
  }
  return {
    ...params.profile.permissions,
    ...(params.userOverrides ?? {}),
  };
}
