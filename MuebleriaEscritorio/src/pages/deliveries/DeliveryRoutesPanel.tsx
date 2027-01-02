import { useMemo, useState } from 'react';
import { Badge, BrandLogo, Button, Card, CardContent, Modal, toastHelpers } from '@components/ui';
import {
  useAssignDeliveryTrip,
  useDeliveryRoutes,
  useSetDeliveryReady,
  useUpdateDeliveryLocation,
  useUpdateDeliveryStatus,
} from '@hooks/useApi';
import { formatFolio } from '@lib/utils/format';
import type { DeliveryRecord, DeliveryRouteStop } from '@lib/types';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  Lock,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  RefreshCw,
  Route,
  Truck,
  AlertTriangle,
} from 'lucide-react';

interface DeliveryRoutesPanelProps {
  date?: string;
  canOperate: boolean;
  deliveries: DeliveryRecord[];
  onOpenChecklist: (delivery: DeliveryRecord) => void;
}

function formatMinutes(min: number) {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}min` : `${m} min`;
}

export function DeliveryRoutesPanel({ date, canOperate, deliveries, onOpenChecklist }: DeliveryRoutesPanelProps) {
  const [maxStops, setMaxStops] = useState(5);
  const [readyOnly, setReadyOnly] = useState(false);
  const { data: routes, isLoading, refetch } = useDeliveryRoutes(date, readyOnly, maxStops);
  const setReady = useSetDeliveryReady();
  const assignTrip = useAssignDeliveryTrip();
  const updateStatus = useUpdateDeliveryStatus();
  const updateLocation = useUpdateDeliveryLocation();
  const [locatingStop, setLocatingStop] = useState<DeliveryRouteStop | null>(null);
  const [coordsInput, setCoordsInput] = useState('');

  const parseCoordsInput = (raw: string): { lat: number; lng: number } | null => {
    const clean = raw.trim();
    const atMatch = /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(clean);
    if (atMatch) return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
    const qMatch = /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(clean);
    if (!qMatch) return null;
    const lat = Number(qMatch[1]);
    const lng = Number(qMatch[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  };

  const handleSaveManualLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locatingStop) return;
    const parsed = parseCoordsInput(coordsInput);
    if (!parsed) {
      toastHelpers.error('Ingresa coordenadas válidas (ej. 27.4950, -99.5120) o pega un link de Google Maps');
      return;
    }
    try {
      await updateLocation.mutateAsync({ id: locatingStop.id, lat: parsed.lat, lng: parsed.lng });
      toastHelpers.success(`Ubicación fijada para entrega #${locatingStop.id}`);
      setLocatingStop(null);
      setCoordsInput('');
      void refetch();
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la ubicación');
    }
  };

  const deliveryById = useMemo(() => new Map(deliveries.map((d) => [d.id, d])), [deliveries]);

  const handleToggleReady = async (stop: DeliveryRouteStop) => {
    try {
      await setReady.mutateAsync({ id: stop.id, ready: !stop.ready });
      toastHelpers.success(stop.ready ? `Entrega #${stop.id} marcada como pendiente` : `Entrega #${stop.id} lista para entregar`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo actualizar el estado');
    }
  };

  const handleAssign = async (stop: DeliveryRouteStop, tripNo: number) => {
    try {
      await assignTrip.mutateAsync({ delivery_ids: [stop.id], trip_no: tripNo });
      toastHelpers.success(`Entrega #${stop.id} asignada a la vuelta ${tripNo}`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo asignar la vuelta');
    }
  };

  const handleStartRoute = async (stop: DeliveryRouteStop) => {
    try {
      await updateStatus.mutateAsync({ id: stop.id, status: 'en_ruta' });
      toastHelpers.success(`Entrega #${stop.id} salió a ruta`);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo iniciar la ruta');
    }
  };

  const openChecklist = (stop: DeliveryRouteStop) => {
    const record = deliveryById.get(stop.id) ?? ({
      id: stop.id,
      sale_id: stop.sale_id,
      customer: stop.customer,
      address: stop.address,
      detail: stop.detail,
      status: stop.status,
      stop_order: stop.sequence,
      ready: stop.ready,
      checklist_ok: stop.checklist_ok,
      scheduled_date: stop.scheduled_date ?? '',
    } as DeliveryRecord);
    onOpenChecklist(record);
  };

  const tripOptions = Math.max(routes?.trips.length ?? 1, 1) + 1;

  return (
    <div className="space-y-5 print-hidden">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <Route className="h-5 w-5 text-primary-700" />
                Optimización de rutas y prioridades
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Direcciones investigadas y distancias viales reales · ruta óptima calculada desde la sucursal
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label htmlFor="max-stops" className="block text-[11px] font-medium text-neutral-500 mb-1">
                  Entregas por vuelta
                </label>
                <input
                  id="max-stops"
                  type="number"
                  min={1}
                  max={30}
                  value={maxStops}
                  onChange={(e) => setMaxStops(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  className="w-24 px-2.5 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer pb-1.5">
                <input
                  type="checkbox"
                  checked={readyOnly}
                  onChange={(e) => setReadyOnly(e.target.checked)}
                  className="h-4 w-4 text-primary-700 rounded cursor-pointer"
                />
                Solo pedidos listos
              </label>
              <Button type="button" variant="outline" size="sm" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => void refetch()}>
                Recalcular
              </Button>
            </div>
          </div>

          {routes && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-3">
                <p className="text-[11px] text-neutral-500">Paradas programadas</p>
                <p className="text-xl font-extrabold tabular-nums text-neutral-900 dark:text-neutral-100">{routes.total_stops}</p>
              </div>
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-3">
                <p className="text-[11px] text-neutral-500">Vueltas requeridas</p>
                <p className="text-xl font-extrabold tabular-nums text-neutral-900 dark:text-neutral-100">{routes.trips.length}</p>
              </div>
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-3">
                <p className="text-[11px] text-neutral-500">Distancia total estimada</p>
                <p className="text-xl font-extrabold tabular-nums text-neutral-900 dark:text-neutral-100">{routes.total_distance_km} km</p>
              </div>
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-3">
                <p className="text-[11px] text-neutral-500">Tiempo total estimado</p>
                <p className="text-xl font-extrabold tabular-nums text-neutral-900 dark:text-neutral-100">{formatMinutes(routes.total_minutes)}</p>
              </div>
            </div>
          )}

          {routes && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 px-3 py-2">
              <Compass className="h-4 w-4 text-primary-700 shrink-0" />
              <span>Origen: <strong className="text-neutral-800 dark:text-neutral-200">{routes.branch.address ?? 'Sucursal Nova Furniture'}</strong></span>
              <span className="font-mono">({routes.branch.lat}, {routes.branch.lng})</span>
              <Badge variant={routes.distance_source === 'vial_real' ? 'success' : 'info'} size="sm">
                {routes.distance_source === 'vial_real' ? 'Distancia vial real' : 'Distancia estimada'}
              </Badge>
              {(routes.geocoded_count ?? 0) > 0 && (
                <Badge variant="info" size="sm">{routes.geocoded_count} direcciones investigadas</Badge>
              )}
              <span className="ml-auto">Prioridad #1 = entrega más cercana a la sucursal</span>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoading && <p className="py-8 text-center text-sm text-neutral-500">Calculando distancias y optimizando vueltas…</p>}

      {!isLoading && routes?.trips.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-neutral-500">
            No hay entregas con coordenadas para optimizar en esta fecha.
          </CardContent>
        </Card>
      )}

      {routes?.trips.map((trip) => (
        <Card key={trip.trip_no}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary-100 dark:bg-primary-900/30 text-primary-800 dark:text-primary-200 font-extrabold text-sm">
                {trip.trip_no}
              </span>
              <div>
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">Vuelta {trip.trip_no}</h3>
                <p className="text-[11px] text-neutral-500">{trip.stops.length} entregas · {trip.total_distance_km} km · {formatMinutes(trip.total_minutes)}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {trip.all_ready ? (
                <Badge variant="success" size="sm" dot>Todas listas</Badge>
              ) : (
                <Badge variant="warning" size="sm" dot>{trip.ready_count}/{trip.stops.length} listas</Badge>
              )}
              {trip.all_checklists_ok ? (
                <Badge variant="success" size="sm"><Check className="h-3 w-3" /> Checklists OK</Badge>
              ) : (
                <Badge variant="error" size="sm"><Lock className="h-3 w-3" /> Revisar piezas</Badge>
              )}
            </div>
          </div>
          <CardContent className="p-0">
            <ol className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {trip.stops.map((stop) => {
                const canStart = stop.ready && stop.checklist_ok;
                return (
                  <li key={stop.id} className="flex flex-col lg:flex-row lg:items-center gap-3 px-5 py-3.5">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="flex flex-col items-center shrink-0">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-extrabold text-xs tabular-nums">
                          #{stop.sequence}
                        </span>
                        <span className="text-[10px] font-semibold text-primary-700 dark:text-primary-300 mt-1">
                          Prioridad {stop.priority}
                        </span>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{stop.customer ?? 'Cliente'}</span>
                          <span className="font-mono text-xs text-neutral-500">#{formatFolio(stop.sale_id)}</span>
                          {stop.ready ? (
                            <Badge variant="success" size="sm" dot>Lista</Badge>
                          ) : (
                            <Badge variant="warning" size="sm" dot>En preparación</Badge>
                          )}
                          {stop.checklist_ok ? (
                            <Badge variant="success" size="sm" dot><PackageCheck className="h-3 w-3" /> Piezas OK</Badge>
                          ) : (
                            <Badge variant="error" size="sm" dot><ClipboardCheck className="h-3 w-3" /> Checklist pendiente</Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                          {stop.address && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.address)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-primary-700 dark:text-primary-300 hover:underline"
                            >
                              <MapPin className="h-3 w-3" /> {stop.address}
                            </a>
                          )}
                          {stop.phone && (
                            <a href={`tel:${stop.phone}`} className="inline-flex items-center gap-1 hover:text-primary-700">
                              <Phone className="h-3 w-3" /> {stop.phone}
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">{stop.detail}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-neutral-500 tabular-nums">
                          {stop.geocoded && (
                            <Badge variant="info" size="sm" dot>Ubicación investigada</Badge>
                          )}
                          <span className="inline-flex items-center gap-1"><Navigation className="h-3 w-3" /> {stop.distance_from_branch_km} km desde sucursal</span>
                          <span>+{stop.distance_from_prev_km} km desde parada anterior</span>
                          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> +{formatMinutes(stop.travel_min)} · acumulado {formatMinutes(stop.cumulative_min)}</span>
                        </div>
                      </div>
                    </div>

                    {canOperate && (
                      <div className="flex flex-wrap items-center gap-1.5 lg:justify-end shrink-0">
                        <Button
                          type="button"
                          size="xs"
                          variant={stop.ready ? 'secondary' : 'outline'}
                          onClick={() => void handleToggleReady(stop)}
                          loading={setReady.isPending}
                          leftIcon={stop.ready ? <CheckCircle2 className="h-3.5 w-3.5" /> : <PackageCheck className="h-3.5 w-3.5" />}
                        >
                          {stop.ready ? 'Marcar pendiente' : 'Marcar lista'}
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant={stop.checklist_ok ? 'outline' : 'primary'}
                          onClick={() => openChecklist(stop)}
                          leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
                        >
                          {stop.checklist_ok ? 'Ver checklist' : 'Checklist'}
                        </Button>
                        {canStart ? (
                          <Button
                            type="button"
                            size="xs"
                            onClick={() => void handleStartRoute(stop)}
                            loading={updateStatus.isPending}
                            leftIcon={<Truck className="h-3.5 w-3.5" />}
                          >
                            En ruta
                          </Button>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 px-2"
                            title="Confirma el checklist de muebles y piezas antes de iniciar la ruta"
                          >
                            <Lock className="h-3 w-3" /> Bloqueado
                          </span>
                        )}
                        <div className="flex items-center gap-1">
                          <select
                            aria-label={`Vuelta asignada para ${stop.customer ?? stop.id}`}
                            value={stop.trip_no ?? trip.trip_no}
                            onChange={(e) => void handleAssign(stop, Number(e.target.value))}
                            className="px-2 py-1 text-xs border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                          >
                            {Array.from({ length: tripOptions }, (_, i) => i + 1).map((n) => (
                              <option key={n} value={n}>Vuelta {n}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      ))}

      {routes && routes.unlocated.length > 0 && (
        <Card>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" /> Sin coordenadas ({routes.unlocated.length}) · no incluidas en la optimización
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void refetch()}
              >
                Reintentar búsqueda GPS
              </Button>
            </div>
            <ul className="text-xs text-neutral-600 dark:text-neutral-400 space-y-2">
              {routes.unlocated.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2">
                  <span>
                    <strong className="text-neutral-900 dark:text-neutral-100">#{formatFolio(s.sale_id)}</strong> · {s.customer ?? 'Cliente'} · {s.address ?? 'Sin dirección'}
                  </span>
                  {canOperate && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      leftIcon={<MapPin className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setLocatingStop(s);
                        setCoordsInput('');
                      }}
                    >
                      Fijar coords
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Modal
        isOpen={Boolean(locatingStop)}
        onClose={() => setLocatingStop(null)}
        title={`Fijar coordenadas · Folio #${formatFolio(locatingStop?.sale_id)}`}
        size="sm"
      >
        <form onSubmit={(e) => void handleSaveManualLocation(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Cliente: <strong>{locatingStop?.customer ?? 'Cliente'}</strong>
            <br />
            Dirección: {locatingStop?.address ?? 'Sin dirección'}
          </p>
          <div>
            <label htmlFor="manual-coords-input" className="block text-xs font-semibold mb-1">
              Coordenadas o enlace de Google Maps *
            </label>
            <input
              id="manual-coords-input"
              type="text"
              value={coordsInput}
              onChange={(e) => setCoordsInput(e.target.value)}
              placeholder="Ej. 27.4950, -99.5120 o URL de Google Maps"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>
          {locatingStop?.address && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locatingStop.address)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-700 dark:text-primary-400 hover:underline"
            >
              <Navigation className="h-3.5 w-3.5" /> Buscar dirección en Google Maps para copiar coordenadas
            </a>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLocatingStop(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={updateLocation.isPending}>
              Guardar ubicación
            </Button>
          </div>
        </form>
      </Modal>

      {routes && routes.trips.length > 0 && (
        <div className="nova-print-root hidden print:block bg-white p-8 text-black">
          <div className="flex items-center justify-between gap-4 mb-4 border-b-2 border-neutral-900 pb-3">
            <div>
              <h1 className="text-xl font-bold">Hoja de rutas optimizadas</h1>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#b4532a] mt-0.5">Nova Furniture · Logística de entregas</p>
            </div>
            <div className="shrink-0 rounded-xl border-2 border-neutral-900 bg-white px-3 py-1.5">
              <BrandLogo size="custom" tone="dark" svgClassName="h-16 w-auto" />
            </div>
          </div>
          <p className="text-xs mb-4">
            Sucursal: {routes.branch.address ?? 'Nova Furniture'} · {routes.total_stops} entregas · {routes.total_distance_km} km · {formatMinutes(routes.total_minutes)}
          </p>
          {routes.trips.map((trip) => (
            <section key={trip.trip_no} className="mb-5 break-inside-avoid">
              <h2 className="text-sm font-bold border-b border-black pb-1 mb-2">
                Vuelta {trip.trip_no} · {trip.total_distance_km} km · {formatMinutes(trip.total_minutes)}
              </h2>
              <ol className="text-xs space-y-1.5">
                {trip.stops.map((s) => (
                  <li key={s.id} className="flex justify-between gap-4">
                    <span>
                      <strong>#{s.sequence} (Prioridad {s.priority})</strong> · {s.customer ?? 'Cliente'} · #{formatFolio(s.sale_id)}
                      <span className="block text-neutral-600">{s.address} · {s.detail}</span>
                    </span>
                    <span className="text-right shrink-0">
                      {s.distance_from_branch_km} km · {formatMinutes(s.travel_min)}
                      <span className="block">{s.ready && s.checklist_ok ? 'LISTA' : 'PENDIENTE CHECKLIST'}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
