import type { z } from 'zod';
import type { AuthUser } from './types';

const isFileDesktop = typeof window !== 'undefined' && window.location.protocol === 'file:';
const API_BASE = import.meta.env.VITE_API_URL || (isFileDesktop ? 'http://127.0.0.1:8000' : '');

export type User = AuthUser;

function getToken(): string | null {
  return localStorage.getItem('token');
}

function setToken(token: string | null): void {
  if (token) localStorage.setItem('token', token);
  else localStorage.removeItem('token');
}

function getUser(): User | null {
  const stored = localStorage.getItem('user');
  if (!stored) return null;
  try {
    return JSON.parse(stored) as User;
  } catch {
    return null;
  }
}

function setUser(user: User | null): void {
  if (user) localStorage.setItem('user', JSON.stringify(user));
  else localStorage.removeItem('user');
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
  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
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
  setToken(null);
  setUser(null);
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
