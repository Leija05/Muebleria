import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import { useDeliveries, useUpdateDeliveryStatus } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { day, formatFolio } from '@lib/utils/format';
import type { DeliveryRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { MapPin, Printer, Truck, Check, XCircle, Phone } from 'lucide-react';

const STATUS_BADGE: Record<string, { label: string; variant: 'success' | 'warning' | 'info' | 'error' | 'neutral' }> = {
  entregada: { label: 'Entregada', variant: 'success' },
  en_ruta: { label: 'En ruta', variant: 'warning' },
  programada: { label: 'Programada', variant: 'info' },
  fallida: { label: 'No se pudo', variant: 'error' },
  cancelada: { label: 'Cancelada', variant: 'neutral' },
};

export function DeliveriesPage() {
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const canOperate = userRole === 'admin' || userRole === 'bodega' || userRole === 'repartidor';

  const [date, setDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data: deliveries = [], isLoading } = useDeliveries(date || undefined);
  const updateStatus = useUpdateDeliveryStatus();

  const [deliverTarget, setDeliverTarget] = useState<DeliveryRecord | null>(null);
  const [receivedBy, setReceivedBy] = useState('');
  const [paidReported, setPaidReported] = useState(false);
  const [paidAmount, setPaidAmount] = useState('');
  const [paidMethod, setPaidMethod] = useState('efectivo');

  const [failTarget, setFailTarget] = useState<DeliveryRecord | null>(null);
  const [failNotes, setFailNotes] = useState('');

  const filtered = useMemo(() => {
    if (!statusFilter) return deliveries;
    return deliveries.filter((d) => d.status === statusFilter);
  }, [deliveries, statusFilter]);

  const handleEnRuta = async (d: DeliveryRecord) => {
    try {
      await updateStatus.mutateAsync({ id: d.id, status: 'en_ruta' });
      toastHelpers.success(`Entrega #${d.id} marcada en ruta`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo actualizar');
    }
  };

  const handleConfirmDelivered = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliverTarget || !receivedBy.trim()) return;
    try {
      await updateStatus.mutateAsync({
        id: deliverTarget.id,
        status: 'entregada',
        received_by: receivedBy.trim(),
        paid: paidReported,
        paid_method: paidReported ? paidMethod : undefined,
        paid_amount: paidReported && paidAmount ? Number(paidAmount) : undefined,
      });
      toastHelpers.success('Entrega confirmada; el inventario fue actualizado');
      setDeliverTarget(null);
      setReceivedBy('');
      setPaidReported(false);
      setPaidAmount('');
      setPaidMethod('efectivo');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo confirmar la entrega');
    }
  };

  const handleConfirmFailed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!failTarget || !failNotes.trim()) return;
    try {
      await updateStatus.mutateAsync({
        id: failTarget.id,
        status: 'fallida',
        notes: failNotes.trim(),
      });
      toastHelpers.warning('Entrega marcada como fallida');
      setFailTarget(null);
      setFailNotes('');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar el motivo');
    }
  };

  const columns: Column<DeliveryRecord>[] = [
    { key: 'scheduled_date', header: 'Fecha', sortable: true, cell: (r) => day(r.scheduled_date) },
    { key: 'route', header: 'Ruta / Parada', cell: (r) => `${r.route ?? 'General'} · #${r.stop_order}` },
    { key: 'driver', header: 'Repartidor', cell: (r) => r.driver ?? 'Sin asignar' },
    {
      key: 'sale_id',
      header: 'Folio',
      cell: (r) =>
        userRole === 'repartidor' ? (
          <span className="font-mono">#{formatFolio(r.sale_id)}</span>
        ) : (
          <Link to={`/ventas/${r.sale_id}`} className="font-mono font-semibold text-primary-700 dark:text-primary-300 hover:underline">
            #{formatFolio(r.sale_id)}
          </Link>
        ),
    },
    {
      key: 'customer',
      header: 'Cliente',
      cell: (r) => (
        <div>
          <p className="font-medium">{r.customer ?? '—'}</p>
          {r.phone && (
            <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-primary-700">
              <Phone className="h-3 w-3" /> {r.phone}
            </a>
          )}
        </div>
      ),
    },
    {
      key: 'address',
      header: 'Dirección',
      cell: (r) =>
        r.address ? (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.address)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-primary-700 dark:text-primary-300 hover:underline max-w-[220px] truncate"
            title={r.address}
          >
            <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
            <span className="truncate">{r.address}</span>
          </a>
        ) : (
          '—'
        ),
    },
    { key: 'detail', header: 'Lleva', cell: (r) => <span className="text-xs">{r.detail}</span> },
    {
      key: 'status',
      header: 'Estado',
      cell: (r) => {
        const badge = STATUS_BADGE[r.status] ?? { label: r.status, variant: 'neutral' as const };
        return (
          <Badge variant={badge.variant} size="sm" dot>
            {badge.label}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) =>
        canOperate &&
        (r.status === 'programada' || r.status === 'en_ruta') && (
          <div className="flex justify-end gap-1 print-hidden">
            {r.status === 'programada' && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="text-warning-dark dark:text-warning-light"
                leftIcon={<Truck className="h-3.5 w-3.5" />}
                onClick={() => void handleEnRuta(r)}
              >
                En ruta
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-success-dark dark:text-success-light"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => setDeliverTarget(r)}
            >
              Entregada
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-error-DEFAULT"
              leftIcon={<XCircle className="h-3.5 w-3.5" />}
              onClick={() => setFailTarget(r)}
            >
              No se pudo
            </Button>
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Entregas y rutas"
        description="Seguimiento de reparto, confirmación de entrega e impresión de rutas"
        actions={
          <Button type="button" variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => window.print()} className="print-hidden">
            Imprimir hoja de ruta
          </Button>
        }
      />

      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center gap-3 mb-4 print-hidden">
            <div className="flex items-center gap-2">
              <label htmlFor="delivery-date" className="text-xs font-medium text-neutral-500">
                Fecha:
              </label>
              <input
                id="delivery-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              />
              {date && (
                <Button type="button" variant="ghost" size="xs" onClick={() => setDate('')}>
                  Ver pendientes
                </Button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filtrar por estado"
              className="px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            >
              <option value="">Todos los estados</option>
              <option value="programada">Programada</option>
              <option value="en_ruta">En ruta</option>
              <option value="entregada">Entregada</option>
              <option value="fallida">No se pudo</option>
            </select>
          </div>

          <Table
            columns={columns}
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            sortable
            emptyMessage="No hay entregas para mostrar"
            emptyDescription="Programa una entrega desde el detalle de una venta activa."
          />
        </CardContent>
      </Card>

      {/* Modal confirmar entrega */}
      <Modal
        isOpen={Boolean(deliverTarget)}
        onClose={() => setDeliverTarget(null)}
        title={`Confirmar entrega · Folio #${formatFolio(deliverTarget?.sale_id)}`}
        size="sm"
      >
        <form onSubmit={(e) => void handleConfirmDelivered(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Cliente: <strong className="text-neutral-800 dark:text-neutral-200">{deliverTarget?.customer}</strong> · {deliverTarget?.detail}
          </p>
          <div>
            <label htmlFor="received-by" className="block text-sm font-medium mb-1">
              ¿Quién recibe? <span className="text-error-DEFAULT">*</span>
            </label>
            <input
              id="received-by"
              type="text"
              required
              value={receivedBy}
              onChange={(e) => setReceivedBy(e.target.value)}
              placeholder="Nombre completo de quien firma"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700">
            <input
              id="paid-reported-checkbox"
              type="checkbox"
              checked={paidReported}
              onChange={(e) => setPaidReported(e.target.checked)}
              className="mt-0.5 h-4 w-4 text-primary-700 rounded cursor-pointer"
            />
            <label htmlFor="paid-reported-checkbox" className="text-xs cursor-pointer">
              <span className="block font-medium text-neutral-900 dark:text-neutral-100">
                El cliente entregó pago al repartidor
              </span>
              <span className="block text-neutral-500">
                Se enviará un aviso a Cobranza; el saldo cambia hasta capturarlo en oficina.
              </span>
            </label>
          </div>
          {paidReported && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="paid-amount" className="block text-sm font-medium mb-1">
                  Monto reportado ($)
                </label>
                <input
                  id="paid-amount"
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="paid-method" className="block text-sm font-medium mb-1">
                  Forma de pago
                </label>
                <select
                  id="paid-method"
                  value={paidMethod}
                  onChange={(e) => setPaidMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                >
                  <option value="efectivo">Efectivo</option>
                  <option value="tarjeta">Tarjeta</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setDeliverTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={updateStatus.isPending}>
              Confirmar entrega
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal entrega fallida */}
      <Modal
        isOpen={Boolean(failTarget)}
        onClose={() => setFailTarget(null)}
        title={`Reportar entrega fallida · Folio #${formatFolio(failTarget?.sale_id)}`}
        size="sm"
      >
        <form onSubmit={(e) => void handleConfirmFailed(e)} className="space-y-4">
          <div>
            <label htmlFor="fail-notes" className="block text-sm font-medium mb-1">
              Motivo por el que no se entregó <span className="text-error-DEFAULT">*</span>
            </label>
            <textarea
              id="fail-notes"
              required
              rows={3}
              value={failNotes}
              onChange={(e) => setFailNotes(e.target.value)}
              placeholder="Ej. Domicilio cerrado, no contestaron llamadas, acceso restringido"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setFailTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" loading={updateStatus.isPending}>
              Registrar falla
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
