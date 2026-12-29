import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BadgeCheck, Banknote, ChartNoAxesCombined, MapPinned, PackageCheck, Shield, Truck, Users, WalletCards } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button, Modal, toastHelpers } from '@components/ui';
import { useAuth } from '@lib/auth';
import { api, updateStoredUser } from '@lib/api';

interface TutorialStep {
  title: string;
  description: string;
  points: string[];
  icon: LucideIcon;
}

const ADMIN_STEPS: TutorialStep[] = [
  {
    title: 'Inicio y avisos',
    description: 'El inicio resume la operación y te mantiene al tanto de los cambios importantes.',
    points: ['Revisa ventas, saldos y entregas pendientes.', 'La campana avisa cuando se completa una entrega o se registra un pago.'],
    icon: ChartNoAxesCombined,
  },
  {
    title: 'Ventas y cobranza',
    description: 'Consulta ventas de contado y crédito, sus pagos y el saldo de cada cliente.',
    points: ['Abre una venta para ver abonos y entregas.', 'En Cobranza puedes revisar pagos reportados desde domicilio.'],
    icon: WalletCards,
  },
  {
    title: 'Entregas e inventario',
    description: 'Sigue cada pedido desde que se programa hasta que el cliente lo recibe.',
    points: ['Consulta rutas, firmas y evidencia de entrega.', 'Productos e Inventario muestran existencias, movimientos y compras.'],
    icon: PackageCheck,
  },
  {
    title: 'Usuarios y reportes',
    description: 'Administra el acceso del equipo y revisa el desempeño general del negocio.',
    points: ['Las cuentas nuevas pueden ser administrador o repartidor.', 'Reportes y el asistente ayudan a consultar la actividad del negocio.'],
    icon: Users,
  },
];

const DRIVER_STEPS: TutorialStep[] = [
  {
    title: 'Tu inicio',
    description: 'Aquí encuentras las entregas asignadas y accesos rápidos a las tareas del reparto.',
    points: ['Revisa el domicilio, el cliente y los muebles del pedido.', 'Mantén la app abierta para consultar cambios en tu lista.'],
    icon: Truck,
  },
  {
    title: 'Ruta y confirmación',
    description: 'Abre la ubicación y actualiza el estado al avanzar con el pedido.',
    points: ['Usa En ruta para iniciar el recorrido.', 'Al entregar, indica quién recibió y guarda su firma.'],
    icon: MapPinned,
  },
  {
    title: 'Cobros y evidencia',
    description: 'Registra si recibiste dinero en domicilio para que administración pueda conciliarlo.',
    points: ['Indica el monto y la forma de pago.', 'La oficina recibe el aviso y la entrega queda con su evidencia.'],
    icon: Banknote,
  },
];

interface FirstRunTutorialProps {
  previewRole?: 'admin' | 'repartidor' | null;
  onPreviewClose?: () => void;
}

export function FirstRunTutorial({ previewRole, onPreviewClose }: FirstRunTutorialProps = {}) {
  const { user, refreshUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const role = previewRole ?? user?.role;
  const isDriver = role === 'repartidor';
  const steps = isDriver ? DRIVER_STEPS : ADMIN_STEPS;

  useEffect(() => {
    if (previewRole || user?.tutorial_pending) {
      setStep(0);
      setOpen(true);
    } else {
      setOpen(false);
    }
  }, [previewRole, user?.id, user?.tutorial_pending]);

  const finish = async () => {
    if (finishing) return;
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
      toastHelpers.error(error instanceof Error ? error.message : 'No se pudo guardar el tutorial');
      setFinishing(false);
    }
  };

  const active = steps[step] ?? steps[0]!;
  const Icon = active.icon;

  return (
    <Modal isOpen={open} onClose={() => void finish()} title={previewRole ? 'Guía de capacitación' : 'Guía rápida'} size="md">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-700 dark:text-primary-300">
            {isDriver ? 'Recorrido del repartidor' : 'Recorrido del administrador'}
          </span>
          <span className="text-xs font-medium text-neutral-500">{step + 1} / {steps.length}</span>
        </div>
        <div className="rounded-2xl border border-primary-100 bg-primary-50/70 p-5 dark:border-primary-900/60 dark:bg-primary-950/30">
          <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-white text-primary-700 shadow-sm dark:bg-neutral-900 dark:text-primary-300">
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
            <span key={item.title} className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-primary-600' : 'bg-neutral-200 dark:bg-neutral-700'}`} />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
          <Button type="button" variant="ghost" onClick={() => void finish()} loading={finishing}>
            Omitir guía
          </Button>
          <div className="flex gap-2">
            {step > 0 && (
              <Button type="button" variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => setStep((value) => value - 1)}>
                Atrás
              </Button>
            )}
            {step < steps.length - 1 ? (
              <Button type="button" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => setStep((value) => value + 1)}>
                Siguiente
              </Button>
            ) : (
              <Button type="button" leftIcon={<Shield className="h-4 w-4" />} onClick={() => void finish()} loading={finishing}>
                Comenzar
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
