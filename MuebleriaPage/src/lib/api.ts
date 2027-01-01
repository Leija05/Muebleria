import type { z } from 'zod';
import type { AuthUser } from './types';

const isFileDesktop = typeof window !== 'undefined' && window.location.protocol === 'file:';
const API_BASE = import.meta.env.VITE_API_URL || (isFileDesktop ? 'http://127.0.0.1:8000' : '');

export function getApiBaseUrl(): string {
  return API_BASE;
}

const KEEP_SESSION_KEY = 'nova:keep_session';

export type User = AuthUser;

export function getKeepSession(): boolean {
  try {
    return localStorage.getItem(KEEP_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

function getToken(): string | null {
  try {
    const sess = sessionStorage.getItem('token');
    if (sess) return sess;
    if (getKeepSession()) return localStorage.getItem('token');
    return null;
  } catch {
    return localStorage.getItem('token');
  }
}

function setToken(token: string | null, persist = getKeepSession()): void {
  try {
    localStorage.setItem(KEEP_SESSION_KEY, persist ? 'true' : 'false');
    if (!token) {
      sessionStorage.removeItem('token');
      localStorage.removeItem('token');
      return;
    }
    sessionStorage.setItem('token', token);
    if (persist) localStorage.setItem('token', token);
    else localStorage.removeItem('token');
  } catch {
    // storage unavailable
  }
}

function getUser(): User | null {
  try {
    const stored = sessionStorage.getItem('user') ?? (getKeepSession() ? localStorage.getItem('user') : null);
    if (!stored) return null;
    return JSON.parse(stored) as User;
  } catch {
    return null;
  }
}

function setUser(user: User | null, persist = getKeepSession()): void {
  try {
    if (!user) {
      sessionStorage.removeItem('user');
      localStorage.removeItem('user');
      return;
    }
    const raw = JSON.stringify(user);
    sessionStorage.setItem('user', raw);
    if (persist) localStorage.setItem('user', raw);
    else localStorage.removeItem('user');
  } catch {
    // storage unavailable
  }
}

interface ApiOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { params, headers, ...init } = options;

  const baseOrigin = isFileDesktop ? 'http://127.0.0.1:8000' : window.location.origin;
  const url = new URL(`${API_BASE}/api${path}`, baseOrigin);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, String(value));
      }
    });
  }

  const token = getToken();
  let deviceCodeHeader: string | null = null;
  try {
    deviceCodeHeader = localStorage.getItem('nova:device_code');
  } catch {
    deviceCodeHeader = null;
  }
  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
    'X-License-Slot': 'web',
    ...(deviceCodeHeader ? { 'X-Device-Code': deviceCodeHeader } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      ...init,
      headers: { ...defaultHeaders, ...headers },
    });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor. Verifica que el backend esté activo.', 0, null);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 401 && path !== '/login') {
    clearAuth();
    if (isFileDesktop) window.location.hash = '#/login';
    else window.location.href = '/login';
    throw new ApiError('Sesión expirada', 401, data);
  }

  if (!response.ok) {
    const message = (data as Record<string, string> | null)?.error ?? 'Error en la petición';
    throw new ApiError(message, response.status, data);
  }

  return data as T;
}

export function clearAuth(): void {
  try {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nova:auth-cleared'));
    }
  } catch {
    // ignore
  }
}

export function updateStoredUser(patch: Partial<User>): void {
  const user = getUser();
  if (user) setUser({ ...user, ...patch });
}

export const api = {
  get: <T>(path: string, params?: ApiOptions['params']) =>
    request<T>(path, { method: 'GET', params }),

  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),

  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined }),

  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),

  delete: <T>(path: string) =>
    request<T>(path, { method: 'DELETE' }),
};

export const authApi = {
  login: (username: string, password: string) =>
    api.post<{ token: string; user: User }>('/login', { username, password }),

  logout: () => {
    clearAuth();
  },
};

export function createTypedApi<
  TGet extends z.ZodTypeAny,
  TPost extends z.ZodTypeAny,
  TPut extends z.ZodTypeAny
>() {
  return {
    list: <T extends z.infer<TGet>>(params?: ApiOptions['params']) =>
      api.get<T[]>('', params),
    get: <T extends z.infer<TGet>>(id: string) =>
      api.get<T>(`/${id}`),
    create: <T extends z.infer<TPost>>(data: T) =>
      api.post<z.infer<TPost>>('', data),
    update: <T extends z.infer<TPut>>(id: string, data: T) =>
      api.put<z.infer<TPut>>(`/${id}`, data),
    delete: (id: string) => api.delete(`/${id}`),
  };
}

export { getToken, setToken, getUser, setUser, ApiError };
