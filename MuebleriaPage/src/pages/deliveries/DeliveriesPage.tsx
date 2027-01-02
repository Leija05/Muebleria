import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  QueryErrorState,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import {
  useCancelDelivery,
  useDeliveries,
  useDriverLocations,
  useReassignDelivery,
  useSettings,
  useUpdateDeliveryStatus,
  useUsers,
} from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { day, formatFolio, mxn } from '@lib/utils/format';
import type { DeliveryRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { MapPin, Printer, Truck, Check, XCircle, Phone, Eye, ClipboardCheck, PackageCheck, Route, List, Lock, Radio, RefreshCw, ExternalLink, UserCog, Ban } from 'lucide-react';
import { BrandLogo } from '@components/ui/BrandLogo';
import { SignatureCapture } from '@components/deliveries/SignatureCapture';
import { DeliveryChecklistModal } from '@components/deliveries/DeliveryChecklistModal';
import { LiveDriversMap } from '@components/deliveries/LiveDriversMap';
import { DeliveryRoutesPanel } from './DeliveryRoutesPanel';
import { SuccessCelebration } from '@components/ui/SuccessCelebration';
import { api } from '@lib/api';
import { printCleanSheet } from '@lib/utils/print';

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
  const [activeTab, setActiveTab] = useState<'list' | 'routes' | 'tracking'>('list');
  const [checklistTarget, setChecklistTarget] = useState<DeliveryRecord | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);

  const { data: deliveries = [], isLoading, isError, error, refetch } = useDeliveries(date || undefined);
  const { data: liveTracking, refetch: refetchTracking, isFetching: trackingFetching } = useDriverLocations(activeTab === 'tracking');
  const { data: settings } = useSettings();
  const { data: users = [] } = useUsers(userRole === 'admin' || userRole === 'bodega');
  const drivers = useMemo(() => users.filter((u) => u.active && (u.role === 'repartidor' || u.role === 'admin' || u.role === 'bodega')), [users]);
  const updateStatus = useUpdateDeliveryStatus();
  const reassignDelivery = useReassignDelivery();
  const cancelDelivery = useCancelDelivery();

  const [reassignTarget, setReassignTarget] = useState<DeliveryRecord | null>(null);
  const [reassignDriverId, setReassignDriverId] = useState('');
  const [reassignDate, setReassignDate] = useState('');
  const [cancelTarget, setCancelTarget] = useState<DeliveryRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [deliverTarget, setDeliverTarget] = useState<DeliveryRecord | null>(null);
  const [receivedBy, setReceivedBy] = useState('');
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [paidReported, setPaidReported] = useState(false);
  const [celebration, setCelebration] = useState<{ title: string; detail?: string; amount?: string } | null>(null);
  const [paidAmount, setPaidAmount] = useState('');
  const [paidMethod, setPaidMethod] = useState('efectivo');

  const [failTarget, setFailTarget] = useState<DeliveryRecord | null>(null);
  const [failNotes, setFailNotes] = useState('');
  const [evidenceTarget, setEvidenceTarget] = useState<DeliveryRecord | null>(null);
  const [evidence, setEvidence] = useState<Record<string, unknown> | null>(null);
  const evidenceStr = (key: string) => {
    const val = evidence?.[key];
    return typeof val === 'string' && val.trim() ? val : '';
  };
  const evidenceText = (val: unknown): string =>
    typeof val === 'string' && val.trim() ? val : typeof val === 'number' ? String(val) : '';
  const evidenceNum = (val: unknown): number =>
    typeof val === 'number' && Number.isFinite(val) ? val : 0;
  const evidencePhotos = Array.isArray(evidence?.delivery_photos)
    ? (evidence.delivery_photos as unknown[]).filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/'))
    : evidenceStr('delivery_photo')
      ? [evidenceStr('delivery_photo')]
      : [];

  useEffect(() => {
    if (!evidenceTarget) {
      setEvidence(null);
      return;
    }
    let active = true;
    api.get<Record<string, unknown>>(`/deliveries/${evidenceTarget.id}/evidence`)
      .then((result) => { if (active) setEvidence(result); })
      .catch((error: unknown) => {
        if (active) toastHelpers.error(error instanceof Error ? error.message : 'No se pudo cargar la evidencia');
      });
    return () => { active = false; };
  }, [evidenceTarget]);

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
    if (!signatureData) {
      toastHelpers.warning('El cliente debe firmar antes de confirmar la entrega');
      return;
    }
    try {
      await updateStatus.mutateAsync({
        id: deliverTarget.id,
        status: 'entregada',
        received_by: receivedBy.trim(),
        signature: signatureData,
        paid: paidReported,
        paid_method: paidReported ? paidMethod : undefined,
        paid_amount: paidReported && paidAmount ? Number(paidAmount) : undefined,
      });
      setCelebration({
        title: '¡Entrega completada!',
        detail: `Folio #${formatFolio(deliverTarget.sale_id)} · recibido por ${receivedBy.trim()}`,
        amount: paidReported && paidAmount ? mxn(Number(paidAmount)) : undefined,
      });
      setDeliverTarget(null);
      setReceivedBy('');
      setSignatureData(null);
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
      key: 'amount_to_collect',
      header: 'Cobro en entrega',
      cell: (r) => {
        if ((r.sale_balance ?? 0) <= 0 || r.sale_status === 'liquidada') {
          return <Badge variant="success" size="sm">Pagado ($0 cobrar)</Badge>;
        }
        if (r.collect_on_delivery && (r.amount_to_collect ?? 0) > 0) {
          return <Badge variant="warning" size="sm">Cobrar {mxn(r.amount_to_collect)}</Badge>;
        }
        return <Badge variant="neutral" size="sm">Sin cobro (saldo {mxn(r.sale_balance)})</Badge>;
      },
    },
    {
      key: 'status',
      header: 'Estado',
      cell: (r) => {
        const badge = STATUS_BADGE[r.status] ?? { label: r.status, variant: 'neutral' as const };
        return (
          <div className="space-y-1">
            <Badge variant={badge.variant} size="sm" dot>
              {badge.label}
            </Badge>
            {r.status === 'entregada' && (
              <p className={`text-[10px] font-medium ${r.has_signature ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {r.has_signature ? 'Firma registrada' : 'Sin firma guardada'}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'prep',
      header: 'Lista / Checklist',
      cell: (r) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1">
            {r.ready ? (
              <Badge variant="success" size="sm" dot><PackageCheck className="h-3 w-3" /> Lista</Badge>
            ) : (
              <Badge variant="neutral" size="sm" dot>En preparación</Badge>
            )}
            {r.checklist_ok ? (
              <Badge variant="success" size="sm" dot>Piezas OK</Badge>
            ) : (
              <Badge variant="warning" size="sm" dot><ClipboardCheck className="h-3 w-3" /> Sin checklist</Badge>
            )}
          </div>
          {r.trip_no && <p className="text-[10px] text-neutral-500 font-medium">Vuelta {r.trip_no}</p>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) =>
        r.status === 'entregada' ? (
          <Button type="button" variant="ghost" size="xs" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => setEvidenceTarget(r)}>
            Evidencia
          </Button>
        ) : canOperate && (r.status === 'programada' || r.status === 'en_ruta') && (
          <div className="flex justify-end gap-1 print-hidden">
            {r.status === 'programada' && (
              r.ready && r.checklist_ok ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={updateStatus.isPending}
                  className="text-warning-dark dark:text-warning-light"
                  leftIcon={<Truck className="h-3.5 w-3.5" />}
                  onClick={() => void handleEnRuta(r)}
                >
                  En ruta
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-warning-dark dark:text-warning-light"
                  leftIcon={<Lock className="h-3.5 w-3.5" />}
                  onClick={() => setChecklistTarget(r)}
                  title="Confirma el checklist de piezas antes de salir a ruta"
                >
                  Checklist
                </Button>
              )
            )}
            {r.status === 'programada' && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setChecklistTarget(r)}
                leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
              >
                Piezas
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-success-dark dark:text-success-light"
              leftIcon={<Check className="h-3.5 w-3.5" />}
              onClick={() => {
                setSignatureData(null);
                setReceivedBy('');
                const mustCollect = Boolean(r.collect_on_delivery) && (r.sale_balance ?? 0) > 0;
                setPaidReported(mustCollect);
                setPaidAmount(mustCollect && r.amount_to_collect ? String(r.amount_to_collect) : '');
                setPaidMethod('efectivo');
                setDeliverTarget(r);
              }}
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
            {(userRole === 'admin' || userRole === 'bodega') && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  title="Reasignar repartidor"
                  onClick={() => {
                    setReassignTarget(r);
                    setReassignDriverId(r.driver_id ? String(r.driver_id) : String(drivers[0]?.id ?? ''));
                    setReassignDate(r.scheduled_date ?? '');
                  }}
                >
                  <UserCog className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-neutral-500 hover:text-error-DEFAULT"
                  title="Cancelar entrega"
                  onClick={() => {
                    setCancelTarget(r);
                    setCancelReason('');
                  }}
                >
                  <Ban className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>
        ),
    },
  ];

  return (
    <>
    <div className="space-y-6">
      <div className="space-y-6 print-hidden">
        <PageHeader
          title="Entregas y rutas"
          description="Seguimiento de reparto, confirmación de entrega e impresión de rutas"
          actions={
            <Button type="button" variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()} className="print-hidden">
              Imprimir hoja de ruta
            </Button>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            aria-pressed={activeTab === 'list'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'list'
                ? 'bg-white dark:bg-neutral-900 text-primary-800 dark:text-primary-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
            }`}
          >
            <List className="h-4 w-4" /> Entregas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('routes')}
            aria-pressed={activeTab === 'routes'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'routes'
                ? 'bg-white dark:bg-neutral-900 text-primary-800 dark:text-primary-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
            }`}
          >
            <Route className="h-4 w-4" /> Rutas optimizadas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tracking')}
            aria-pressed={activeTab === 'tracking'}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'tracking'
                ? 'bg-white dark:bg-neutral-900 text-primary-800 dark:text-primary-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
            }`}
          >
            <Radio className="h-4 w-4" /> Rastreo en vivo
            {(liveTracking?.drivers.filter((d) => d.tracking).length ?? 0) > 0 && (
              <span className="ml-1 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {liveTracking?.drivers.filter((d) => d.tracking).length}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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
        </div>
      </div>
      </div>

      {activeTab === 'list' ? (
        <Card className="print-hidden">
          <CardContent>
            <div className="flex flex-wrap items-center gap-3 mb-4 print-hidden">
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
                <option value="cancelada">Cancelada</option>
              </select>
            </div>

      {isError && (
        <QueryErrorState title="No se pudieron cargar las entregas" error={error} onRetry={() => void refetch()} />
      )}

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
      ) : activeTab === 'routes' ? (
        <DeliveryRoutesPanel
          date={date || undefined}
          canOperate={canOperate}
          deliveries={deliveries}
          onOpenChecklist={(d) => setChecklistTarget(d)}
        />
      ) : (
        <Card className="print-hidden">
          <CardContent className="space-y-4 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <Radio className="h-4 w-4 text-emerald-600" />
                  Ubicación en vivo de repartidores
                </h2>
                <p className="text-xs text-neutral-500">
                  Se activa automáticamente cuando el repartidor inicia una ruta de entrega y se detiene al llegar a la sucursal.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${trackingFetching ? 'animate-spin' : ''}`} />}
                onClick={() => void refetchTracking()}
              >
                Actualizar GPS
              </Button>
            </div>

            {(!liveTracking?.drivers || liveTracking.drivers.length === 0) ? (
              <div className="space-y-4">
                <LiveDriversMap
                  branch={liveTracking?.branch ?? { lat: settings?.branch_lat ?? 27.48149, lng: settings?.branch_lng ?? -99.5191 }}
                  drivers={[]}
                  selectedDriverId={null}
                  onSelectDriver={setSelectedDriverId}
                />
                <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-6 text-center text-sm text-neutral-500">
                  Ningún repartidor ha compartido ubicación todavía. El rastreo comienza al pulsar <strong>Iniciar ruta</strong> en la app móvil.
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <LiveDriversMap
                  branch={liveTracking.branch}
                  drivers={liveTracking.drivers}
                  selectedDriverId={selectedDriverId}
                  onSelectDriver={(uid) => setSelectedDriverId(uid)}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {liveTracking.drivers.map((driver) => {
                    const hasCoords = typeof driver.lat === 'number' && typeof driver.lng === 'number';
                    const mapsUrl = hasCoords ? `https://www.google.com/maps?q=${driver.lat},${driver.lng}` : null;
                    const distText =
                      typeof driver.distance_to_branch_m === 'number'
                        ? driver.distance_to_branch_m >= 1000
                          ? `${(driver.distance_to_branch_m / 1000).toFixed(2)} km`
                          : `${Math.round(driver.distance_to_branch_m)} m`
                        : '—';
                    const isSelected = selectedDriverId === driver.user_id;
                    return (
                      <div
                        key={driver.user_id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedDriverId(driver.user_id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedDriverId(driver.user_id);
                          }
                        }}
                        className={`rounded-2xl border p-4 space-y-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'ring-2 ring-primary-600 border-primary-400 dark:border-primary-600'
                            : driver.tracking
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                              : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                              <Truck className="h-4 w-4 text-primary-700" />
                              {driver.user_name}
                            </p>
                            <p className="text-xs text-neutral-500 mt-0.5">
                              {driver.tracking
                                ? driver.returning_to_branch
                                  ? 'Regresando a sucursal'
                                  : driver.delivery_id
                                    ? `En ruta · Entrega #${driver.delivery_id}${driver.delivery_customer ? ` (${driver.delivery_customer})` : ''}`
                                    : 'En ruta'
                                : driver.stopped_reason ?? 'En sucursal (rastreo detenido)'}
                            </p>
                          </div>
                          <Badge variant={driver.tracking ? 'success' : 'neutral'} size="sm" dot>
                            {driver.tracking ? 'En vivo' : 'Detenido'}
                          </Badge>
                        </div>

                        {driver.delivery_address && driver.tracking && (
                          <p className="text-xs text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary-700" />
                            <span className="truncate">{driver.delivery_address}</span>
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2 text-xs rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-2.5">
                          <div>
                            <span className="text-neutral-500 block text-[10px] uppercase font-bold">Distancia a sucursal</span>
                            <span className="font-semibold text-neutral-900 dark:text-neutral-100">{distText}</span>
                          </div>
                          <div>
                            <span className="text-neutral-500 block text-[10px] uppercase font-bold">Último reporte</span>
                            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                              {driver.updated_at ? new Date(driver.updated_at).toLocaleTimeString('es-MX', { timeZone: 'America/Matamoros', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'}
                            </span>
                          </div>
                        </div>

                        {hasCoords && (
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-neutral-500">
                              {driver.lat!.toFixed(5)}, {driver.lng!.toFixed(5)}
                            </span>
                            {mapsUrl && (
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-semibold text-primary-700 dark:text-primary-400 hover:underline"
                              >
                                Ver en mapa <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal confirmar entrega */}
      <Modal
        isOpen={Boolean(deliverTarget)}
        onClose={() => { setDeliverTarget(null); setSignatureData(null); }}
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
          <SignatureCapture value={signatureData} onChange={setSignatureData} />
          {(deliverTarget?.sale_balance ?? 0) <= 0 && deliverTarget?.sale_status === 'liquidada' ? (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
              Venta liquidada en sucursal ({mxn(deliverTarget.sale_paid)} pagado). <strong>No se debe cobrar dinero en esta entrega.</strong>
            </div>
          ) : (
            <>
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
                    {deliverTarget?.collect_on_delivery && (deliverTarget?.amount_to_collect ?? 0) > 0
                      ? `Cobrar al entregar: ${mxn(deliverTarget.amount_to_collect)} (recibido por repartidor)`
                      : 'El cliente entregó pago al repartidor'}
                  </span>
                  <span className="block text-neutral-500">
                    Saldo pendiente de la venta: {mxn(deliverTarget?.sale_balance ?? 0)}. Se enviará aviso a Cobranza para cuadrar en caja.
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
                      max={deliverTarget?.sale_balance && deliverTarget.sale_balance > 0 ? deliverTarget.sale_balance : undefined}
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
            </>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => { setDeliverTarget(null); setSignatureData(null); }}>
              Cancelar
            </Button>
            <Button type="submit" loading={updateStatus.isPending}>
              Confirmar entrega
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(evidenceTarget)}
        onClose={() => setEvidenceTarget(null)}
        title={`Evidencia · Entrega #${evidenceTarget?.id ?? ''}`}
        size="lg"
      >
        {!evidence ? (
          <p className="py-6 text-center text-sm text-neutral-500">Cargando evidencia…</p>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/50 p-3.5">
              <p><strong>Recibió:</strong> {evidenceStr('received_by') || '—'}</p>
              <p><strong>Parentesco:</strong> {evidenceStr('receiver_relationship') || '—'}</p>
              <p><strong>Teléfono del receptor:</strong> {evidenceStr('receiver_phone') || '—'}</p>
              <p><strong>Repartidor:</strong> {evidenceStr('delivered_by_name') || '—'}</p>
              <p><strong>Fecha:</strong> {evidenceStr('delivered_at') ? day(evidenceStr('delivered_at')) : '—'}</p>
              <p><strong>Condición:</strong> {evidence.condition_ok === false ? 'Reportó novedad' : 'Buen estado'}</p>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">
                Fotografías del pedido ({evidencePhotos.length})
              </p>
              {evidencePhotos.length ? (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {evidencePhotos.map((src, i) => (
                    <img key={i} src={src} alt={`Foto de entrega ${i + 1}`} className="h-28 w-36 shrink-0 rounded-lg border border-neutral-200 object-cover" />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-500">Sin fotografías adjuntas.</p>
              )}
            </div>

            {evidenceStr('receiver_id_photo') && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">Identificación del receptor</p>
                <img src={evidenceStr('receiver_id_photo')} alt="Identificación del receptor" className="h-32 rounded-lg border border-neutral-200 bg-white object-contain" />
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">Firma de quien recibió</p>
              {typeof evidence.signature === 'string' ? (
                <img src={evidence.signature} alt="Firma de quien recibió" className="max-h-40 w-full rounded-lg border border-neutral-200 bg-white object-contain" />
              ) : (
                <p className="text-xs text-neutral-500">No capturada</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {evidence.gps_coords && typeof evidence.gps_coords === 'object' ? (
                <p><strong>GPS:</strong> {String((evidence.gps_coords as Record<string, unknown>).lat)}, {String((evidence.gps_coords as Record<string, unknown>).lng)}</p>
              ) : null}
              {evidenceStr('gps_address') && <p><strong>Referencia:</strong> {evidenceStr('gps_address')}</p>}
              {evidence.gps_accuracy != null && <p><strong>Precisión:</strong> ±{evidenceNum(evidence.gps_accuracy)} m</p>}
              {evidence.paid_reported === true && (
                <p><strong>Pago reportado:</strong> {mxn(evidenceNum(evidence.reported_amount))} · {evidenceStr('reported_method')}</p>
              )}
            </div>

            {Array.isArray(evidence.checklist_items) && (evidence.checklist_items as Record<string, unknown>[]).length > 0 && (
              <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 p-3 text-xs">
                <p className="mb-1.5 font-bold uppercase tracking-wider text-neutral-500">Checklist de piezas</p>
                {(evidence.checklist_items as Record<string, unknown>[]).map((item, i) => (
                  <div key={i} className="flex justify-between py-0.5">
                    <span>{evidenceText(item.part_name) || evidenceText(item.product) || 'Pieza'}</span>
                    <span className="font-semibold tabular-nums">{evidenceNum(item.qty_checked)} / {evidenceNum(item.qty_expected)}</span>
                  </div>
                ))}
              </div>
            )}

            {evidenceStr('payment_proof_photo') && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-500">Comprobante de pago</p>
                <img src={evidenceStr('payment_proof_photo')} alt="Comprobante de pago" className="h-32 rounded-lg border border-neutral-200 bg-white object-contain" />
              </div>
            )}

            {evidenceStr('notes') && <p><strong>Nota:</strong> {evidenceStr('notes')}</p>}
          </div>
        )}
        {evidence && typeof evidence.signature === 'string' && (
          <div className="mt-4 flex justify-end border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <Button type="button" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()}>
              Imprimir comprobante firmado
            </Button>
          </div>
        )}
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
    {activeTab === 'list' && !evidenceTarget && (
      <div className="nova-print-root hidden print:block bg-white p-8 text-black">
        <div className="flex items-center justify-between gap-4 mb-4 border-b-2 border-neutral-900 pb-3">
          <div>
            <h1 className="text-xl font-bold">Hoja de entregas programadas</h1>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#b4532a] mt-0.5">
              Nova Furniture · {date ? `Fecha ${day(date)}` : 'Pendientes y en curso'} · {filtered.length} registro(s)
            </p>
          </div>
          <div className="shrink-0 rounded-xl border-2 border-neutral-900 bg-white px-3 py-1.5">
            <BrandLogo size="custom" tone="dark" svgClassName="h-14 w-auto" />
          </div>
        </div>
        <table className="nova-ledger">
          <thead>
            <tr>
              <th align="left">Folio</th>
              <th align="left">Cliente</th>
              <th align="left">Domicilio</th>
              <th align="left">Artículos</th>
              <th align="left">Cobro</th>
              <th align="left">Estado</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td>#{formatFolio(r.sale_id)}</td>
                <td>{r.customer ?? '—'} {r.phone ? `(${r.phone})` : ''}</td>
                <td>{r.address ?? '—'}</td>
                <td>{r.detail}</td>
                <td>
                  {(r.sale_balance ?? 0) <= 0 || r.sale_status === 'liquidada'
                    ? 'Pagado'
                    : r.collect_on_delivery && (r.amount_to_collect ?? 0) > 0
                      ? `Cobrar ${mxn(r.amount_to_collect)}`
                      : `Saldo ${mxn(r.sale_balance)}`}
                </td>
                <td>{(STATUS_BADGE[r.status] ?? { label: r.status }).label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
    {evidenceTarget && evidence && (
      <div className="nova-print-root hidden print:block bg-white p-8 text-black">
        <header className="mb-6 flex items-center justify-between gap-4 border-b-2 border-[#b4532a] pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#b4532a]">Nova Furniture</p>
            <h1 className="mt-1 text-2xl font-bold">Comprobante de entrega firmada</h1>
            <p className="mt-2 text-sm">Entrega #{evidenceTarget.id} · Venta #{formatFolio(evidenceTarget.sale_id)}</p>
          </div>
          <div className="shrink-0 rounded-xl border-2 border-[#b4532a] bg-white px-3 py-1.5 shadow-sm">
            <BrandLogo size="custom" tone="dark" svgClassName="h-20 w-auto" />
          </div>
        </header>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <section className="space-y-1 rounded-lg border border-neutral-300 p-4">
            <h2 className="mb-2 font-bold">Entrega confirmada</h2>
            <p><strong>Estado:</strong> Entregada</p>
            <p><strong>Recibió:</strong> {evidenceStr('received_by') || '—'}</p>
            {evidenceStr('receiver_relationship') && <p><strong>Parentesco:</strong> {evidenceStr('receiver_relationship')}</p>}
            {evidenceStr('receiver_phone') && <p><strong>Teléfono receptor:</strong> {evidenceStr('receiver_phone')}</p>}
            <p><strong>Repartidor:</strong> {evidenceStr('delivered_by_name') || '—'}</p>
            <p><strong>Fecha y hora:</strong> {evidenceStr('delivered_at') ? new Date(evidenceStr('delivered_at')).toLocaleString('es-MX', { timeZone: 'America/Matamoros' }) : '—'}</p>
            <p><strong>Condición:</strong> {evidence.condition_ok === false ? 'Reportó novedad' : 'Buen estado'}</p>
          </section>
          <section className="space-y-1 rounded-lg border border-neutral-300 p-4">
            <h2 className="mb-2 font-bold">Destino y artículos</h2>
            <p><strong>Cliente:</strong> {evidenceTarget.customer ?? '—'}</p>
            <p><strong>Domicilio:</strong> {evidenceTarget.address ?? '—'}</p>
            <p><strong>Artículos:</strong> {evidenceTarget.detail}</p>
          </section>
        </div>
        {evidencePhotos.length > 0 && (
          <section className="mt-4 rounded-lg border border-neutral-300 p-4">
            <h2 className="mb-2 font-bold">Fotografías de evidencia</h2>
            <div className="grid grid-cols-3 gap-2">
              {evidencePhotos.slice(0, 3).map((src, i) => (
                <img key={i} src={src} alt={`Evidencia ${i + 1}`} className="h-28 w-full rounded border border-neutral-300 object-cover" />
              ))}
            </div>
          </section>
        )}
        <div className="mt-4 grid grid-cols-2 gap-4">
          <section className="rounded-lg border border-neutral-300 p-4">
            <h2 className="font-bold">Firma de quien recibió</h2>
            {typeof evidence.signature === 'string' ? (
              <img src={evidence.signature} alt="Firma de quien recibió la entrega" className="mt-2 h-28 w-full object-contain object-left" />
            ) : (
              <p className="mt-3 text-sm">No se encontró una firma guardada para esta entrega.</p>
            )}
          </section>
          {evidenceStr('receiver_id_photo') && (
            <section className="rounded-lg border border-neutral-300 p-4">
              <h2 className="font-bold">Identificación del receptor</h2>
              <img src={evidenceStr('receiver_id_photo')} alt="Identificación" className="mt-2 h-28 w-full object-contain" />
            </section>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <p><strong>GPS de confirmación:</strong> {evidence.gps_coords && typeof evidence.gps_coords === 'object' ? `${String((evidence.gps_coords as Record<string, unknown>).lat)}, ${String((evidence.gps_coords as Record<string, unknown>).lng)}` : 'No disponible'}</p>
          <p><strong>Referencia GPS:</strong> {evidenceStr('gps_address') || 'No registrada'}</p>
          <p><strong>Pago reportado:</strong> {evidence.paid_reported === true ? `${mxn(evidenceNum(evidence.reported_amount))} · ${evidenceStr('reported_method')}` : 'No se reportó pago'}</p>
          <p><strong>Notas:</strong> {evidenceStr('notes') || 'Sin notas'}</p>
        </div>
        <footer className="mt-8 border-t border-neutral-300 pt-3 text-xs text-neutral-600">
          Documento generado desde el registro de entregas. Folio de evidencia: ENT-{evidenceTarget.id}.
        </footer>
      </div>
    )}
    <DeliveryChecklistModal delivery={checklistTarget} onClose={() => setChecklistTarget(null)} />
    <Modal isOpen={Boolean(reassignTarget)} onClose={() => setReassignTarget(null)} title={`Reasignar entrega #${reassignTarget?.id ?? ''}`} size="sm">
      <div className="space-y-4">
        <div>
          <label htmlFor="reassign-driver" className="block text-sm font-medium mb-1">Repartidor</label>
          <select
            id="reassign-driver"
            value={reassignDriverId}
            onChange={(e) => setReassignDriverId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
          >
            <option value="">Selecciona repartidor...</option>
            {drivers.map((drv) => (
              <option key={drv.id} value={drv.id}>{drv.name} ({drv.role})</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="reassign-date" className="block text-sm font-medium mb-1">Fecha programada</label>
          <input
            id="reassign-date"
            type="date"
            value={reassignDate}
            onChange={(e) => setReassignDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setReassignTarget(null)}>Cancelar</Button>
          <Button
            type="button"
            loading={reassignDelivery.isPending}
            onClick={() => {
              if (!reassignTarget || !reassignDriverId) return;
              void reassignDelivery
                .mutateAsync({
                  deliveryId: reassignTarget.id,
                  driver_id: Number(reassignDriverId),
                  scheduled_date: reassignDate || undefined,
                })
                .then(() => {
                  toastHelpers.success('Repartidor reasignado');
                  setReassignTarget(null);
                })
                .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error'));
            }}
          >
            Guardar cambio
          </Button>
        </div>
      </div>
    </Modal>
    <Modal isOpen={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title={`Cancelar entrega #${cancelTarget?.id ?? ''}`} size="sm">
      <div className="space-y-4">
        <p className="text-xs text-neutral-500">La venta conservará sus artículos pendientes para reprogramar otra entrega.</p>
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Motivo de cancelación..."
          className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setCancelTarget(null)}>Volver</Button>
          <Button
            type="button"
            variant="danger"
            loading={cancelDelivery.isPending}
            onClick={() => {
              if (!cancelTarget) return;
              void cancelDelivery
                .mutateAsync({ deliveryId: cancelTarget.id, reason: cancelReason.trim() || 'Cancelada desde despacho' })
                .then(() => {
                  toastHelpers.success('Entrega cancelada');
                  setCancelTarget(null);
                })
                .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error'));
            }}
          >
            Confirmar cancelación
          </Button>
        </div>
      </div>
    </Modal>
    {celebration && <SuccessCelebration {...celebration} onDone={() => setCelebration(null)} />}
    </>
  );
}
