import { useEffect, useRef, useState } from 'react';
import type { ProductRecord } from '@lib/types';
import { renderSoftwareRoomFrame } from './software3DRenderer';
import { Button } from '@components/ui/Button';
import { ZoomIn, ZoomOut, RotateCcw, Eye } from 'lucide-react';

export interface PlacedRoomItem {
  uid: string;
  product: ProductRecord;
  x: number;
  z: number;
  rotationDeg: number;
}

interface RoomPlanner3DProps {
  roomWidthM: number;
  roomDepthM: number;
  finishKey: string;
  items: PlacedRoomItem[];
  selectedUid: string | null;
  onSelectUid: (uid: string) => void;
  onMoveItem: (uid: string, x: number, z: number) => void;
}

export function RoomPlanner3D({
  roomWidthM,
  roomDepthM,
  finishKey,
  items,
  selectedUid,
  onSelectUid,
  onMoveItem,
}: RoomPlanner3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelectUid);
  const onMoveRef = useRef(onMoveItem);
  onSelectRef.current = onSelectUid;
  onMoveRef.current = onMoveItem;

  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState<'3d' | 'top'>('3d');
  const [angles, setAngles] = useState({ yaw: 0.56, pitch: 0.48 });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = container.clientWidth || 720;
    const height = container.clientHeight || 470;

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

    let yaw = viewMode === 'top' ? 0 : angles.yaw;
    let pitch = viewMode === 'top' ? 1.48 : angles.pitch;
    let curZoom = zoom;
    let mode: 'idle' | 'orbit' | 'drag-item' = 'idle';
    let draggingUid: string | null = null;
    let dragOffset = { x: 0, z: 0 };
    let downPos = { x: 0, y: 0 };
    let last = { x: 0, y: 0 };

    // Keep live copy during drag so rendering is 60fps smooth without waiting for React state commit
    let localItems = items.map((i) => ({ ...i }));

    const draw = () =>
      renderSoftwareRoomFrame(
        canvas,
        roomWidthM,
        roomDepthM,
        localItems,
        selectedUid,
        yaw,
        pitch,
        curZoom,
        finishKey
      );

    let frameInfo = draw();

    const onDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      downPos = { x: e.clientX, y: e.clientY };
      last = { x: e.clientX, y: e.clientY };

      const hit = frameInfo.hits.find((h) => Math.hypot(px - h.cx, py - h.cy) <= h.radius);
      if (hit) {
        mode = 'drag-item';
        draggingUid = hit.uid;
        onSelectRef.current(hit.uid);
        const target = localItems.find((i) => i.uid === hit.uid);
        const floorPt = frameInfo.screenToFloor(px, py);
        if (target) {
          dragOffset = { x: target.x - floorPt.x, z: target.z - floorPt.z };
        }
      } else {
        mode = 'orbit';
      }
    };

    const onMove = (e: PointerEvent) => {
      if (mode === 'idle') return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (mode === 'drag-item' && draggingUid) {
        const floorPt = frameInfo.screenToFloor(px, py);
        const rawX = floorPt.x + dragOffset.x;
        const rawZ = floorPt.z + dragOffset.z;
        const snappedX = Math.max(
          -roomWidthM / 2 + 0.25,
          Math.min(roomWidthM / 2 - 0.25, Math.round(rawX * 10) / 10)
        );
        const snappedZ = Math.max(
          -roomDepthM / 2 + 0.25,
          Math.min(roomDepthM / 2 - 0.25, Math.round(rawZ * 10) / 10)
        );
        localItems = localItems.map((it) =>
          it.uid === draggingUid ? { ...it, x: snappedX, z: snappedZ } : it
        );
        frameInfo = draw();
      } else if (mode === 'orbit') {
        yaw += (e.clientX - last.x) * 0.008;
        pitch = Math.max(0.18, Math.min(1.48, pitch + (e.clientY - last.y) * 0.006));
        last = { x: e.clientX, y: e.clientY };
        frameInfo = draw();
      }
    };

    const onUp = (e: PointerEvent) => {
      if (mode === 'drag-item' && draggingUid) {
        const movedDist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        const updated = localItems.find((i) => i.uid === draggingUid);
        if (updated && movedDist > 3) {
          onMoveRef.current(draggingUid, updated.x, updated.z);
        }
      }
      mode = 'idle';
      draggingUid = null;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      curZoom = Math.max(0.6, Math.min(2.0, Number((curZoom - e.deltaY * 0.001).toFixed(2))));
      setZoom(curZoom);
      frameInfo = draw();
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const nextDpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = container.clientWidth || 720;
      const ch = container.clientHeight || 470;
      canvas.width = Math.round(cw * nextDpr);
      canvas.height = Math.round(ch * nextDpr);
      canvas.dataset.cw = String(cw);
      canvas.dataset.ch = String(ch);
      frameInfo = draw();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [roomWidthM, roomDepthM, finishKey, items, selectedUid, zoom, viewMode, angles]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-[#f4efe8]">
      <div ref={mountRef} className="w-full h-[470px] cursor-grab active:cursor-grabbing" />

      {/* Floating view controls */}
      <div className="absolute top-3 right-3 flex items-center gap-1 bg-white/92 dark:bg-neutral-900/92 backdrop-blur px-2 py-1 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-xs">
        <Button
          type="button"
          size="xs"
          variant={viewMode === '3d' ? 'primary' : 'ghost'}
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => setViewMode('3d')}
        >
          3D
        </Button>
        <Button
          type="button"
          size="xs"
          variant={viewMode === 'top' ? 'primary' : 'ghost'}
          onClick={() => setViewMode('top')}
        >
          Planta
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))} aria-label="Acercar">
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))} aria-label="Alejar">
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => {
            setZoom(1);
            setViewMode('3d');
            setAngles({ yaw: 0.56, pitch: 0.48 });
          }}
          aria-label="Reiniciar vista"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="px-4 py-2.5 bg-white/95 dark:bg-neutral-900/95 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400">
        <span>
          Habitación: <strong className="text-neutral-900 dark:text-neutral-100">{roomWidthM.toFixed(1)}m × {roomDepthM.toFixed(1)}m</strong> ({(roomWidthM * roomDepthM).toFixed(1)} m²)
        </span>
        <span>Arrastra un mueble directamente para moverlo · Arrastra el fondo para rotar la habitación</span>
      </div>
    </div>
  );
}
