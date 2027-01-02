import { useEffect, useMemo, useRef, useState } from 'react';
import type { FurnitureSpec3D, ProductRecord } from '@lib/types';
import { inferShape3D, resolveDimensionsCm } from './furnitureBuilder';
import { renderSoftwareFurnitureFrame } from './software3DRenderer';
import { Button } from '@components/ui/Button';
import { Ruler, RotateCw, Camera, User, Image as ImageIcon, Grid, Columns, ZoomIn, ZoomOut, Sparkles } from 'lucide-react';
import { cn } from '@lib/utils/cn';

interface Furniture3DViewerProps {
  product: Partial<ProductRecord>;
  aiSpec?: FurnitureSpec3D | null;
  className?: string;
  heightClassName?: string;
  showControls?: boolean;
}

export function Furniture3DViewer({
  product,
  aiSpec = null,
  className,
  heightClassName = 'h-[430px]',
  showControls = true,
}: Furniture3DViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const cameraRef = useRef<{ yaw: number; pitch: number; zoom: number }>({
    yaw: 0.62,
    pitch: 0.36,
    zoom: 1,
  });

  const [showDimensions, setShowDimensions] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showHumanRef, setShowHumanRef] = useState(false);
  const [applyPhotoTexture, setApplyPhotoTexture] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showPhotoBackdrop, setShowPhotoBackdrop] = useState(false);
  const [splitPhotoView, setSplitPhotoView] = useState(false);

  const shape = inferShape3D({
    shape_3d: product.shape_3d,
    category: product.category,
    name: product.name ?? 'Mueble',
  });
  const dims = useMemo(
    () =>
      resolveDimensionsCm(
        { width_cm: product.width_cm, height_cm: product.height_cm, depth_cm: product.depth_cm },
        shape
      ),
    [product.width_cm, product.height_cm, product.depth_cm, shape]
  );

  // Always mount the rock-solid Z-Buffer Studio HD canvas
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = container.clientWidth || 640;
    const ch = container.clientHeight || 420;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.dataset.cw = String(cw);
    canvas.dataset.ch = String(ch);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);
    canvasRef.current = canvas;

    return () => {
      canvasRef.current = null;
    };
  }, [splitPhotoView]);

  useEffect(() => {
    const container = mountRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let disposed = false;

    const draw = (interactive = false) => {
      renderSoftwareFurnitureFrame(
        canvas,
        {
          id: product.id,
          name: product.name,
          shape_3d: product.shape_3d,
          category: product.category,
          color_hex: product.color_hex,
          spec_3d: product.spec_3d,
          width_cm: dims.widthCm,
          height_cm: dims.heightCm,
          depth_cm: dims.depthCm,
        },
        {
          yaw: cameraRef.current.yaw,
          pitch: cameraRef.current.pitch,
          zoom: cameraRef.current.zoom,
          showDimensions,
          showHumanRef,
          showGrid,
          showPhotoBackdrop,
          applyPhotoTexture,
          photoImg: photoImgRef.current,
          aiSpec: aiSpec ?? product.spec_3d ?? null,
          interactive,
        }
      );
    };

    if (product.image_url) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!disposed) {
          photoImgRef.current = img;
          draw(false);
        }
      };
      img.src = product.image_url;
    } else {
      photoImgRef.current = null;
    }

    draw(false);

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      cameraRef.current.yaw += (e.clientX - lastX) * 0.01;
      cameraRef.current.pitch = Math.max(0.08, Math.min(1.35, cameraRef.current.pitch + (e.clientY - lastY) * 0.008));
      lastX = e.clientX;
      lastY = e.clientY;
      draw(true);
    };
    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      draw(false);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraRef.current.zoom = Math.max(0.55, Math.min(2.2, cameraRef.current.zoom - e.deltaY * 0.001));
      draw(false);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    if (autoRotate) {
      const spin = () => {
        cameraRef.current.yaw += 0.01;
        draw(true);
        rafId = requestAnimationFrame(spin);
      };
      rafId = requestAnimationFrame(spin);
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const cw = container.clientWidth || 640;
            const ch = container.clientHeight || 420;
            canvas.width = Math.round(cw * dpr);
            canvas.height = Math.round(ch * dpr);
            canvas.dataset.cw = String(cw);
            canvas.dataset.ch = String(ch);
            draw(false);
          })
        : null;
    resizeObserver?.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [
    product.id,
    product.name,
    product.shape_3d,
    product.category,
    product.color_hex,
    product.image_url,
    product.spec_3d,
    aiSpec,
    dims,
    showDimensions,
    showHumanRef,
    applyPhotoTexture,
    showGrid,
    showPhotoBackdrop,
    autoRotate,
    splitPhotoView,
  ]);

  const redrawWithCamera = (next: Partial<{ yaw: number; pitch: number; zoom: number }>) => {
    cameraRef.current = { ...cameraRef.current, ...next };
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderSoftwareFurnitureFrame(
      canvas,
      {
        id: product.id,
        name: product.name,
        shape_3d: product.shape_3d,
        category: product.category,
        color_hex: product.color_hex,
        spec_3d: product.spec_3d,
        width_cm: dims.widthCm,
        height_cm: dims.heightCm,
        depth_cm: dims.depthCm,
      },
      {
        yaw: cameraRef.current.yaw,
        pitch: cameraRef.current.pitch,
        zoom: cameraRef.current.zoom,
        showDimensions,
        showHumanRef,
        showGrid,
        showPhotoBackdrop,
        applyPhotoTexture,
        photoImg: photoImgRef.current,
        aiSpec: aiSpec ?? product.spec_3d ?? null,
        interactive: false,
      }
    );
  };

  const setCameraPreset = (preset: 'iso' | 'front' | 'side' | 'top') => {
    if (preset === 'front') redrawWithCamera({ yaw: 0, pitch: 0.16, zoom: 1 });
    else if (preset === 'side') redrawWithCamera({ yaw: Math.PI / 2, pitch: 0.16, zoom: 1 });
    else if (preset === 'top') redrawWithCamera({ yaw: 0, pitch: 1.35, zoom: 1 });
    else redrawWithCamera({ yaw: 0.62, pitch: 0.36, zoom: 1 });
  };

  const handleZoom = (direction: 'in' | 'out') => {
    const nextZoom =
      direction === 'in'
        ? Math.min(2.2, cameraRef.current.zoom + 0.15)
        : Math.max(0.55, cameraRef.current.zoom - 0.15);
    redrawWithCamera({ zoom: nextZoom });
  };

  const handleSnapshot = () => {
    const dataUrl = canvasRef.current?.toDataURL('image/png');
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${product.sku ?? 'mueble'}-3d.png`;
    a.click();
  };

  const volumeM3 = ((dims.widthCm / 100) * (dims.heightCm / 100) * (dims.depthCm / 100)).toFixed(2);
  const customPartsCount = (aiSpec ?? product.spec_3d)?.parts?.length ?? 0;

  return (
    <div className={cn('relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-gradient-to-b from-[#fcf9f3] to-[#eae0d0] dark:from-[#211b17] dark:to-[#15110f]', className)}>
      <div className={cn('grid', splitPhotoView && product.image_url ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1')}>
        <div className="relative">
          <div ref={mountRef} className={cn('w-full cursor-grab active:cursor-grabbing', heightClassName)} />

          {/* Top-left spec & engine pills */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 pointer-events-none">
            <span className="px-2.5 py-1 rounded-full bg-white/92 dark:bg-neutral-900/90 backdrop-blur text-[11px] font-semibold text-neutral-800 dark:text-neutral-100 shadow-xs border border-neutral-200 dark:border-neutral-700 tabular-nums">
              {dims.widthCm} × {dims.heightCm} × {dims.depthCm} cm ({volumeM3} m³)
            </span>
            {product.material && (
              <span className="px-2.5 py-1 rounded-full bg-white/92 dark:bg-neutral-900/90 backdrop-blur text-[11px] text-neutral-700 dark:text-neutral-200 shadow-xs border border-neutral-200 dark:border-neutral-700">
                {product.material}
              </span>
            )}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-900/80 text-white text-[10px] font-medium backdrop-blur">
              <Sparkles className="h-2.5 w-2.5 text-primary-400" />
              {customPartsCount > 0 ? `Modelo Foto 3D (${customPartsCount} piezas)` : 'Motor Z-Buffer HD'}
            </span>
          </div>

          {product.image_url && !splitPhotoView && (
            <button
              type="button"
              onClick={() => setSplitPhotoView(true)}
              title="Clic para comparar Foto vs 3D lado a lado"
              className="hidden sm:block absolute top-3 right-3 w-28 rounded-xl overflow-hidden border-2 border-white dark:border-neutral-700 shadow-md bg-white dark:bg-neutral-900 hover:scale-105 transition-transform"
            >
              <img src={product.image_url} alt={product.name ?? 'Foto del mueble'} className="w-full h-16 object-cover" />
              <p className="text-[10px] font-semibold text-center py-0.5 text-neutral-700 dark:text-neutral-200 bg-white dark:bg-neutral-900">Foto · Comparar</p>
            </button>
          )}
        </div>

        {splitPhotoView && product.image_url && (
          <div className={cn('relative bg-[#ede5d8] dark:bg-[#191512] border-t md:border-t-0 md:border-l border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center p-4', heightClassName)}>
            <img
              src={product.image_url}
              alt={product.name ?? 'Foto del mueble'}
              className="max-h-[82%] max-w-full rounded-xl object-contain shadow-md border border-white dark:border-neutral-700"
            />
            <div className="mt-2.5 flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
              <span className="font-semibold">Fotografía de referencia</span>
              <span>·</span>
              <span className="font-mono">{dims.widthCm}×{dims.heightCm}×{dims.depthCm} cm</span>
            </div>
          </div>
        )}
      </div>

      {showControls && (
        <div className="px-3 py-2.5 bg-white/95 dark:bg-neutral-900/95 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" size="xs" variant={showDimensions ? 'primary' : 'outline'} leftIcon={<Ruler className="h-3.5 w-3.5" />} onClick={() => setShowDimensions((v) => !v)}>
              Medidas
            </Button>
            <Button type="button" size="xs" variant={showHumanRef ? 'primary' : 'outline'} leftIcon={<User className="h-3.5 w-3.5" />} onClick={() => setShowHumanRef((v) => !v)}>
              Escala 1.75m
            </Button>
            <Button type="button" size="xs" variant={autoRotate ? 'primary' : 'outline'} leftIcon={<RotateCw className="h-3.5 w-3.5" />} onClick={() => setAutoRotate((v) => !v)}>
              Girar
            </Button>
            <Button type="button" size="xs" variant={showGrid ? 'secondary' : 'ghost'} leftIcon={<Grid className="h-3.5 w-3.5" />} onClick={() => setShowGrid((v) => !v)}>
              Malla
            </Button>
            {product.image_url && (
              <>
                <Button type="button" size="xs" variant={splitPhotoView ? 'primary' : 'outline'} leftIcon={<Columns className="h-3.5 w-3.5" />} onClick={() => setSplitPhotoView((v) => !v)}>
                  3D + Foto
                </Button>
                <Button type="button" size="xs" variant={applyPhotoTexture ? 'primary' : 'outline'} leftIcon={<ImageIcon className="h-3.5 w-3.5" />} onClick={() => setApplyPhotoTexture((v) => !v)}>
                  Textura
                </Button>
                <Button type="button" size="xs" variant={showPhotoBackdrop ? 'secondary' : 'ghost'} onClick={() => setShowPhotoBackdrop((v) => !v)}>
                  Atril
                </Button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <Button type="button" size="xs" variant="ghost" onClick={() => setCameraPreset('front')}>Frontal</Button>
            <Button type="button" size="xs" variant="ghost" onClick={() => setCameraPreset('side')}>Lateral</Button>
            <Button type="button" size="xs" variant="ghost" onClick={() => setCameraPreset('top')}>Superior</Button>
            <Button type="button" size="xs" variant="ghost" onClick={() => setCameraPreset('iso')}>3D</Button>
            <Button type="button" size="xs" variant="ghost" onClick={() => handleZoom('in')} aria-label="Acercar">
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="xs" variant="ghost" onClick={() => handleZoom('out')} aria-label="Alejar">
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="xs" variant="outline" leftIcon={<Camera className="h-3.5 w-3.5" />} onClick={handleSnapshot}>
              PNG
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
