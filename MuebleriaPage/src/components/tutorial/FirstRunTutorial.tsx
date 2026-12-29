import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BadgeCheck, Banknote, BookOpenCheck, ChartNoAxesCombined, MapPinned, PackageCheck, Shield, Truck, Users, WalletCards } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button, Modal, toastHelpers } from '@components/ui';
import { useAuth } from '@lib/auth';
import { api, updateStoredUser } from '@lib/api';

type TutorialRole = 'admin' | 'vendedor' | 'repartidor';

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
  event?: 'click' | 'change' | 'input';
  safeClick?: boolean;
}

const ADMIN_STEPS: TutorialStep[] = [
  { title: 'Inicio y avisos', description: 'El inicio resume la operación y te mantiene al tanto de los cambios importantes.', points: ['Revisa ventas, saldos y entregas pendientes.', 'La campana avisa cuando se completa una entrega o se registra un pago.'], icon: ChartNoAxesCombined },
  { title: 'Ventas y cobranza', description: 'Consulta ventas de contado y crédito, sus pagos y el saldo de cada cliente.', points: ['Abre una venta para ver abonos y entregas.', 'En Cobranza puedes revisar pagos reportados desde domicilio.'], icon: WalletCards },
  { title: 'Entregas e inventario', description: 'Sigue cada pedido desde que se programa hasta que el cliente lo recibe.', points: ['Consulta rutas, firmas y evidencia de entrega.', 'Productos e Inventario muestran existencias, movimientos y compras.'], icon: PackageCheck },
  { title: 'Usuarios y reportes', description: 'Administra el acceso del equipo y revisa el desempeño general del negocio.', points: ['Crea cuentas de administrador, vendedor o repartidor.', 'Administradores también pueden registrar ventas.'], icon: Users },
];

const SELLER_STEPS: TutorialStep[] = [
  { title: 'Tu inicio de ventas', description: 'Usa el catálogo para armar pedidos y revisar las ventas registradas.', points: ['Busca muebles por clave o nombre.', 'El precio cambia entre contado y crédito.'], icon: Banknote },
  { title: 'Clientes y entregas', description: 'Cada operación queda ligada a un cliente y puede seguirse hasta su entrega.', points: ['Revisa los datos y condiciones del comprador.', 'En Entregas consulta el avance del pedido.'], icon: Truck },
  { title: 'Seguimiento', description: 'Ventas y avisos te ayudan a encontrar operaciones y cambios recientes.', points: ['Abre una venta para consultar sus productos y pagos.', 'Usa la campana para revisar alertas disponibles.'], icon: WalletCards },
];

const DRIVER_STEPS: TutorialStep[] = [
  { title: 'Tu inicio', description: 'Aquí encuentras las entregas asignadas y accesos rápidos a tus tareas.', points: ['Revisa el domicilio, el cliente y los muebles del pedido.', 'Mantén la app abierta para consultar cambios en tu lista.'], icon: Truck },
  { title: 'Ruta y confirmación', description: 'Abre la ubicación y actualiza el estado al avanzar con el pedido.', points: ['Usa En ruta para iniciar el recorrido.', 'Al entregar, indica quién recibió y guarda su firma.'], icon: MapPinned },
  { title: 'Cobros y evidencia', description: 'Registra si recibiste dinero en domicilio para que administración pueda conciliarlo.', points: ['Indica el monto y la forma de pago.', 'La oficina recibe el aviso y la entrega queda con su evidencia.'], icon: Banknote },
];

const SALES_GUIDE: GuidedStep[] = [
  { target: 'sale-product', control: 'Seleccionar producto', path: '/nueva-venta', title: 'Elige el mueble', description: 'Abre la lista de productos y selecciona un mueble. El precio y las existencias aparecen antes de agregarlo.', event: 'change' },
  { target: 'sale-add', control: 'Agregar', title: 'Agregar al pedido', description: 'Pulsa Agregar para sumar el mueble y la cantidad al pedido. Este paso solo modifica el borrador de práctica.' },
  { target: 'sale-customer', control: 'Cliente', title: 'Selecciona el cliente', description: 'Elige el comprador. El sistema usa su información para guardar la venta y revisar si tiene crédito autorizado.', event: 'change' },
  { target: 'sale-cash', control: 'Contado', title: 'Venta de contado', description: 'Pulsa Contado para cobrar el total en una sola exhibición y elegir el método de pago.' },
  { target: 'sale-method', control: 'Forma de pago', title: 'Método de pago', description: 'Selecciona efectivo, transferencia u otro método para registrar cómo se recibirá el dinero.', event: 'change' },
  { target: 'sale-credit', control: 'Crédito', title: 'Venta a crédito', description: 'Pulsa Crédito para mostrar enganche, número y frecuencia de pagos. El total se actualiza con el precio a crédito.' },
  { target: 'sale-frequency', control: 'Frecuencia', title: 'Plan de pagos', description: 'Elige cada cuándo pagará el cliente. El calendario de abajo muestra las fechas y montos estimados.', event: 'change' },
  { target: 'sale-register', control: 'Registrar venta', title: 'Registrar venta', description: 'Este botón valida cliente, productos y plan. Durante la guía la acción se detiene y no guarda una venta real.', safeClick: true },
  { target: 'sale-quote', control: 'Guardar como cotización', title: 'Guardar cotización', description: 'La cotización conserva productos y precios para revisarlos después sin crear una venta ni cobrar.', safeClick: true },
];

const PURCHASE_GUIDE: GuidedStep[] = [
  { target: 'supplier-new', control: 'Nuevo proveedor', path: '/compras', title: 'Registrar proveedor', description: 'Abre el formulario para guardar razón social, contacto, RFC y días de crédito. No guardaremos datos durante esta práctica.' },
  { target: 'supplier-save', control: 'Guardar proveedor', title: 'Guardar proveedor', description: 'Este botón registra el proveedor para poder usarlo en pedidos. La guía bloquea el guardado.', safeClick: true },
  { target: 'supplier-cancel', control: 'Cancelar', title: 'Cerrar el formulario', description: 'Pulsa Cancelar para salir sin crear un proveedor de prueba.' },
  { target: 'purchase-new', control: 'Nuevo pedido', title: 'Crear compra', description: 'Abre un pedido a proveedor. Después podrás agregar productos, cantidades, costos y fechas.' },
  { target: 'purchase-supplier', control: 'Proveedor', title: 'Asignar proveedor', description: 'Selecciona quién surtirá la compra. Sus días de crédito ayudan a calcular el vencimiento CPP.', event: 'change' },
  { target: 'purchase-product', control: 'Producto', title: 'Elegir producto', description: 'Selecciona el mueble que vas a comprar. Indica cantidad y costo unitario.', event: 'change' },
  { target: 'purchase-add', control: 'Agregar', title: 'Agregar al pedido', description: 'Agrega el producto al borrador y revisa el total antes de guardar.' },
  { target: 'purchase-save', control: 'Guardar pedido', title: 'Guardar pedido', description: 'Al guardar se crea la orden en CPP. Durante la guía no se enviará el pedido.', safeClick: true },
  { target: 'purchase-cancel', control: 'Cancelar', title: 'Cerrar el pedido', description: 'Pulsa Cancelar para salir sin registrar esta compra de práctica.' },
];

const ADMIN_GUIDE: GuidedStep[] = [
  { target: 'nav-home', control: 'Dashboard', path: '/inicio', title: 'Dashboard', description: 'Aquí puedes revisar ventas, saldos, inventario y entregas desde un solo lugar.' },
  { target: 'nav-new-sale', control: 'Nueva venta', path: '/nueva-venta', title: 'Nueva venta', description: 'Vamos a practicar el flujo para armar y registrar una venta.' },
  ...SALES_GUIDE,
  { target: 'nav-sales', control: 'Ventas', path: '/ventas', title: 'Ventas registradas', description: 'Busca folios, abre el detalle y revisa productos, abonos, saldo y entregas.' },
  { target: 'nav-collections', control: 'Cobranza', path: '/cobranza', title: 'Cobranza', description: 'Registra abonos y concilia pagos que el repartidor reportó en domicilio.' },
  { target: 'nav-products', control: 'Inventario', path: '/productos', title: 'Inventario', description: 'Consulta existencias, mínimos, movimientos y fichas de producto.' },
  { target: 'nav-purchases', control: 'Compras', path: '/compras', title: 'Compras y proveedores', description: 'Ahora revisaremos cómo registrar proveedor y pedido. El pedido de práctica no se guardará.' },
  ...PURCHASE_GUIDE,
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas', description: 'Asigna pedidos, actualiza su estado y revisa firmas y evidencia de recepción.' },
  { target: 'nav-users', control: 'Usuarios', path: '/usuarios', title: 'Usuarios', description: 'Crea cuentas de administrador, vendedor y repartidor, y activa o desactiva accesos.' },
  { target: 'alerts', control: 'Alertas', title: 'Notificaciones', description: 'Abre la campana para revisar avisos de entregas, pagos e inventario.' },
];

const SELLER_GUIDE: GuidedStep[] = [
  { target: 'nav-new-sale', control: 'Nueva venta', path: '/nueva-venta', title: 'Nueva venta', description: 'Vamos a practicar cómo preparar una operación y consultar sus precios.' },
  ...SALES_GUIDE,
  { target: 'nav-sales', control: 'Ventas', path: '/ventas', title: 'Ventas registradas', description: 'Busca folios y revisa el estado, los productos y los pagos de cada operación.' },
  { target: 'nav-customers', control: 'Clientes', path: '/clientes', title: 'Clientes', description: 'Busca compradores, consulta sus datos y revisa sus condiciones de crédito.' },
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas', description: 'Consulta el avance de los pedidos ligados a las ventas.' },
  { target: 'alerts', control: 'Alertas', title: 'Alertas', description: 'Abre la campana para ver avisos disponibles sobre el trabajo del día.' },
];

const DRIVER_GUIDE: GuidedStep[] = [
  { target: 'nav-deliveries', control: 'Entregas', path: '/entregas', title: 'Entregas asignadas', description: 'Revisa tus pedidos, abre la dirección y actualiza el estado de cada recorrido.' },
  { target: 'nav-products', control: 'Inventario', path: '/productos', title: 'Productos', description: 'Consulta existencias e información del mueble que vas a entregar.' },
  { target: 'alerts', control: 'Alertas', title: 'Avisos', description: 'Abre la campana para revisar cambios y avisos de operación disponibles.' },
];

interface FirstRunTutorialProps {
  previewRole?: TutorialRole | null;
  onPreviewClose?: () => void;
}

export function FirstRunTutorial({ previewRole, onPreviewClose }: FirstRunTutorialProps = {}) {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const highlightedTarget = useRef<HTMLElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [guided, setGuided] = useState(false);
  const [guidedStep, setGuidedStep] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [targetMissing, setTargetMissing] = useState(false);
  const role = (previewRole ?? user?.role ?? 'admin') as TutorialRole;
  const isDriver = role === 'repartidor';
  const isSeller = role === 'vendedor';
  const steps = isDriver ? DRIVER_STEPS : isSeller ? SELLER_STEPS : ADMIN_STEPS;
  const guidedSteps = isDriver ? DRIVER_GUIDE : isSeller ? SELLER_GUIDE : ADMIN_GUIDE;

  useEffect(() => {
    if (previewRole || user?.tutorial_pending) {
      setStep(0);
      setGuided(false);
      setOpen(true);
    } else {
      setOpen(false);
    }
  }, [previewRole, user?.id, user?.tutorial_pending]);

  const finish = async () => {
    if (finishing) return;
    setGuided(false);
    if (previewRole) {
      setOpen(false);
      onPreviewClose?.();
      return;
    }
    setFinishing(true);
    try {
      await api.post('/tutorial/complete', {});
      updateStoredUser({ tutorial_pending: false });
      await refreshUser();
      setOpen(false);
    } catch (error) {
      toastHelpers.error(error instanceof Error ? error.message : 'No se pudo guardar la guía');
      setFinishing(false);
    }
  };

  useEffect(() => {
    if (!guided) return;
    const active = guidedSteps[guidedStep];
    if (!active) {
      void finish();
      return;
    }
    if (active.path && location.pathname !== active.path) {
      navigate(active.path);
      return;
    }

    const timer = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(`[data-tour="${active.target}"]`);
      if (!target) {
        setTargetMissing(true);
        return;
      }
      if (active.event === 'change' && target instanceof HTMLSelectElement && target.options.length <= 1) {
        setTargetMissing(true);
        return;
      }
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
        transform: target.style.transform,
        zIndex: target.style.zIndex,
        position: target.style.position,
      };
      target.style.outline = '4px solid #ff8a58';
      target.style.outlineOffset = '5px';
      target.style.boxShadow = '0 0 0 9px rgba(228,91,43,.28), 0 10px 28px rgba(0,0,0,.34)';
      target.style.borderRadius = '12px';
      target.style.zIndex = '1201';
      target.style.position = 'relative';
      if (target.tagName === 'A' || target.tagName === 'BUTTON') {
        target.style.backgroundColor = '#d94a1b';
        target.style.color = '#ffffff';
        target.style.transform = 'scale(1.035)';
      }
      const pulse = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? null
        : target.animate(
            [
              { boxShadow: '0 0 0 5px rgba(228,91,43,.22), 0 8px 20px rgba(0,0,0,.28)' },
              { boxShadow: '0 0 0 11px rgba(228,91,43,.34), 0 12px 30px rgba(0,0,0,.35)' },
              { boxShadow: '0 0 0 5px rgba(228,91,43,.22), 0 8px 20px rgba(0,0,0,.28)' },
            ],
            { duration: 1050, iterations: Infinity },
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
        target.style.transform = previous.transform;
        target.style.zIndex = previous.zIndex;
        target.style.position = previous.position;
        highlightedTarget.current = null;
      };
      const handleInteraction = (event: Event) => {
        const clicked = event.target;
        if (!(clicked instanceof Node) || !target.contains(clicked)) return;
        if (interaction === 'change' && target instanceof HTMLSelectElement && !target.value) return;
        if (active.safeClick) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
        }
        restoreTarget();
        setGuidedStep((current) => current + 1);
      };
      target.addEventListener(interaction, handleInteraction, true);
      const cleanupHighlight = () => {
        target.removeEventListener(interaction, handleInteraction, true);
        if (highlightedTarget.current === target) restoreTarget();
      };
      cleanupRef.current = cleanupHighlight;
    }, 180);
    return () => {
      window.clearTimeout(timer);
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [guided, guidedStep, guidedSteps, location.pathname, navigate]);

  const active = steps[step] ?? steps[0]!;
  const Icon = active.icon;
  const activeGuided = guidedSteps[guidedStep];

  return (
    <>
      <Modal isOpen={open} onClose={() => void finish()} title={previewRole ? 'Guía de capacitación' : 'Guía rápida'} size="md">
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-700 dark:text-primary-300">
              {isDriver ? 'Recorrido del repartidor' : isSeller ? 'Recorrido del vendedor' : 'Recorrido del administrador'}
            </span>
            <span className="text-xs font-medium text-neutral-500">{step + 1} / {steps.length}</span>
          </div>
          <div className="rounded-2xl border border-primary-100 bg-primary-50/70 p-5 dark:border-primary-900/60 dark:bg-primary-950/30">
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-white text-primary-700 shadow-sm dark:bg-neutral-900 dark:text-primary-300"><Icon className="h-6 w-6" /></div>
            <h2 className="text-xl font-bold text-neutral-900 dark:text-neutral-50">{active.title}</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600 dark:text-neutral-300">{active.description}</p>
            <ul className="mt-4 space-y-2">
              {active.points.map((point) => <li key={point} className="flex gap-2 text-sm text-neutral-700 dark:text-neutral-200"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-DEFAULT" /><span>{point}</span></li>)}
            </ul>
          </div>
          <div className="flex gap-1.5" aria-label={`Paso ${step + 1} de ${steps.length}`}>
            {steps.map((item, index) => <span key={item.title} className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-primary-600' : 'bg-neutral-200 dark:bg-neutral-700'}`} />)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <Button type="button" variant="ghost" onClick={() => void finish()} loading={finishing}>Omitir guía</Button>
            <div className="flex flex-wrap justify-end gap-2">
              {!previewRole && (
                <Button type="button" variant="secondary" leftIcon={<BookOpenCheck className="h-4 w-4" />} onClick={() => { setGuidedStep(0); setOpen(false); setGuided(true); }}>
                  Guía completa interactiva
                </Button>
              )}
              {step > 0 && <Button type="button" variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => setStep((value) => value - 1)}>Atrás</Button>}
              {step < steps.length - 1
                ? <Button type="button" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => setStep((value) => value + 1)}>Siguiente</Button>
                : <Button type="button" leftIcon={<Shield className="h-4 w-4" />} onClick={() => void finish()} loading={finishing}>Comenzar</Button>}
            </div>
          </div>
        </div>
      </Modal>

      {guided && activeGuided && (
        <section className="pointer-events-none fixed bottom-4 right-4 z-[120] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-primary-300 bg-white p-4 shadow-2xl dark:border-primary-800 dark:bg-neutral-900" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary-700 dark:text-primary-300">Guía completa · {guidedStep + 1}/{guidedSteps.length}</span>
            <button type="button" onClick={() => void finish()} className="pointer-events-auto text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-white">Salir</button>
          </div>
          <h2 className="mt-2 text-base font-bold text-neutral-900 dark:text-neutral-50">{activeGuided.title}</h2>
          <p className="mt-1 text-sm leading-5 text-neutral-600 dark:text-neutral-300">{activeGuided.description}</p>
          <p className="mt-3 rounded-lg bg-primary-50 px-3 py-2 text-xs font-semibold text-primary-800 dark:bg-primary-950/50 dark:text-primary-200">
            {targetMissing ? 'No aparece este control para tu cuenta. Puedes saltarlo para continuar.' : `Pulsa “${activeGuided.control}” resaltado para continuar.`}
          </p>
          {targetMissing && <Button type="button" size="sm" className="pointer-events-auto mt-3" onClick={() => { setTargetMissing(false); setGuidedStep((current) => current + 1); }}>Saltar control</Button>}
        </section>
      )}
    </>
  );
}
