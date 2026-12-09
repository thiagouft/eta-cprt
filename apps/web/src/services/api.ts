import type { UserPermissions, UserRole } from '@controle-eta/shared';

const TOKEN_KEY = 'controle-eta-token';

export interface AuthUserDto {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  profileId?: string | null;
  profileName?: string;
  permissions: UserPermissions;
  mustChangePassword: boolean;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

function handleUnauthorized(path: string, status: number) {
  if (status === 401 && path !== '/auth/login') {
    setAuthToken(null);
    unauthorizedHandler?.();
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, { ...options, headers });

  if (!res.ok) {
    handleUnauthorized(path, res.status);
    let payload: { message?: string; errors?: unknown } = {};
    try {
      payload = (await res.json()) as { message?: string; errors?: unknown };
    } catch {
      // ignore
    }
    throw new ApiError(res.status, payload.message ?? 'Erro na comunicação com o servidor', payload.errors);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  const token = getAuthToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`/api${path}`, { headers });
  if (!res.ok) {
    handleUnauthorized(path, res.status);
    throw new ApiError(res.status, 'Erro ao baixar relatório');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchMediaBlobUrl(mediaId: string): Promise<string> {
  const token = getAuthToken();
  const res = await fetch(`/api/media/${mediaId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) {
    handleUnauthorized(`/media/${mediaId}`, res.status);
    throw new ApiError(res.status, 'Erro ao carregar imagem');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
