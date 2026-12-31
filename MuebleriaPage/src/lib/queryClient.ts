import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 5,
      gcTime: 1000 * 60 * 20,
      refetchInterval: 10000,
      refetchIntervalInBackground: false,
      retry: (failureCount, error) => {
        if (error instanceof Response && error.status === 401) return false;
        if (error instanceof Error && error.name === 'ApiError') {
          const apiError = error as { status?: number };
          if (apiError.status === 0 || (apiError.status && apiError.status >= 400 && apiError.status < 500)) {
            return false;
          }
        }
        return failureCount < 2;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
      refetchOnWindowFocus: true,
      refetchOnReconnect: 'always',
    },
    mutations: {
      retry: 0,
    },
  },
});

export const queryKeys = {
  auth: {
    user: ['user'] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    stats: () => [...queryKeys.dashboard.all, 'stats'] as const,
  },
  reports: {
    all: ['reports'] as const,
  },
  alerts: {
    all: ['alerts'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
  },
  settings: {
    all: ['settings'] as const,
  },
  sales: {
    all: ['sales'] as const,
    list: (q?: string) => [...queryKeys.sales.all, 'list', q ?? ''] as const,
    detail: (id: string) => [...queryKeys.sales.all, 'detail', id] as const,
    quotes: () => [...queryKeys.sales.all, 'quotes'] as const,
  },
  customers: {
    all: ['customers'] as const,
    list: (q?: string) => [...queryKeys.customers.all, 'list', q ?? ''] as const,
    summary: (id: number | string) => [...queryKeys.customers.all, 'summary', String(id)] as const,
  },
  products: {
    all: ['products'] as const,
    list: (q?: string) => [...queryKeys.products.all, 'list', q ?? ''] as const,
    movements: () => [...queryKeys.products.all, 'movements'] as const,
  },
  deliveries: {
    all: ['deliveries'] as const,
    list: (date?: string) => [...queryKeys.deliveries.all, 'list', date ?? ''] as const,
    routes: (date?: string, readyOnly?: boolean, maxStops?: number) =>
      [...queryKeys.deliveries.all, 'routes', date ?? '', readyOnly ?? false, maxStops ?? 5] as const,
    checklist: (id: number) => [...queryKeys.deliveries.all, 'checklist', id] as const,
  },
  collections: {
    all: ['collections'] as const,
    pending: () => [...queryKeys.collections.all, 'pending'] as const,
    overdue: () => [...queryKeys.collections.all, 'overdue'] as const,
  },
  cash: {
    all: ['cash'] as const,
    day: (date?: string) => [...queryKeys.cash.all, 'day', date ?? 'today'] as const,
  },
  warranties: {
    all: ['warranties'] as const,
    list: () => [...queryKeys.warranties.all, 'list'] as const,
  },
  purchases: {
    all: ['purchases'] as const,
    list: () => [...queryKeys.purchases.all, 'list'] as const,
    suppliers: () => [...queryKeys.purchases.all, 'suppliers'] as const,
  },
  users: {
    all: ['users'] as const,
    list: () => [...queryKeys.users.all, 'list'] as const,
  },
} as const;
