import type { ComponentType } from 'react';

export function lazyWithRetry<T extends ComponentType<unknown>>(
  componentImport: () => Promise<{ default: T } | Record<string, T>>,
  retries = 3,
  retryDelay = 1000
): () => Promise<{ default: T }> {
  return () => new Promise((resolve, reject) => {
    let attempt = 0;
    const tryImport = () => {
      componentImport()
        .then((module) => {
          // Handle both default export and named export (first named export)
          if ('default' in module) {
            resolve(module as { default: T });
          } else {
            const keys = Object.keys(module);
            if (keys.length > 0) {
              const firstKey = keys[0]!;
              resolve({ default: module[firstKey] } as { default: T });
            } else {
              reject(new Error('Module has no exports'));
            }
          }
        })
        .catch((error) => {
          attempt++;
          if (attempt >= retries) {
            reject(error instanceof Error ? error : new Error(String(error)));
          } else {
            setTimeout(tryImport, retryDelay * attempt);
          }
        });
    };
    tryImport();
  });
}

export const LazyPage = {
  Dashboard: lazyWithRetry(() => import('@pages/dashboard/DashboardPage')),
  SalesList: lazyWithRetry(() => import('@pages/sales/SalesListPage')),
  NewSale: lazyWithRetry(() => import('@pages/sales/NewSalePage')),
  SaleDetail: lazyWithRetry(() => import('@pages/sales/SaleDetailPage')),
  Quotes: lazyWithRetry(() => import('@pages/sales/QuotesPage')),
  Customers: lazyWithRetry(() => import('@pages/customers/CustomersPage')),
  Products: lazyWithRetry(() => import('@pages/products/ProductsPage')),
  Deliveries: lazyWithRetry(() => import('@pages/deliveries/DeliveriesPage')),
  Collections: lazyWithRetry(() => import('@pages/collections/CollectionsPage')),
  Cash: lazyWithRetry(() => import('@pages/cash/CashPage')),
  Warranties: lazyWithRetry(() => import('@pages/warranties/WarrantiesPage')),
  Purchases: lazyWithRetry(() => import('@pages/purchases/PurchasesPage')),
  Users: lazyWithRetry(() => import('@pages/users/UsersPage')),
  Login: lazyWithRetry(() => import('@pages/login/LoginPage')),
};