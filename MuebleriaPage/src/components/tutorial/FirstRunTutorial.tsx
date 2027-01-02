import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Banknote,
  BookOpenCheck,
  ChartNoAxesCombined,
  CheckCircle2,
  Crosshair,
  FlaskConical,
  ListChecks,
  MapPinned,
  PackageCheck,
  Shield,
  Sparkles,
  Trash2,
  Truck,
  Users,
  WalletCards,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button, Modal, toastHelpers } from '@components/ui';
import { useAuth } from '@lib/auth';
import { getDefaultRouteForRole } from '@lib/auth/permissions';
import { api, getApiBaseUrl, getToken, updateStoredUser } from '@lib/api';
import {
  clearTutorialSession,
  getTutorialSession,
  storeTutorialSession,
  type TutorialSession,
} from '@lib/tutorialSession';
import type { Role } from '@lib/utils/constants';

type TutorialRole = 'admin' | 'vendedor' | 'repartidor' | 'cobrador' | 'bodega';

interface TutorialStep {
  title: string;
  description: string;
  points: string[];
  icon: LucideIcon;
}

interface GuidedStep {
  target: string;
  control: string;
  path?: string;
  title: string;
  description: string;
  tip?: string;
  event?: 'click' | 'change' | 'input';
  waitForEvent?: boolean;
}

const ADMIN_STEPS: TutorialStep[] = [
  {
    title: 'Inicio y avisos',
    description: 'El panel resume ventas del día, cartera por cobrar, CPP y entregas activas en tiempo real.',
    points: ['Revisa KPIs financieros y vendedores del mes.', 'La campana notifica entregas confirmadas y abonos recibidos.'],
    icon: ChartNoAxesCombined,
  },
  {
    title: 'Ventas y crédito',
    description: 'Registra operaciones de contado o crédito con cálculo automático de mensualidades, pagarés y cotizaciones.',
    points: ['Cada venta a crédito genera calendario de pagos.', 'En Cobranza se concilian pagos reportados en domicilio.'],
    icon: WalletCards,
  },
  {
    title: 'Showroom 3D, IA e Inventario',
    description: 'Visualiza muebles en 3D con medidas, almacén interactivo y reconstrucción 3D desde fotos reales.',
    points: ['En Estudio IA 3D sube fotos para modelar muebles completos.', 'En Compras administra proveedores y órdenes CPP.'],
    icon: PackageCheck,
  },
  {
    title: 'Práctica aislada sin riesgo',
    description: 'Si inicias la Guía completa, crearemos un Cliente de Prueba temporal y al salir borraremos todo automáticamente.',
    points: ['Los formularios prellenan solo los campos mínimos.', 'Al terminar o salir todo vuelve exactamente a la normalidad.'],
    icon: Users,
  },
];

const SELLER_STEPS: TutorialStep[] = [
  {
    title: 'Tu inicio de ventas',
    description: 'Arma pedidos rápidos desde catálogo con precios separados de contado y crédito.',
    points: ['Genera cotizaciones o registra ventas en minutos.', 'Consulta disponibilidad real (stock menos apartados).'],
    icon: Banknote,
  },
  {
    title: 'Clientes y entregas',
    description: 'Consulta el historial 360° de tus clientes, su límite de crédito y el avance de sus entregas.',
    points: ['Usa Nueva venta para cotizar o vender.', 'La guía completa crea un Cliente de Prueba temporal y lo borra al salir.'],
    icon: Truck,
  },
  {
    title: 'Seguimiento e IA 3D',
    description: 'Muestra muebles en 3D a escala real, comparte fichas por WhatsApp y sigue tus avisos.',
    points: ['Abre Showroom & 3D o Estudio IA 3D.', 'Cada paso de práctica limpia sus datos al finalizar.'],
    icon: WalletCards,
  },
];

const DRIVER_STEPS: TutorialStep[] = [
  {
    title: 'Tus entregas asignadas',
    description: 'Consulta rutas, paradas, teléfonos y direcciones con acceso directo al mapa.',
    points: ['Revisa el domicilio, cliente y muebles del pedido.', 'Usa En ruta antes de salir a entregar.'],
    icon: Truck,
  },
  {
    title: 'Firma y cobro en domicilio',
    description: 'Al entregar, captura quién recibe, firma digital y reporta si recibiste pago.',
    points: ['Guarda ubicación exacta desde mapa o GPS.', 'La oficina recibe notificación instantánea.'],
    icon: MapPinned,
  },
];

const COLLECTOR_STEPS: TutorialStep[] = [
  {
    title: 'Cobranza y conciliación',
    description: 'Revisa cuentas vencidas y captura pagos reportados por los repartidores sin duplicar cargos.',
    points: ['Envía recordatorios por WhatsApp en 1 clic.', 'Aplica abonos parciales o liquidaciones totales.'],
    icon: WalletCards,
  },
];

const WAREHOUSE_STEPS: TutorialStep[] = [
  {
    title: 'Inventario, compras y entregas',
    description: 'Controla existencias, ajusta entradas/salidas, recibe compras a proveedor y programa rutas.',
    points: ['Al recibir una compra, el stock aumenta en automático.', 'Consulta garantías abiertas y movimientos históricos.'],
    icon: PackageCheck,
  },
];

const SALES_GUIDE: GuidedStep[] = [
  {
    target: 'sale-product',
    control: 'Seleccionar producto',
    path: '/nueva-venta',
    title: '1. Elige un mueble del catálogo',
    description: 'Selecciona cualquier mueble disponible para ver su precio de contado, crédito y descuento autorizado.',
    tip: 'Ya preseleccionamos un mueble para agilizar la práctica.',
    event: 'change',
  },
  {
    target: 'sale-add',
    control: 'Agregar',
    path: '/nueva-venta',
    title: '2. Agregar al pedido',
    description: 'Pulsa Agregar para sumar el mueble al carrito de práctica.',
  },
  {
    target: 'sale-customer',
    control: 'Cliente',
    path: '/nueva-venta',
    title: '3. Verifica al Cliente de Prueba',
    description: 'El Cliente de Prueba está seleccionado y preautorizado. Al terminar se borrarán todos sus registros.',
    event: 'change',
  },
  {
    target: 'sale-cash',
    control: 'Contado',
    path: '/nueva-venta',
    title: '4. Modalidad Contado vs Crédito',
    description: 'Cambia entre Contado y Crédito para revisar cómo el sistema calcula el descuento o calendario de abonos.',
  },
  {
    target: 'sale-quote',
    control: 'Guardar como cotización',
    path: '/nueva-venta',
    title: '5. Guardar cotización de práctica',
    description: 'Guarda una cotización ligada únicamente al Cliente de Prueba (se eliminará automáticamente al terminar).',
    waitForEvent: true,
  },
];

const PURCHASE_GUIDE: GuidedStep[] = [
  {
    target: 'supplier-new',
    control: 'Nuevo proveedor',
    path: '/compras',
    title: 'Registrar proveedor de prueba',
    description: 'Abre el formulario. Se rellenará automáticamente solo el nombre obligatorio para continuar rápido.',
  },
  {
    target: 'supplier-save',
    control: 'Guardar proveedor',
    path: '/compras',
    title: 'Guardar proveedor temporal',
    description: 'Guarda el proveedor de prueba; también se eliminará automáticamente al finalizar la guía.',
    waitForEvent: true,
  },
  {
    target: 'purchase-new',
    control: 'Nuevo pedido',
    path: '/compras',
    title: 'Crear pedido de prueba',
    description: 'Abre el pedido. Ya viene preseleccionado el proveedor y un producto listo para ordenar.',
  },
  {
    target: 'purchase-save',
    control: 'Guardar pedido',
    path: '/compras',
    title: 'Registrar orden de prueba',
    description: 'Guarda este pedido en la sesión de práctica para comprobar el flujo completo CPP.',
    waitForEvent: true,
  },
];

const ADMIN_GUIDE: GuidedStep[] = [
  { target: 'nav-home', control: 'Dashboard', path: '/inicio', title: 'Panel principal y KPIs', description: 'Monitorea ventas del día, cartera por cobrar, cuentas por pagar (CPP) y entregas abiertas.' },
  { target: 'nav-customers', control: 'Clientes', path: '/clientes', title: 'Directorio de clientes', description: 'Vamos a Clientes para practicar un alta temporal usando solo los campos mínimos.' },
  { target: 'customer-new', control: 'Nuevo cliente', path: '/clientes', title: 'Crear cliente de prueba', description: 'Abre el formulario. Se rellenarán automáticamente nombre y teléfono requeridos.' },
  { target: 'customer-save', control: 'Guardar datos', path: '/clientes', title: 'Guardar cliente temporal', description: 'Guarda este cliente temporal; al terminar la guía se borrará automáticamente.', waitForEvent: true },
  { target: 'nav-new-sale', control: 'Nueva venta', path: '/nueva-venta', title: 'Punto de venta y cotizaciones', description: 'Probaremos el flujo completo de cotización con el Cliente de Prueba.' },
  ...SALES_GUIDE,
  { target: 'nav-sales', control: 'Ventas', path: '/ventas', title: 'Folios, recibos y pagarés', description: 'Consulta folios registrados, abonos y genera PDFs originales con tu logotipo.' },
  { target: 'nav-products', control: 'Inventario', path: '/productos', title: 'Inventario y stock', description: 'Revisa existencias físicas, apartados, etiquetas de precios y movimientos.' },
  { target: 'nav-showroom-3d', control: 'Showroom & 3D', path: '/inventario-3d', title: 'Showroom y Comparador 3D', description: 'Inspecciona muebles en 3D con medidas reales, compara 2 modelos lado a lado y simula habitaciones.' },
  { target: 'nav-ai-studio', control: 'Estudio IA 3D', path: '/estudio-ia', title: 'Foto a Modelo 3D + IA', description: 'Sube una foto para generar modelos 3D completos y textos comerciales para WhatsApp.' },
  { target: 'nav-purchases', control: 'Compras', path: '/compras', title: 'Proveedores y CPP', description: 'Probemos crear un proveedor y orden temporal en Cuentas por Pagar.' },
  ...PURCHASE_GUIDE,
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas, rutas y rastreo GPS', description: 'Asigna choferes, consulta rutas optimizadas, firmas de recibido y rastreo en vivo.' },
  { target: 'nav-cash', control: 'Caja', path: '/caja', title: 'Corte de caja y bitácora', description: 'Realiza cortes diarios por efectivo, tarjeta y transferencia con doble confirmación.' },
  { target: 'alerts', control: 'Alertas', title: 'Campana de avisos', description: 'Abre la campana para consultar alertas de entregas, abonos y stock bajo.' },
];

const SELLER_GUIDE: GuidedStep[] = [
  { target: 'nav-customers', control: 'Clientes', path: '/clientes', title: 'Clientes', description: 'Consulta compradores y líneas de crédito. Probaremos un alta rápida temporal.' },
  { target: 'customer-new', control: 'Nuevo cliente', path: '/clientes', title: 'Nuevo cliente de prueba', description: 'Abre el formulario; se rellenan únicamente los campos obligatorios.' },
  { target: 'customer-save', control: 'Guardar datos', path: '/clientes', title: 'Guardar cliente temporal', description: 'Guarda el cliente temporal (se borrará automáticamente al finalizar).', waitForEvent: true },
  { target: 'nav-new-sale', control: 'Nueva venta', path: '/nueva-venta', title: 'Nueva venta', description: 'Vamos al punto de venta para armar una operación de práctica.' },
  ...SALES_GUIDE,
  { target: 'nav-sales', control: 'Ventas', path: '/ventas', title: 'Ventas registradas', description: 'Consulta folios, abonos, saldo y documentos imprimibles.' },
  { target: 'nav-showroom-3d', control: 'Showroom & 3D', path: '/inventario-3d', title: 'Showroom & Comparador 3D', description: 'Muestra muebles en 3D con medidas, compara modelos y prueba acabados con tu cliente.' },
  { target: 'nav-ai-studio', control: 'Estudio IA 3D', path: '/estudio-ia', title: 'Estudio IA 3D', description: 'Convierte fotos en fichas 3D y mensajes listos para enviar por WhatsApp.' },
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas', description: 'Sigue el estado de entrega de tus ventas.' },
  { target: 'alerts', control: 'Alertas', title: 'Avisos', description: 'Abre la campana para revisar alertas del día.' },
];

const DRIVER_GUIDE: GuidedStep[] = [
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas y rutas asignadas', description: 'Revisa pedidos, direcciones, teléfonos y confirma entregas con firma digital.' },
  { target: 'nav-products', control: 'Inventario', path: '/productos', title: 'Productos y medidas', description: 'Consulta dimensiones y categoría de los muebles antes de cargar la unidad.' },
  { target: 'alerts', control: 'Alertas', title: 'Avisos del día', description: 'Abre la campana para consultar alertas de entregas pendientes.' },
];

const COLLECTOR_GUIDE: GuidedStep[] = [
  { target: 'nav-collections', control: 'Cobranza', path: '/cobranza', title: 'Cobranza y pagos reportados', description: 'Concilia abonos reportados en domicilio y da seguimiento a cuentas vencidas.' },
  { target: 'nav-sales', control: 'Ventas', path: '/ventas', title: 'Ventas y recibos', description: 'Abre cualquier folio para registrar abonos, ver saldo o enviar WhatsApp.' },
  { target: 'alerts', control: 'Alertas', title: 'Avisos', description: 'Revisa la campana para pagos pendientes de captura.' },
];

const WAREHOUSE_GUIDE: GuidedStep[] = [
  { target: 'nav-products', control: 'Inventario', path: '/productos', title: 'Catálogo e inventario', description: 'Ajusta existencias y verifica mínimos de stock.' },
  { target: 'nav-purchases', control: 'Compras', path: '/compras', title: 'Compras a proveedor', description: 'Recibe órdenes pedidas para sumar piezas automáticamente.' },
  ...PURCHASE_GUIDE,
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas', description: 'Programa entregas y revisa evidencia firmada.' },
];

export function FirstRunTutorial() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const highlightedTarget = useRef<HTMLElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [guided, setGuided] = useState(false);
  const [guidedStep, setGuidedStep] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [startingSandbox, setStartingSandbox] = useState(false);
  const [sandboxSession, setSandboxSession] = useState<TutorialSession | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [retargetTick, setRetargetTick] = useState(0);

  const role = (user?.role ?? 'admin') as TutorialRole;
  const steps =
    role === 'repartidor'
      ? DRIVER_STEPS
      : role === 'vendedor'
        ? SELLER_STEPS
        : role === 'cobrador'
          ? COLLECTOR_STEPS
          : role === 'bodega'
            ? WAREHOUSE_STEPS
            : ADMIN_STEPS;

  const guidedSteps =
    role === 'repartidor'
      ? DRIVER_GUIDE
      : role === 'vendedor'
        ? SELLER_GUIDE
        : role === 'cobrador'
          ? COLLECTOR_GUIDE
          : role === 'bodega'
            ? WAREHOUSE_GUIDE
            : ADMIN_GUIDE;

  // Auto-open ONLY when user.tutorial_pending === true (new user first login)
  useEffect(() => {
    if (user?.tutorial_pending === true) {
      setStep(0);
      setGuided(false);
      setOpen(true);
    } else {
      setOpen(false);
    }
  }, [user?.id, user?.tutorial_pending]);

  // Allow manual reopen from topbar user menu
  useEffect(() => {
    const onManualOpen = () => {
      setStep(0);
      setGuided(false);
      setOpen(true);
    };
    const onAdvance = () => {
      setGuided((isGuided) => {
        if (isGuided) setGuidedStep((cur) => cur + 1);
        return isGuided;
      });
    };
    window.addEventListener('nova:open-guide', onManualOpen);
    window.addEventListener('nova:tour-advance', onAdvance);
    return () => {
      window.removeEventListener('nova:open-guide', onManualOpen);
      window.removeEventListener('nova:tour-advance', onAdvance);
    };
  }, []);

  const cleanupSandbox = useCallback(async () => {
    if (!user?.id) return;
    const active = sandboxSession ?? getTutorialSession(user.id);
    if (!active) return;
    try {
      await api.post('/tutorial/session/cleanup', { session_id: active.id });
    } catch {
      // Ignore cleanup errors if already expired/removed
    } finally {
      clearTutorialSession(user.id);
      setSandboxSession(null);
      await queryClient.invalidateQueries();
    }
  }, [user?.id, sandboxSession, queryClient]);

  // Limpia sesión huérfana tras recarga o cierre inesperado de pestaña/ventana
  useEffect(() => {
    if (!user?.id || guided || open) return;
    const orphan = getTutorialSession(user.id);
    if (orphan) {
      void cleanupSandbox();
    }
  }, [user?.id, guided, open, cleanupSandbox]);

  useEffect(() => {
    if (!sandboxSession?.id) return;
    const onPageHide = () => {
      const token = getToken();
      if (!token) return;
      let deviceCode: string | null = null;
      try {
        deviceCode = localStorage.getItem('nova:device_code');
      } catch {
        deviceCode = null;
      }
      void fetch(`${getApiBaseUrl()}/api/tutorial/session/cleanup`, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-License-Slot': 'web',
          ...(deviceCode ? { 'X-Device-Code': deviceCode } : {}),
        },
        body: JSON.stringify({ session_id: sandboxSession.id }),
      }).catch(() => undefined);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [sandboxSession?.id]);

  const finish = useCallback(
    async (wasGuided = false) => {
      if (finishing) return;
      setFinishing(true);
      setGuided(false);
      cleanupRef.current?.();
      cleanupRef.current = null;
      try {
        await cleanupSandbox();
        if (user?.tutorial_pending) {
          await api.post('/tutorial/complete', {});
          updateStoredUser({ tutorial_pending: false });
          await refreshUser();
        }
        setOpen(false);
        if (wasGuided && user?.role) {
          navigate(getDefaultRouteForRole(user.role as Role), { replace: true });
          toastHelpers.success('Guía finalizada y datos de prueba eliminados. Todo volvió a la normalidad.');
        }
      } catch (error) {
        toastHelpers.error(error instanceof Error ? error.message : 'No se pudo finalizar la guía');
      } finally {
        setFinishing(false);
      }
    },
    [finishing, cleanupSandbox, user?.tutorial_pending, user?.role, refreshUser, navigate]
  );

  const startInteractiveGuide = async () => {
    if (!user?.id || startingSandbox) return;
    setStartingSandbox(true);
    try {
      const session = await api.post<TutorialSession>('/tutorial/session/start', {});
      storeTutorialSession(user.id, session);
      setSandboxSession(session);
      await queryClient.invalidateQueries();
      setGuidedStep(0);
      setOpen(false);
      setGuided(true);
      toastHelpers.info(`Modo práctica activo con "${session.customer_name}". Al terminar se limpiará todo.`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo iniciar la sesión de práctica');
    } finally {
      setStartingSandbox(false);
    }
  };

  // Highlight & listen for interactive step completion reliably via MutationObserver + polling
  useEffect(() => {
    if (!guided) return;
    const active = guidedSteps[guidedStep];
    if (!active) {
      void finish(true);
      return;
    }
    if (active.path && location.pathname !== active.path) {
      navigate(active.path);
      return;
    }

    let attached = false;
    let attempts = 0;

    const tryAttach = () => {
      if (attached) return;
      const target = document.querySelector<HTMLElement>(`[data-tour="${active.target}"]`);
      if (!target) {
        attempts += 1;
        if (attempts > 20) setTargetMissing(true);
        return;
      }
      if (active.event === 'change' && target instanceof HTMLSelectElement && target.options.length <= 1) {
        attempts += 1;
        if (attempts > 25) setTargetMissing(true);
        return;
      }

      attached = true;
      setTargetMissing(false);
      if (window.innerWidth < 1024) {
        const bounds = target.getBoundingClientRect();
        if (bounds.right <= 0 || bounds.left >= window.innerWidth) {
          document.querySelector<HTMLButtonElement>('[data-tour="menu-toggle"]')?.click();
        }
      }
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });

      const previous = {
        outline: target.style.outline,
        outlineOffset: target.style.outlineOffset,
        boxShadow: target.style.boxShadow,
        borderRadius: target.style.borderRadius,
        backgroundColor: target.style.backgroundColor,
        color: target.style.color,
        zIndex: target.style.zIndex,
        position: target.style.position,
      };
      target.style.outline = '3px solid #ea580c';
      target.style.outlineOffset = '4px';
      target.style.boxShadow = '0 0 0 8px rgba(234,88,12,.26), 0 10px 24px rgba(0,0,0,.28)';
      target.style.borderRadius = target.style.borderRadius || '12px';
      target.style.zIndex = '1245';
      if (!target.style.position) target.style.position = 'relative';

      const pulse = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? null
        : target.animate(
            [
              { boxShadow: '0 0 0 4px rgba(234,88,12,.22), 0 8px 18px rgba(0,0,0,.24)' },
              { boxShadow: '0 0 0 10px rgba(234,88,12,.38), 0 12px 26px rgba(0,0,0,.32)' },
              { boxShadow: '0 0 0 4px rgba(234,88,12,.22), 0 8px 18px rgba(0,0,0,.24)' },
            ],
            { duration: 1050, iterations: Infinity }
          );

      highlightedTarget.current = target;
      const interaction = active.event ?? 'click';

      const restoreTarget = () => {
        pulse?.cancel();
        target.style.outline = previous.outline;
        target.style.outlineOffset = previous.outlineOffset;
        target.style.boxShadow = previous.boxShadow;
        target.style.borderRadius = previous.borderRadius;
        target.style.backgroundColor = previous.backgroundColor;
        target.style.color = previous.color;
        target.style.zIndex = previous.zIndex;
        target.style.position = previous.position;
        highlightedTarget.current = null;
      };

      const handleInteraction = (event: Event) => {
        const clicked = event.target;
        if (!(clicked instanceof Node) || !target.contains(clicked)) return;
        if (interaction === 'change' && target instanceof HTMLSelectElement && !target.value) return;
        restoreTarget();
        if (active.waitForEvent) {
          // Espera a que la mutación o guardado termine con éxito (nova:tour-advance)
          return;
        }
        window.setTimeout(() => {
          setGuidedStep((cur) => (cur === guidedStep ? cur + 1 : cur));
        }, 120);
      };

      target.addEventListener(interaction, handleInteraction, true);
      cleanupRef.current = () => {
        target.removeEventListener(interaction, handleInteraction, true);
        if (highlightedTarget.current === target) restoreTarget();
      };
    };

    tryAttach();
    const interval = window.setInterval(tryAttach, 140);
    const observer = new MutationObserver(tryAttach);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearInterval(interval);
      observer.disconnect();
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [guided, guidedStep, guidedSteps, location.pathname, navigate, finish, retargetTick]);

  const active = steps[step] ?? steps[0]!;
  const Icon = active.icon;
  const activeGuided = guidedSteps[guidedStep];

  return (
    <>
      <Modal isOpen={open} onClose={() => void finish(false)} title="Guía rápida · Nova Furniture" size="md">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-800 dark:bg-primary-950/60 dark:text-primary-200">
              <Sparkles className="h-3.5 w-3.5" />
              {role === 'repartidor'
                ? 'Recorrido Repartidor'
                : role === 'vendedor'
                  ? 'Recorrido Vendedor'
                  : role === 'cobrador'
                    ? 'Recorrido Cobranza'
                    : role === 'bodega'
                      ? 'Recorrido Bodega'
                      : 'Recorrido Administrador'}
            </span>
            <span className="text-xs font-semibold text-neutral-500 tabular-nums">
              {step + 1} / {steps.length}
            </span>
          </div>

          <div className="rounded-2xl border border-primary-200/80 bg-gradient-to-br from-primary-50/80 via-white to-amber-50/40 p-5 dark:border-primary-900/60 dark:from-primary-950/40 dark:via-neutral-900 dark:to-neutral-900">
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-primary-700 text-white shadow-md shadow-primary-700/20">
              <Icon className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">{active.title}</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600 dark:text-neutral-300">{active.description}</p>
            <ul className="mt-4 space-y-2">
              {active.points.map((point) => (
                <li key={point} className="flex gap-2 text-sm text-neutral-700 dark:text-neutral-200">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-DEFAULT" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex gap-1.5" aria-label={`Paso ${step + 1} de ${steps.length}`}>
            {steps.map((item, index) => (
              <span
                key={item.title}
                className={`h-1.5 flex-1 rounded-full transition-colors ${index <= step ? 'bg-primary-600' : 'bg-neutral-200 dark:bg-neutral-700'}`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <Button type="button" variant="ghost" onClick={() => void finish(false)} loading={finishing}>
              Omitir guía
            </Button>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                leftIcon={<BookOpenCheck className="h-4 w-4" />}
                loading={startingSandbox}
                onClick={() => void startInteractiveGuide()}
              >
                Guía completa interactiva
              </Button>
              {step > 0 && (
                <Button type="button" variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => setStep((v) => v - 1)}>
                  Atrás
                </Button>
              )}
              {step < steps.length - 1 ? (
                <Button type="button" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => setStep((v) => v + 1)}>
                  Siguiente
                </Button>
              ) : (
                <Button type="button" leftIcon={<Shield className="h-4 w-4" />} onClick={() => void finish(false)} loading={finishing}>
                  Comenzar
                </Button>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {guided && activeGuided && (
        <>
          <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-[1240] flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50/95 px-4 py-1.5 text-xs font-semibold text-emerald-900 shadow-lg backdrop-blur dark:border-emerald-700 dark:bg-emerald-950/90 dark:text-emerald-100">
            <FlaskConical className="h-3.5 w-3.5 shrink-0" />
            <span>
              Modo Práctica · {sandboxSession?.customer_name ?? 'Cliente de Prueba'} · Todo se borrará al salir
            </span>
          </div>

          <section
            className="pointer-events-auto fixed bottom-4 right-4 z-[1250] w-[min(26rem,calc(100vw-2rem))] rounded-2xl border-2 border-primary-400 bg-white p-4 shadow-2xl dark:border-primary-700 dark:bg-neutral-900"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary-700 dark:text-primary-300">
                Guía completa · {guidedStep + 1} / {guidedSteps.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowChecklist((v) => !v)}
                  title="Ver temario de capacitación"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                >
                  <ListChecks className="h-3.5 w-3.5" /> Temario
                </button>
                <button
                  type="button"
                  onClick={() => void finish(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-error-DEFAULT hover:bg-error-bg/60 dark:hover:bg-error-bgDark/40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Salir y limpiar
                </button>
              </div>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <div
                className="h-full rounded-full bg-primary-600 transition-all duration-300"
                style={{ width: `${Math.round(((guidedStep + 1) / guidedSteps.length) * 100)}%` }}
              />
            </div>
            <h2 className="mt-2.5 text-base font-bold text-neutral-900 dark:text-neutral-50">{activeGuided.title}</h2>
            <p className="mt-1 text-sm leading-5 text-neutral-600 dark:text-neutral-300">{activeGuided.description}</p>
            {activeGuided.tip && (
              <p className="mt-1.5 text-xs italic text-emerald-700 dark:text-emerald-300">
                Tip: {activeGuided.tip}
              </p>
            )}
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-primary-50 px-3 py-2 text-xs font-semibold text-primary-900 dark:bg-primary-950/50 dark:text-primary-200">
              <span className="flex-1">
                {targetMissing
                  ? `Control “${activeGuided.control}” no visible ahora; pulsa Siguiente para continuar.`
                  : activeGuided.waitForEvent
                    ? `Haz clic en “${activeGuided.control}” para guardar y avanzar automáticamente.`
                    : `Interactúa con “${activeGuided.control}” resaltado en naranja.`}
              </span>
              <button
                type="button"
                onClick={() => setRetargetTick((k) => k + 1)}
                title="Volver a enfocar elemento"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-bold text-primary-700 hover:bg-primary-100 dark:text-primary-200 dark:hover:bg-primary-900/60"
              >
                <Crosshair className="h-3.5 w-3.5" /> Enfocar
              </button>
            </div>
            {showChecklist && (
              <div className="mt-3 max-h-44 overflow-y-auto rounded-xl border border-neutral-200 bg-neutral-50/90 p-2 dark:border-neutral-800 dark:bg-neutral-950/60">
                <p className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  Módulos de práctica
                </p>
                <div className="space-y-1">
                  {guidedSteps.map((item, idx) => {
                    const done = idx < guidedStep;
                    const current = idx === guidedStep;
                    return (
                      <button
                        key={`${item.target}-${idx}`}
                        type="button"
                        onClick={() => {
                          setTargetMissing(false);
                          setGuidedStep(idx);
                        }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors ${
                          current
                            ? 'bg-primary-100 font-bold text-primary-900 dark:bg-primary-950/70 dark:text-primary-100'
                            : done
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-neutral-600 hover:bg-neutral-200/60 dark:text-neutral-400 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${done ? 'opacity-100' : 'opacity-25'}`} />
                        <span className="truncate">{idx + 1}. {item.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="mt-3 flex items-center justify-between gap-2">
              {guidedStep > 0 ? (
                <Button type="button" size="xs" variant="ghost" onClick={() => setGuidedStep((c) => Math.max(0, c - 1))}>
                  Anterior
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    setTargetMissing(false);
                    setGuidedStep((c) => c + 1);
                  }}
                >
                  {guidedStep + 1 >= guidedSteps.length ? 'Terminar' : 'Siguiente paso'}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  loading={finishing}
                  onClick={() => void finish(true)}
                >
                  Finalizar y limpiar
                </Button>
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}
