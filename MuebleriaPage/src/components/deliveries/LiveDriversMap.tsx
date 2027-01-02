import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Badge } from '@components/ui';
import type { DriverLocationRecord } from '@lib/types';
import { Crosshair, ExternalLink, MapPin, Minus, Plus, Store, Truck } from 'lucide-react';

interface LiveDriversMapProps {
  branch: { lat: number | null; lng: number | null; address?: string };
  drivers: DriverLocationRecord[];
  selectedDriverId: number | null;
  onSelectDriver: (userId: number) => void;
}

const TILE_SIZE = 256;

function latLngToWorld(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sin = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function formatDistance(meters: number | null | undefined) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '—';
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

export function LiveDriversMap({
  branch,
  drivers,
  selectedDriverId,
  onSelectDriver,
}: LiveDriversMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 720, h: 360 });
  const [zoom, setZoom] = useState(14);
  const [center, setCenter] = useState<{ lat: number; lng: number }>(() => {
    const firstActive = drivers.find((d) => typeof d.lat === 'number' && typeof d.lng === 'number');
    if (firstActive) return { lat: firstActive.lat!, lng: firstActive.lng! };
    if (typeof branch.lat === 'number' && typeof branch.lng === 'number') {
      return { lat: branch.lat, lng: branch.lng };
    }
    return { lat: 27.48149, lng: -99.5191 };
  });
  const [failedTiles, setFailedTiles] = useState<Record<string, boolean>>({});
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; startWorldX: number; startWorldY: number; dx: number; dy: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth || 720, h: el.clientHeight || 360 });
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const driversWithCoords = useMemo(
    () => drivers.filter((d) => typeof d.lat === 'number' && typeof d.lng === 'number'),
    [drivers]
  );

  const selectedDriver = useMemo(
    () => driversWithCoords.find((d) => d.user_id === selectedDriverId) ?? null,
    [driversWithCoords, selectedDriverId]
  );

  // Al seleccionar explícitamente un repartidor desde tarjeta, centramos en él
  useEffect(() => {
    if (selectedDriver && typeof selectedDriver.lat === 'number' && typeof selectedDriver.lng === 'number') {
      setCenter({ lat: selectedDriver.lat, lng: selectedDriver.lng });
    }
  }, [selectedDriver]);

  const handleFitAll = () => {
    const pts: { lat: number; lng: number }[] = [];
    if (typeof branch.lat === 'number' && typeof branch.lng === 'number') {
      pts.push({ lat: branch.lat, lng: branch.lng });
    }
    driversWithCoords.forEach((d) => pts.push({ lat: d.lat!, lng: d.lng! }));
    if (!pts.length) return;
    const avgLat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const avgLng = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    setCenter({ lat: avgLat, lng: avgLng });
    if (pts.length === 1) {
      setZoom(15);
      return;
    }
    const maxLatSpan = Math.max(...pts.map((p) => p.lat)) - Math.min(...pts.map((p) => p.lat));
    const maxLngSpan = Math.max(...pts.map((p) => p.lng)) - Math.min(...pts.map((p) => p.lng));
    const span = Math.max(maxLatSpan, maxLngSpan);
    if (span < 0.01) setZoom(15);
    else if (span < 0.03) setZoom(14);
    else if (span < 0.08) setZoom(13);
    else setZoom(12);
  };

  const centerWorld = latLngToWorld(center.lat, center.lng, zoom);
  const maxTileIdx = Math.pow(2, zoom) - 1;
  const startTileX = Math.floor((centerWorld.x - size.w / 2) / TILE_SIZE);
  const endTileX = Math.floor((centerWorld.x + size.w / 2) / TILE_SIZE);
  const startTileY = Math.max(0, Math.floor((centerWorld.y - size.h / 2) / TILE_SIZE));
  const endTileY = Math.min(maxTileIdx, Math.floor((centerWorld.y + size.h / 2) / TILE_SIZE));

  const tiles: { tx: number; ty: number; left: number; top: number; url: string; key: string }[] = [];
  for (let ty = startTileY; ty <= endTileY; ty += 1) {
    for (let tx = startTileX; tx <= endTileX; tx += 1) {
      const wrappedX = ((tx % (maxTileIdx + 1)) + (maxTileIdx + 1)) % (maxTileIdx + 1);
      const left = tx * TILE_SIZE - centerWorld.x + size.w / 2;
      const top = ty * TILE_SIZE - centerWorld.y + size.h / 2;
      const key = `${zoom}/${wrappedX}/${ty}`;
      tiles.push({
        tx,
        ty,
        left,
        top,
        key,
        url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
      });
    }
  }

  const projectPoint = (lat: number, lng: number) => {
    const p = latLngToWorld(lat, lng, zoom);
    return {
      left: p.x - centerWorld.x + size.w / 2,
      top: p.y - centerWorld.y + size.h / 2,
    };
  };

  const worldToLatLng = (wx: number, wy: number) => {
    const scale = TILE_SIZE * Math.pow(2, zoom);
    const lng = (wx / scale) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * wy) / scale;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return {
      lat: Math.max(-85, Math.min(85, lat)),
      lng: Math.max(-180, Math.min(180, lng)),
    };
  };

  const branchPos =
    typeof branch.lat === 'number' && typeof branch.lng === 'number'
      ? projectPoint(branch.lat, branch.lng)
      : null;

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        className="relative h-[360px] w-full overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950 select-none cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button, a')) return;
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            startWorldX: centerWorld.x,
            startWorldY: centerWorld.y,
            dx: 0,
            dy: 0,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          dragRef.current.dx = dx;
          dragRef.current.dy = dy;
          setDragOffset({ x: dx, y: dy });
        }}
        onPointerUp={() => {
          if (dragRef.current) {
            setCenter(
              worldToLatLng(
                dragRef.current.startWorldX - dragRef.current.dx,
                dragRef.current.startWorldY - dragRef.current.dy
              )
            );
            dragRef.current = null;
            setDragOffset({ x: 0, y: 0 });
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragOffset({ x: 0, y: 0 });
        }}
      >
        {/* Fondo cuadriculado de respaldo si los mosaicos tardan o están bloqueados */}
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,.25) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div
          className="absolute inset-0"
          style={{
            transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
            willChange: dragOffset.x !== 0 || dragOffset.y !== 0 ? 'transform' : undefined,
          }}
        >
        {/* Mosaicos OpenStreetMap */}
        {tiles.map((t) =>
          failedTiles[t.key] ? null : (
            <img
              key={t.key}
              src={t.url}
              alt=""
              role="presentation"
              draggable={false}
              onError={() => setFailedTiles((prev) => ({ ...prev, [t.key]: true }))}
              className="absolute pointer-events-none max-w-none dark:brightness-90 dark:contrast-110"
              style={{
                width: TILE_SIZE,
                height: TILE_SIZE,
                left: t.left,
                top: t.top,
              }}
            />
          )
        )}

        {/* Pin de Sucursal */}
        {branchPos && (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
            style={{ left: branchPos.left, top: branchPos.top }}
          >
            <div className="flex flex-col items-center">
              <span className="rounded-full bg-neutral-900 text-white px-2 py-0.5 text-[10px] font-bold shadow-md mb-1 whitespace-nowrap">
                Sucursal
              </span>
              <span className="h-8 w-8 rounded-full bg-[#b4532a] text-white border-2 border-white shadow-lg flex items-center justify-center">
                <Store className="h-4 w-4" />
              </span>
            </div>
          </div>
        )}

        {/* Pines de repartidores */}
        {driversWithCoords.map((driver) => {
          const pos = projectPoint(driver.lat!, driver.lng!);
          const isSelected = selectedDriverId === driver.user_id;
          return (
            <button
              key={driver.user_id}
              type="button"
              onClick={() => onSelectDriver(driver.user_id)}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 group focus:outline-none"
              style={{ left: pos.left, top: pos.top }}
              title={`${driver.user_name} (${driver.tracking ? 'En vivo' : 'Detenido'})`}
            >
              <div className="flex flex-col items-center">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold shadow-md mb-1 whitespace-nowrap border ${
                    driver.tracking
                      ? 'bg-emerald-700 text-white border-emerald-400'
                      : 'bg-neutral-800 text-neutral-200 border-neutral-600'
                  } ${isSelected ? 'ring-2 ring-amber-400' : ''}`}
                >
                  {driver.user_name}
                  {driver.delivery_id ? ` · #${driver.delivery_id}` : ''}
                </span>
                <span className="relative flex h-9 w-9 items-center justify-center">
                  {driver.tracking && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  )}
                  <span
                    className={`relative h-8 w-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center transition-transform group-hover:scale-110 ${
                      driver.tracking ? 'bg-emerald-600 text-white' : 'bg-neutral-600 text-white'
                    }`}
                  >
                    <Truck className="h-4 w-4" />
                  </span>
                </span>
              </div>
            </button>
          );
        })}
        </div>

        {/* Controles superiores */}
        <div className="absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 dark:bg-neutral-900/90 backdrop-blur px-3 py-1 text-[11px] font-bold text-neutral-800 dark:text-neutral-100 shadow border border-neutral-200/80 dark:border-neutral-700">
            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
            {driversWithCoords.filter((d) => d.tracking).length} en vivo · {driversWithCoords.length} con GPS
          </span>
        </div>

        {/* Controles de zoom y ajuste */}
        <div className="absolute top-3 right-3 z-30 flex flex-col gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
            aria-label="Acercar mapa"
            className="h-8 w-8 p-0 bg-white/95 dark:bg-neutral-900/95 shadow"
          >
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setZoom((z) => Math.max(10, z - 1))}
            aria-label="Alejar mapa"
            className="h-8 w-8 p-0 bg-white/95 dark:bg-neutral-900/95 shadow"
          >
            <Minus className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleFitAll}
            title="Centrar todos los puntos"
            aria-label="Centrar todos los puntos"
            className="h-8 w-8 p-0 bg-white/95 dark:bg-neutral-900/95 shadow"
          >
            <Crosshair className="h-4 w-4" />
          </Button>
        </div>

        {/* Tarjeta de detalle del repartidor seleccionado */}
        {selectedDriver && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 z-30 rounded-xl bg-white/95 dark:bg-neutral-900/95 backdrop-blur border border-neutral-200 dark:border-neutral-700 p-3 shadow-xl space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-primary-700" />
                {selectedDriver.user_name}
              </strong>
              <Badge variant={selectedDriver.tracking ? 'success' : 'neutral'} size="sm">
                {selectedDriver.tracking ? 'En vivo' : 'Detenido'}
              </Badge>
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
              {selectedDriver.delivery_id
                ? `Entrega #${selectedDriver.delivery_id}${selectedDriver.delivery_customer ? ` · ${selectedDriver.delivery_customer}` : ''}`
                : selectedDriver.returning_to_branch
                  ? 'Regresando a sucursal'
                  : selectedDriver.stopped_reason ?? 'Sin entrega activa'}
            </p>
            <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-1">
              <span>Sucursal: {formatDistance(selectedDriver.distance_to_branch_m)}</span>
              <a
                href={`https://www.google.com/maps?q=${selectedDriver.lat},${selectedDriver.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary-700 dark:text-primary-400 hover:underline"
              >
                Google Maps <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Selector rápido */}
      {(driversWithCoords.length > 0 || (typeof branch.lat === 'number' && typeof branch.lng === 'number')) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-neutral-500 font-medium">Centrar mapa en:</span>
          {typeof branch.lat === 'number' && typeof branch.lng === 'number' && (
            <button
              type="button"
              onClick={() => {
                setCenter({ lat: branch.lat!, lng: branch.lng! });
                setZoom(16);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 border border-[#b4532a]/40 bg-[#b4532a]/10 text-[#b4532a] dark:text-amber-300 text-xs font-semibold hover:bg-[#b4532a]/20 transition-colors"
            >
              <Store className="h-3 w-3" />
              Ir a sucursal
            </button>
          )}
          {driversWithCoords.map((d) => (
            <button
              key={d.user_id}
              type="button"
              onClick={() => {
                onSelectDriver(d.user_id);
                setCenter({ lat: d.lat!, lng: d.lng! });
                setZoom(15);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 border text-xs font-semibold transition-colors ${
                selectedDriverId === d.user_id
                  ? 'border-primary-700 bg-primary-700 text-white'
                  : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${d.tracking ? 'bg-emerald-400' : 'bg-neutral-400'}`} />
              {d.user_name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
