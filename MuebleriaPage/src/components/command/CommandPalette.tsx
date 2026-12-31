import { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { cn } from '@lib/utils/cn';
import {
  Command as CommandIcon,
  ShoppingCart,
  FileText,
  Users,
  Package,
  Truck,
  DollarSign,
  Shield,
  LayoutDashboard,
  Wallet,
  ClipboardList,
  Settings,
  Sun,
  Moon,
  Monitor,
  Receipt,
  Box,
  BarChart3,
  Sliders,
} from 'lucide-react';
import { useKeyboardShortcut } from '@hooks/useKeyboardShortcut';
import { useAuth } from '@lib/auth';
import { canAccessPage } from '@lib/auth/permissions';
import { useTheme } from '@components/theme';
import type { Role } from '@lib/utils/constants';

interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  shortcut?: string;
  path?: string;
  action: () => void;
  keywords?: string[];
  section: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ isOpen, onOpenChange }: CommandPaletteProps) {
  const { user } = useAuth();
  const { setTheme } = useTheme();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const userRole = (user?.role as Role) ?? 'vendedor';

  const commands: CommandItem[] = useMemo(
    () => [
      {
        id: 'dashboard',
        label: 'Dashboard',
        description: 'Resumen general y métricas del negocio',
        icon: <LayoutDashboard className="h-4 w-4" />,
        shortcut: 'H',
        path: '/inicio',
        action: () => navigate('/inicio'),
        section: 'Navegación',
        keywords: ['inicio', 'dashboard', 'resumen', 'kpi', 'graficas'],
      },
      {
        id: 'new-sale',
        label: 'Nueva venta',
        description: 'Abrir asistente de venta y cotizador',
        icon: <ShoppingCart className="h-4 w-4" />,
        shortcut: 'N',
        path: '/nueva-venta',
        action: () => navigate('/nueva-venta'),
        section: 'Comercial',
        keywords: ['venta', 'nueva', 'crear', 'pos', 'vender'],
      },
      {
        id: 'sales',
        label: 'Ventas',
        description: 'Consultar ventas, saldos y documentos',
        icon: <Receipt className="h-4 w-4" />,
        shortcut: 'V',
        path: '/ventas',
        action: () => navigate('/ventas'),
        section: 'Comercial',
        keywords: ['ventas', 'folios', 'historial'],
      },
      {
        id: 'quotes',
        label: 'Cotizaciones',
        description: 'Ver e imprimir cotizaciones vigentes',
        icon: <FileText className="h-4 w-4" />,
        path: '/cotizaciones',
        action: () => navigate('/cotizaciones'),
        section: 'Comercial',
        keywords: ['cotizaciones', 'presupuesto'],
      },
      {
        id: 'customers',
        label: 'Clientes',
        description: 'Directorio de clientes y líneas de crédito',
        icon: <Users className="h-4 w-4" />,
        shortcut: 'C',
        path: '/clientes',
        action: () => navigate('/clientes'),
        section: 'Comercial',
        keywords: ['clientes', 'credito', 'telefono'],
      },
      {
        id: 'products',
        label: 'Inventario y productos',
        description: 'Existencias, precios y ajustes de almacén',
        icon: <Package className="h-4 w-4" />,
        shortcut: 'P',
        path: '/productos',
        action: () => navigate('/productos'),
        section: 'Operaciones',
        keywords: ['productos', 'inventario', 'stock', 'bodega'],
      },
      {
        id: 'showroom-3d',
        label: 'Showroom & Inventario 3D',
        description: 'Modelos 3D con medidas, foto, comparador 3D y simulador',
        icon: <Box className="h-4 w-4" />,
        shortcut: '3',
        path: '/inventario-3d',
        action: () => navigate('/inventario-3d'),
        section: 'Operaciones',
        keywords: ['3d', 'medidas', 'showroom', 'comparador', 'simulador', 'foto'],
      },
      {
        id: 'purchases',
        label: 'Compras y proveedores',
        description: 'Pedidos a proveedor y recepción de mercancía',
        icon: <ClipboardList className="h-4 w-4" />,
        path: '/compras',
        action: () => navigate('/compras'),
        section: 'Operaciones',
        keywords: ['compras', 'proveedores', 'pedidos'],
      },
      {
        id: 'deliveries',
        label: 'Entregas y rutas',
        description: 'Programación de rutas y estado de reparto',
        icon: <Truck className="h-4 w-4" />,
        shortcut: 'D',
        path: '/entregas',
        action: () => navigate('/entregas'),
        section: 'Operaciones',
        keywords: ['entregas', 'ruta', 'repartidor'],
      },
      {
        id: 'collections',
        label: 'Cobranza',
        description: 'Avisos por capturar y cuentas atrasadas',
        icon: <DollarSign className="h-4 w-4" />,
        path: '/cobranza',
        action: () => navigate('/cobranza'),
        section: 'Finanzas',
        keywords: ['cobranza', 'abonos', 'atrasos', 'pagos'],
      },
      {
        id: 'cash',
        label: 'Caja de hoy',
        description: 'Ingresos, gastos y corte diario',
        icon: <Wallet className="h-4 w-4" />,
        path: '/caja',
        action: () => navigate('/caja'),
        section: 'Finanzas',
        keywords: ['caja', 'corte', 'gastos', 'efectivo'],
      },
      {
        id: 'reports',
        label: 'Reportes y rentabilidad',
        description: 'Tendencias, margen bruto y cartera vencida',
        icon: <BarChart3 className="h-4 w-4" />,
        path: '/reportes',
        action: () => navigate('/reportes'),
        section: 'Finanzas',
        keywords: ['reportes', 'margen', 'utilidad', 'graficas'],
      },
      {
        id: 'warranties',
        label: 'Garantías',
        description: 'Seguimiento de reclamaciones y servicio',
        icon: <Shield className="h-4 w-4" />,
        path: '/garantias',
        action: () => navigate('/garantias'),
        section: 'Postventa',
        keywords: ['garantias', 'reclamos', 'servicio'],
      },
      {
        id: 'users',
        label: 'Usuarios y puestos',
        description: 'Administrar cuentas, roles y comisiones',
        icon: <Settings className="h-4 w-4" />,
        path: '/usuarios',
        action: () => navigate('/usuarios'),
        section: 'Administración',
        keywords: ['usuarios', 'roles', 'permisos'],
      },
      {
        id: 'settings',
        label: 'Configuración del negocio',
        description: 'Datos de tienda, contratos y catálogo demo 3D',
        icon: <Sliders className="h-4 w-4" />,
        path: '/configuracion',
        action: () => navigate('/configuracion'),
        section: 'Administración',
        keywords: ['configuracion', 'negocio', 'contratos', 'demo'],
      },
      {
        id: 'theme-light',
        label: 'Cambiar a tema claro',
        icon: <Sun className="h-4 w-4" />,
        action: () => setTheme('light'),
        section: 'Apariencia',
        keywords: ['tema', 'claro', 'light'],
      },
      {
        id: 'theme-dark',
        label: 'Cambiar a tema oscuro',
        icon: <Moon className="h-4 w-4" />,
        action: () => setTheme('dark'),
        section: 'Apariencia',
        keywords: ['tema', 'oscuro', 'dark'],
      },
      {
        id: 'theme-system',
        label: 'Tema automático del sistema',
        icon: <Monitor className="h-4 w-4" />,
        action: () => setTheme('system'),
        section: 'Apariencia',
        keywords: ['tema', 'sistema', 'auto'],
      },
    ],
    [navigate, setTheme]
  );

  const filteredCommands = useMemo(() => {
    const available = commands.filter((cmd) => !cmd.path || canAccessPage(userRole, cmd.path));
    const q = query.trim().toLowerCase();
    if (!q) return available;

    return available.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        Boolean(cmd.description?.toLowerCase().includes(q)) ||
        Boolean(cmd.keywords?.some((k) => k.includes(q))) ||
        Boolean(cmd.shortcut?.toLowerCase() === q)
    );
  }, [commands, query, userRole]);

  const open = () => {
    onOpenChange(true);
    setQuery('');
    setSelectedIndex(0);
  };

  const close = () => {
    onOpenChange(false);
    setQuery('');
  };

  useKeyboardShortcut('k', open, { meta: true, preventDefault: true });
  useKeyboardShortcut('/', open, {
    preventDefault: (e: KeyboardEvent) =>
      !(
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ),
  });

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && listRef.current) {
      const selected = listRef.current.querySelector('[data-selected="true"]');
      selected?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, filteredCommands.length - 1)));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          filteredCommands[selectedIndex].action();
          close();
        }
        break;
      case 'Escape':
        e.preventDefault();
        close();
        break;
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1300] flex items-start justify-center pt-[12vh] px-4 bg-black/50 backdrop-blur-[2px] animate-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      role="presentation"
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden animate-in"
        role="dialog"
        aria-label="Paleta de comandos"
        aria-modal="true"
      >
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-3">
          <CommandIcon className="h-5 w-5 text-primary-700 dark:text-primary-400 flex-shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ir a módulo, nueva venta, cambiar tema..."
            className="flex-1 bg-transparent text-sm sm:text-base text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none"
            aria-label="Buscar comandos"
          />
          <kbd className="px-2 py-0.5 text-xs bg-neutral-100 dark:bg-neutral-800 rounded text-neutral-500 font-mono">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[55vh] overflow-y-auto scrollbar-thin p-2" role="listbox" aria-label="Comandos disponibles">
          {filteredCommands.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
              No hay coincidencias para &ldquo;{query}&rdquo;
            </div>
          ) : (
            groupCommands(filteredCommands).map(([section, items]) => (
              <div key={section} className="mb-2 last:mb-0">
                <h3 className="px-3 py-1.5 text-[11px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">
                  {section}
                </h3>
                {items.map((cmd) => {
                  const globalIndex = filteredCommands.indexOf(cmd);
                  const isSelected = globalIndex === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => {
                        cmd.action();
                        close();
                      }}
                      onMouseEnter={() => setSelectedIndex(globalIndex)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors',
                        isSelected
                          ? 'bg-primary-50 dark:bg-primary-900/25 text-primary-800 dark:text-primary-200'
                          : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      )}
                      role="option"
                      aria-selected={isSelected}
                      data-selected={isSelected}
                    >
                      <span
                        className={cn(
                          'flex-shrink-0 p-1.5 rounded-lg',
                          isSelected
                            ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400'
                        )}
                        aria-hidden="true"
                      >
                        {cmd.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{cmd.label}</p>
                        {cmd.description && <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">{cmd.description}</p>}
                      </div>
                      {cmd.shortcut && (
                        <kbd className="px-1.5 py-0.5 text-[11px] bg-neutral-100 dark:bg-neutral-800 rounded text-neutral-500 font-mono">
                          {cmd.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-900/80 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] text-neutral-500">
          <span>Usa ↑ ↓ para navegar · Enter para abrir</span>
          <span>⌘K o / para abrir</span>
        </div>
      </div>
    </div>,
    document.body
  );
}

function groupCommands(commands: CommandItem[]): [string, CommandItem[]][] {
  const groups = new Map<string, CommandItem[]>();
  commands.forEach((cmd) => {
    const section = cmd.section;
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section)!.push(cmd);
  });
  return Array.from(groups.entries());
}
