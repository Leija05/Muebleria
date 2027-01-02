import { lazy } from 'react';
import { AppLayout, PublicLayout } from '@components/layout/AppLayout';
import { PageWrapper, ProtectedRoute, RoleIndexRedirect } from './routeUtils';

const LoginPage = lazy(() => import('@pages/login/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('@pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const NewSalePage = lazy(() => import('@pages/sales/NewSalePage').then((m) => ({ default: m.NewSalePage })));
const SalesListPage = lazy(() => import('@pages/sales/SalesListPage').then((m) => ({ default: m.SalesListPage })));
const SaleDetailPage = lazy(() => import('@pages/sales/SaleDetailPage').then((m) => ({ default: m.SaleDetailPage })));
const QuotesPage = lazy(() => import('@pages/sales/QuotesPage').then((m) => ({ default: m.QuotesPage })));
const CustomersPage = lazy(() => import('@pages/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })));
const LeadsPage = lazy(() => import('@pages/leads/LeadsPage').then((m) => ({ default: m.LeadsPage })));
const ProductsPage = lazy(() => import('@pages/products/ProductsPage').then((m) => ({ default: m.ProductsPage })));
const Showroom3DPage = lazy(() => import('@pages/showroom3d/Showroom3DPage').then((m) => ({ default: m.Showroom3DPage })));
const DeliveriesPage = lazy(() => import('@pages/deliveries/DeliveriesPage').then((m) => ({ default: m.DeliveriesPage })));
const CollectionsPage = lazy(() => import('@pages/collections/CollectionsPage').then((m) => ({ default: m.CollectionsPage })));
const CashPage = lazy(() => import('@pages/cash/CashPage').then((m) => ({ default: m.CashPage })));
const ReportsPage = lazy(() => import('@pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const WarrantiesPage = lazy(() => import('@pages/warranties/WarrantiesPage').then((m) => ({ default: m.WarrantiesPage })));
const PurchasesPage = lazy(() => import('@pages/purchases/PurchasesPage').then((m) => ({ default: m.PurchasesPage })));
const UsersPage = lazy(() => import('@pages/users/UsersPage').then((m) => ({ default: m.UsersPage })));
const SettingsPage = lazy(() => import('@pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AIStudioPage = lazy(() => import('@pages/ai/AIStudioPage').then((m) => ({ default: m.AIStudioPage })));
const PriceListPage = lazy(() => import('@pages/reports/PriceListPage').then((m) => ({ default: m.PriceListPage })));
const BitacoraPage = lazy(() => import('@pages/reports/BitacoraPage').then((m) => ({ default: m.BitacoraPage })));
const PriceUpdatePage = lazy(() => import('@pages/admin/PriceUpdatePage').then((m) => ({ default: m.PriceUpdatePage })));
const PublicCatalogPage = lazy(() => import('@pages/public/PublicCatalogPage').then((m) => ({ default: m.PublicCatalogPage })));
const PublicCustomerPortalPage = lazy(() => import('@pages/public/PublicCustomerPortalPage').then((m) => ({ default: m.PublicCustomerPortalPage })));

export const routes = [
  {
    path: '/catalogo',
    element: (
      <PageWrapper>
        <PublicCatalogPage />
      </PageWrapper>
    ),
  },
  {
    path: '/catalogo/:productId',
    element: (
      <PageWrapper>
        <PublicCatalogPage />
      </PageWrapper>
    ),
  },
  {
    path: '/mi-cuenta/:token',
    element: (
      <PageWrapper>
        <PublicCustomerPortalPage />
      </PageWrapper>
    ),
  },
  {
    path: '/login',
    element: (
      <PublicLayout>
        <PageWrapper>
          <LoginPage />
        </PageWrapper>
      </PublicLayout>
    ),
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <RoleIndexRedirect />,
      },
      {
        path: 'inicio',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <DashboardPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'nueva-venta',
        element: (
          <ProtectedRoute allowedRoles={['vendedor']}>
            <PageWrapper>
              <NewSalePage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'ventas',
        element: (
          <ProtectedRoute allowedRoles={['vendedor', 'cobrador', 'bodega']}>
            <PageWrapper>
              <SalesListPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'ventas/:id',
        element: (
          <ProtectedRoute allowedRoles={['vendedor', 'cobrador', 'bodega']}>
            <PageWrapper>
              <SaleDetailPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'cotizaciones',
        element: (
          <ProtectedRoute allowedRoles={['vendedor']}>
            <PageWrapper>
              <QuotesPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'clientes',
        element: (
          <ProtectedRoute allowedRoles={['vendedor', 'cobrador']}>
            <PageWrapper>
              <CustomersPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'productos',
        element: (
          <ProtectedRoute allowedRoles={['vendedor', 'bodega', 'cobrador', 'repartidor']}>
            <PageWrapper>
              <ProductsPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'inventario-3d',
        element: (
          <ProtectedRoute allowedRoles={['vendedor', 'bodega', 'cobrador', 'repartidor']}>
            <PageWrapper>
              <Showroom3DPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'compras',
        element: (
          <ProtectedRoute allowedRoles={['bodega']}>
            <PageWrapper>
              <PurchasesPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'entregas',
        element: (
          <ProtectedRoute allowedRoles={['repartidor', 'bodega', 'vendedor']}>
            <PageWrapper>
              <DeliveriesPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'cobranza',
        element: (
          <ProtectedRoute allowedRoles={['cobrador']}>
            <PageWrapper>
              <CollectionsPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'caja',
        element: (
          <ProtectedRoute allowedRoles={['admin', 'cobrador']}>
            <PageWrapper>
              <CashPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'reportes',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <ReportsPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'garantias',
        element: (
          <ProtectedRoute allowedRoles={['vendedor', 'bodega']}>
            <PageWrapper>
              <WarrantiesPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'usuarios',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <UsersPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'prospectos',
        element: (
          <ProtectedRoute allowedRoles={['admin', 'vendedor']}>
            <PageWrapper>
              <LeadsPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'estudio-ia',
        element: (
          <ProtectedRoute allowedRoles={['admin', 'vendedor', 'bodega', 'cobrador', 'repartidor']}>
            <PageWrapper>
              <AIStudioPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'configuracion',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <SettingsPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'lista-precios',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <PriceListPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'bitacora',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <BitacoraPage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
      {
        path: 'actualizar-precios',
        element: (
          <ProtectedRoute allowedRoles={['admin']}>
            <PageWrapper>
              <PriceUpdatePage />
            </PageWrapper>
          </ProtectedRoute>
        ),
      },
    ],
  },
];
