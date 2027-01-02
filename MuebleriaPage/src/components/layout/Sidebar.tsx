import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@lib/utils/cn';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ShoppingCart,
  Users,
  Package,
  Truck,
  DollarSign,
  Shield,
  FileText,
  Settings,
  Receipt,
  ClipboardList,
  Wallet,
  X,
  LogOut,
  Box,
  BarChart3,
  List,
  BookOpen,
  Tags,
  Sliders,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { BrandLogo } from '@components/ui/BrandLogo';
import { useAuth } from '@lib/auth';
import { canAccessPage, getRoleLabel } from '@lib/auth/permissions';
import { useSettings } from '@hooks/useApi';
import type { Role } from '@lib/utils/constants';
import { BUSINESS } from '../../business';

interface NavItem {
  path: string;
  label: string;
  icon: ReactNode;
  section: string;
}

const NAV_ITEMS: NavItem[] = [
  { path: '/inicio', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, section: 'Resumen' },
  { path: '/nueva-venta', label: 'Nueva venta', icon: <ShoppingCart className="h-4 w-4" />, section: 'Comercial' },
  { path: '/ventas', label: 'Ventas', icon: <Receipt className="h-4 w-4" />, section: 'Comercial' },
  { path: '/cotizaciones', label: 'Cotizaciones', icon: <FileText className="h-4 w-4" />, section: 'Comercial' },
  { path: '/clientes', label: 'Clientes', icon: <Users className="h-4 w-4" />, section: 'Comercial' },
  { path: '/prospectos', label: 'Prospectos', icon: <UserPlus className="h-4 w-4" />, section: 'Comercial' },
  { path: '/productos', label: 'Inventario', icon: <Package className="h-4 w-4" />, section: 'Operaciones' },
  { path: '/inventario-3d', label: 'Showroom & 3D', icon: <Box className="h-4 w-4" />, section: 'Operaciones' },
  { path: '/compras', label: 'Compras', icon: <ClipboardList className="h-4 w-4" />, section: 'Operaciones' },
  { path: '/entregas', label: 'Entregas', icon: <Truck className="h-4 w-4" />, section: 'Operaciones' },
  { path: '/cobranza', label: 'Cobranza', icon: <DollarSign className="h-4 w-4" />, section: 'Finanzas' },
  { path: '/caja', label: 'Caja', icon: <Wallet className="h-4 w-4" />, section: 'Finanzas' },
  { path: '/reportes', label: 'Reportes', icon: <BarChart3 className="h-4 w-4" />, section: 'Finanzas' },
  { path: '/bitacora', label: 'Bitácora de dinero', icon: <BookOpen className="h-4 w-4" />, section: 'Finanzas' },
  { path: '/lista-precios', label: 'Lista de precios', icon: <List className="h-4 w-4" />, section: 'Administración' },
  { path: '/actualizar-precios', label: 'Actualizar precios', icon: <Tags className="h-4 w-4" />, section: 'Administración' },
  { path: '/garantias', label: 'Garantías', icon: <Shield className="h-4 w-4" />, section: 'Postventa' },
  { path: '/estudio-ia', label: 'Estudio IA 3D', icon: <Sparkles className="h-4 w-4" />, section: 'Inteligencia' },
  { path: '/usuarios', label: 'Usuarios', icon: <Settings className="h-4 w-4" />, section: 'Administración' },
  { path: '/configuracion', label: 'Configuración', icon: <Sliders className="h-4 w-4" />, section: 'Administración' },
];

const TOUR_TARGETS: Record<string, string> = {
  '/inicio': 'nav-home',
  '/nueva-venta': 'nav-new-sale',
  '/ventas': 'nav-sales',
  '/cotizaciones': 'nav-quotes',
  '/clientes': 'nav-customers',
  '/productos': 'nav-products',
  '/inventario-3d': 'nav-showroom-3d',
  '/compras': 'nav-purchases',
  '/entregas': 'nav-deliveries',
  '/cobranza': 'nav-collections',
  '/caja': 'nav-cash',
  '/estudio-ia': 'nav-ai-studio',
  '/usuarios': 'nav-users',
};

interface SidebarProps {
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export function Sidebar({ mobileOpen, onMobileClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const { data: settings } = useSettings(Boolean(user));
  const location = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('muebleria:sidebar-collapsed') === 'true';
  });

  useEffect(() => {
    onMobileClose();
  }, [location.pathname, onMobileClose]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('muebleria:sidebar-collapsed', String(next));
      return next;
    });
  };

  const userRole = (user?.role as Role) ?? 'vendedor';
  const visibleItems = NAV_ITEMS.filter((item) => canAccessPage(userRole, item.path));

  const sections = visibleItems.reduce<Record<string, NavItem[]>>((acc, item) => {
    acc[item.section] ??= [];
    acc[item.section]!.push(item);
    return acc;
  }, {});

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-50 lg:z-30 h-screen bg-[#211b17] dark:bg-neutral-900 border-r border-[#382d26] dark:border-neutral-800',
          'transition-all duration-200 ease-out flex flex-col select-none print-hidden flex-shrink-0',
          collapsed ? 'lg:w-[76px] w-[272px]' : 'w-[272px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        aria-label="Navegación principal"
      >
        <div className={cn('flex items-center h-16 px-4 border-b border-white/10', collapsed ? 'lg:justify-center justify-between' : 'justify-between')}>
          <NavLink
            to={visibleItems[0]?.path ?? '/inicio'}
            className="flex items-center justify-center min-w-0 w-full group"
            aria-label={`${settings?.name ?? BUSINESS.name} - Inicio`}
          >
            <BrandLogo
              size={collapsed && !mobileOpen ? 'xs' : 'lg'}
              tone="light"
              className="group-hover:scale-105 transition-transform duration-200"
            />
          </NavLink>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
            className={cn(
              'hidden lg:inline-flex p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors',
              collapsed && 'lg:hidden'
            )}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Cerrar menú"
            className="lg:hidden p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {collapsed && (
          <div className="hidden lg:flex justify-center pt-3">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Expandir barra lateral"
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto scrollbar-thin px-3 py-4 space-y-5" role="navigation" aria-label="Menú principal">
          {Object.entries(sections).map(([sectionName, items]) => (
            <div key={sectionName} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  {sectionName}
                </p>
              )}
              {items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  data-tour={TOUR_TARGETS[item.path]}
                  className={({ isActive }) =>
                    cn(
                      'group flex min-h-11 items-center gap-3 px-3 rounded-xl text-[13px] font-medium transition-all',
                      isActive
                        ? 'bg-[#f5e9df] text-[#40281e] shadow-sm dark:bg-primary-700 dark:text-white'
                        : 'text-[#cbbdb3] hover:text-white hover:bg-white/[0.07]',
                      collapsed && 'lg:justify-center lg:px-2'
                    )
                  }
                  title={collapsed ? item.label : undefined}
                  aria-current={location.pathname === item.path ? 'page' : undefined}
                >
                  <span className="flex-shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className={cn('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {user && (
          <div className="p-3 border-t border-white/10">
            <div className={cn('flex items-center gap-2.5 p-2 rounded-xl bg-white/5', collapsed && 'lg:justify-center')}>
              <div className="h-9 w-9 rounded-full bg-primary-700/30 border border-primary-500/40 flex items-center justify-center flex-shrink-0">
                <span className="text-primary-200 font-semibold text-xs">
                  {user.name.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className={cn('flex-1 min-w-0', collapsed && 'lg:hidden')}>
                <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                <p className="text-[11px] text-neutral-400 truncate">{getRoleLabel(userRole)}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
                className={cn(
                  'p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors',
                  collapsed && 'lg:hidden'
                )}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
