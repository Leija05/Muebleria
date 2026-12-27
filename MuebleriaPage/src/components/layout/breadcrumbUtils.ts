import type { BreadcrumbItem } from './Breadcrumb';

export type { BreadcrumbItem };

const ROUTE_LABELS: Record<string, string> = {
  '/inicio': 'Dashboard',
  '/nueva-venta': 'Nueva venta',
  '/ventas': 'Ventas',
  '/cotizaciones': 'Cotizaciones',
  '/facturacion': 'Facturación CFDI 4.0',
  '/clientes': 'Clientes',
  '/productos': 'Inventario',
  '/inventario-3d': 'Showroom & Inventario 3D',
  '/compras': 'Compras y proveedores',
  '/entregas': 'Entregas y rutas',
  '/cobranza': 'Cobranza',
  '/caja': 'Caja de hoy',
  '/reportes': 'Reportes y rentabilidad',
  '/garantias': 'Garantías',
  '/usuarios': 'Usuarios',
  '/configuracion': 'Configuración del negocio',
};

export function generateBreadcrumbs(pathname: string, customLabels?: Record<string, string>): BreadcrumbItem[] {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0 || pathname === '/inicio') {
    return [{ label: 'Dashboard', current: true }];
  }

  const items: BreadcrumbItem[] = [{ label: 'Inicio', href: '/inicio' }];

  let currentPath = '';
  segments.forEach((segment, index) => {
    currentPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    let label = customLabels?.[currentPath] ?? ROUTE_LABELS[currentPath];
    if (!label) {
      if (currentPath.startsWith('/ventas/') && /^\d+$/.test(segment)) {
        label = `Venta #${segment.padStart(4, '0')}`;
      } else {
        label = segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
      }
    }
    items.push({ label, href: isLast ? undefined : currentPath, current: isLast });
  });

  return items;
}
