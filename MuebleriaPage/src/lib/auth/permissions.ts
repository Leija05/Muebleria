import type { Role } from '@lib/utils/constants';

const ROLE_PERMISSIONS: Record<Role, string[]> = {
  admin: ['*'],
  vendedor: [
    'sales:create',
    'sales:read',
    'sales:update',
    'customers:create',
    'customers:read',
    'customers:update',
    'leads:read',
    'products:read',
    'showroom:read',
    'quotes:create',
    'quotes:read',
    'deliveries:read',
    'deliveries:create',
    'warranties:create',
    'warranties:read',
  ],
  cobrador: ['collections:read', 'collections:update', 'sales:read', 'sales:payment', 'cash:read', 'customers:read', 'products:read', 'showroom:read'],
  repartidor: ['deliveries:read', 'deliveries:update', 'products:read', 'showroom:read'],
  bodega: [
    'products:read',
    'products:adjust',
    'showroom:read',
    'purchases:read',
    'purchases:receive',
    'deliveries:read',
    'deliveries:create',
    'deliveries:update',
    'warranties:read',
    'warranties:update',
    'sales:read',
  ],
};

export function hasPermission(role: Role, permission: string): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  if (!permissions) return false;
  if (permissions.includes('*')) return true;
  return permissions.includes(permission);
}

const PAGE_PERMISSIONS: Record<string, string[]> = {
  '/inicio': ['dashboard:read'],
  '/nueva-venta': ['sales:create'],
  '/ventas': ['sales:read'],
  '/cotizaciones': ['quotes:read'],
  '/clientes': ['customers:read'],
  '/prospectos': ['leads:read'],
  '/productos': ['products:read'],
  '/inventario-3d': ['showroom:read'],
  '/compras': ['purchases:read'],
  '/entregas': ['deliveries:read'],
  '/cobranza': ['collections:read'],
  '/caja': ['cash:read'],
  '/garantias': ['warranties:read'],
  '/reportes': ['reports:read'],
  '/usuarios': ['users:manage'],
  '/estudio-ia': ['showroom:read'],
  '/configuracion': ['settings:manage'],
  '/lista-precios': ['reports:read'],
  '/bitacora': ['cash:read'],
  '/actualizar-precios': ['products:update'],
};

export function canAccessPage(role: Role, page: string): boolean {
  const normalized = page.startsWith('/ventas/') ? '/ventas' : page;
  const required = PAGE_PERMISSIONS[normalized];
  if (!required) return true;
  return required.some((p) => hasPermission(role, p));
}

export function getAccessiblePages(role: Role): string[] {
  const allPages = [
    '/inicio',
    '/nueva-venta',
    '/ventas',
    '/cotizaciones',
    '/clientes',
    '/productos',
    '/inventario-3d',
    '/compras',
    '/entregas',
    '/cobranza',
    '/caja',
    '/garantias',
    '/reportes',
    '/usuarios',
    '/configuracion',
  ];

  return allPages.filter((page) => canAccessPage(role, page));
}

export function getDefaultRouteForRole(role: Role): string {
  const defaultRoutes: Record<Role, string> = {
    admin: '/inicio',
    vendedor: '/nueva-venta',
    cobrador: '/cobranza',
    repartidor: '/entregas',
    bodega: '/productos',
  };
  return defaultRoutes[role] ?? getAccessiblePages(role)[0] ?? '/productos';
}

export function getRoleLabel(role: Role): string {
  const labels: Record<Role, string> = {
    admin: 'Administrador',
    vendedor: 'Vendedor',
    cobrador: 'Cobrador',
    repartidor: 'Repartidor',
    bodega: 'Bodega',
  };
  return labels[role] || role;
}
