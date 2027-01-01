import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProductRecord } from '@lib/types';
import { renderSoftwareWarehouseFrame } from './software3DRenderer';
import { Button } from '@components/ui/Button';
import { mxn } from '@lib/utils/format';
import { ZoomIn, ZoomOut, RotateCcw, Layers, MapPin } from 'lucide-react';

interface Warehouse3DSceneProps {
  products: ProductRecord[];
  selectedId: number | null;
  onSelectProduct: (product: ProductRecord) => void;
}

export function Warehouse3DScene({ products, selectedId, onSelectProduct }: Warehouse3DSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelectProduct);
  onSelectRef.current = onSelectProduct;

  const [statusFilter, setStatusFilter] = useState<'all' | 'low' | 'out'>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('');
  const [showRacks, setShowRacks] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [cameraAngles, setCameraAngles] = useState({ yaw: 0.62, pitch: 0.52 });
  const [hoveredProduct, setHoveredProduct] = useState<ProductRecord | null>(null);

  const zones = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.zone) set.add(p.zone);
    });
    return [...set].sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (zoneFilter && p.zone !== zoneFilter) return false;
      if (statusFilter === 'low') return p.stock < p.min_stock;
      if (statusFilter === 'out') return p.available <= 0;
      return true;
    });
  }, [products, zoneFilter, statusFilter]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef({ filteredProducts, selectedId, showRacks });
  sceneRef.current = { filteredProducts, selectedId, showRacks };
  const viewRef = useRef({ yaw: 0.62, pitch: 0.52, zoom: 1, hoveredId: null as number | null });
  const hitsRef = useRef<ReturnType<typeof renderSoftwareWarehouseFrame>>([]);

  const drawScene = () => {
    const canvas = canvasRef.current;
    if (!canvas) return [];
    const { filteredProducts: list, selectedId: sel, showRacks: racks } = sceneRef.current;
    const { yaw, pitch, zoom: z, hoveredId } = viewRef.current;
    hitsRef.current = renderSoftwareWarehouseFrame(canvas, list, sel, hoveredId, yaw, pitch, z, racks);
    return hitsRef.current;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.dataset.cw = String(width);
    canvas.dataset.ch = String(height);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);
    canvasRef.current = canvas;

    let dragging = false;
    let downPos = { x: 0, y: 0 };
    let last = { x: 0, y: 0 };

    drawScene();

    const onDown = (e: PointerEvent) => {
      dragging = true;
      downPos = { x: e.clientX, y: e.clientY };
      last = { x: e.clientX, y: e.clientY };
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (dragging) {
        viewRef.current.yaw += (e.clientX - last.x) * 0.008;
        viewRef.current.pitch = Math.max(0.18, Math.min(1.22, viewRef.current.pitch + (e.clientY - last.y) * 0.006));
        last = { x: e.clientX, y: e.clientY };
        drawScene();
        return;
      }

      const hit = hitsRef.current.find((h) => Math.hypot(px - h.cx, py - h.cy) <= h.radius);
      const nextHoverId = hit?.product.id ?? null;
      if (nextHoverId !== viewRef.current.hoveredId) {
        viewRef.current.hoveredId = nextHoverId;
        setHoveredProduct(hit?.product ?? null);
        drawScene();
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) <= 6) {
        const rect = canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const hit = hitsRef.current.find((h) => Math.hypot(px - h.cx, py - h.cy) <= h.radius);
        if (hit) onSelectRef.current(hit.product);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const nextZoom = Math.max(0.65, Math.min(2.2, Number((viewRef.current.zoom - e.deltaY * 0.001).toFixed(2))));
      viewRef.current.zoom = nextZoom;
      setZoom(nextZoom);
      drawScene();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const nextDpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = container.clientWidth || 720;
      const ch = container.clientHeight || 480;
      canvas.width = Math.round(cw * nextDpr);
      canvas.height = Math.round(ch * nextDpr);
      canvas.dataset.cw = String(cw);
      canvas.dataset.ch = String(ch);
      drawScene();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvasRef.current = null;
    };
  }, []);

  useEffect(() => {
    viewRef.current.zoom = zoom;
    drawScene();
  }, [filteredProducts, selectedId, showRacks, zoom]);

  useEffect(() => {
    viewRef.current.yaw = cameraAngles.yaw;
    viewRef.current.pitch = cameraAngles.pitch;
    drawScene();
  }, [cameraAngles]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-neutral-800 bg-[#1a1715]">
      {/* Top interactive toolbar */}
      <div className="px-4 py-2.5 bg-neutral-900/95 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="xs" variant={statusFilter === 'all' ? 'primary' : 'ghost'} onClick={() => setStatusFilter('all')}>
            Todos ({products.length})
          </Button>
          <Button type="button" size="xs" variant={statusFilter === 'low' ? 'primary' : 'ghost'} onClick={() => setStatusFilter('low')}>
            Stock bajo
          </Button>
          <Button type="button" size="xs" variant={statusFilter === 'out' ? 'primary' : 'ghost'} onClick={() => setStatusFilter('out')}>
            Agotados
          </Button>
          {zones.length > 0 && (
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              aria-label="Filtrar por zona de bodega"
              className="ml-1 px-2.5 py-1 text-xs rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-200"
            >
              <option value="">Todas las zonas</option>
              {zones.map((z) => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" size="xs" variant={showRacks ? 'secondary' : 'ghost'} leftIcon={<Layers className="h-3.5 w-3.5" />} onClick={() => setShowRacks((v) => !v)}>
            Racks
          </Button>
          <Button type="button" size="xs" variant="ghost" onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))} aria-label="Acercar">
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" size="xs" variant="ghost" onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))} aria-label="Alejar">
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            onClick={() => {
              setZoom(1);
              setCameraAngles({ yaw: 0.62, pitch: 0.52 });
            }}
            aria-label="Reiniciar cámara"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="relative">
        <div ref={mountRef} className="w-full h-[490px] cursor-grab active:cursor-grabbing" />

        {/* Hover HUD card */}
        {hoveredProduct && (
          <div className="pointer-events-none absolute top-3 left-3 max-w-xs rounded-xl bg-neutral-900/92 backdrop-blur border border-primary-600/50 p-3 text-white shadow-xl">
            <div className="flex items-center justify-between gap-2 text-[11px] text-primary-300 font-mono">
              <span>{hoveredProduct.sku}</span>
              {hoveredProduct.zone && (
                <span className="inline-flex items-center gap-1 text-neutral-300">
                  <MapPin className="h-3 w-3" /> {hoveredProduct.zone}
                </span>
              )}
            </div>
            <p className="font-semibold text-sm mt-0.5">{hoveredProduct.name}</p>
            <div className="mt-1.5 flex items-center gap-3 text-xs text-neutral-300 tabular-nums">
              <span>Stock: <strong className="text-white">{hoveredProduct.stock}</strong></span>
              <span>Apartado: <strong className="text-blue-300">{hoveredProduct.reserved}</strong></span>
              <span>Disp: <strong className="text-emerald-300">{hoveredProduct.available}</strong></span>
            </div>
            <p className="mt-1 text-xs font-bold text-primary-300 tabular-nums">{mxn(hoveredProduct.price_cash)}</p>
          </div>
        )}
      </div>

      <div className="px-4 py-2.5 bg-neutral-900/95 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Stock sano</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Stock bajo</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Sin disponible</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Cubos azules = Apartado</span>
        </div>
        <span className="text-neutral-400">Arrastra para rotar · Rueda para zoom · Clic en un mueble para seleccionarlo</span>
      </div>
    </div>
  );
}
