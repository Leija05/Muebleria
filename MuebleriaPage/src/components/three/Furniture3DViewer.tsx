import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ProductRecord } from '@lib/types';
import {
  buildDimensionOverlay,
  buildFurnitureGroup,
  buildHumanScaleFigure,
  inferShape3D,
  resolveDimensionsCm,
} from './furnitureBuilder';
import { canRenderWebGL } from './proceduralTextures';
import { renderSoftwareFurnitureFrame } from './software3DRenderer';
import { Button } from '@components/ui/Button';
import { Ruler, RotateCw, Camera, User, Image as ImageIcon, Grid, Columns, ZoomIn, ZoomOut, Sparkles } from 'lucide-react';
import { cn } from '@lib/utils/cn';

interface Furniture3DViewerProps {
  product: Partial<ProductRecord>;
  className?: string;
  heightClassName?: string;
  showControls?: boolean;
}

export function Furniture3DViewer({
  product,
  className,
  heightClassName = 'h-[430px]',
  showControls = true,
}: Furniture3DViewerProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<{ yaw: number; pitch: number; zoom: number }>({
    yaw: 0.62,
    pitch: 0.36,
    zoom: 1,
  });
  const webglControlRef = useRef<{
    setPreset: (preset: 'iso' | 'front' | 'side' | 'top') => void;
    zoomBy: (factor: number) => void;
  } | null>(null);

  const webglCapable = useMemo(() => canRenderWebGL(), []);
  const [engineMode, setEngineMode] = useState<'webgl' | 'hd'>(() => (webglCapable ? 'webgl' : 'hd'));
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

  // WebGL PBR Engine
  useEffect(() => {
    if (engineMode !== 'webgl') return;
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let controls: OrbitControls | null = null;
    let rafId = 0;

    try {
      const cw = container.clientWidth || 640;
      const ch = container.clientHeight || 420;
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(cw, ch);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(canvas);
      canvasRef.current = canvas;

      const scene = new THREE.Scene();

      try {
        pmrem = new THREE.PMREMGenerator(renderer);
        envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = envRT.texture;
      } catch {
        // Environment map optional; studio lights still illuminate scene
      }

      const maxSpan = Math.max(dims.widthCm, dims.heightCm, dims.depthCm) / 100;
      const radius = Math.max(1.8, maxSpan * 1.65);

      const camera = new THREE.PerspectiveCamera(38, cw / Math.max(1, ch), 0.1, 40);
      camera.position.set(
        radius * Math.sin(cameraRef.current.yaw) * Math.cos(cameraRef.current.pitch),
        radius * Math.sin(cameraRef.current.pitch) + 0.35,
        radius * Math.cos(cameraRef.current.yaw) * Math.cos(cameraRef.current.pitch)
      );

      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = Math.max(1.0, maxSpan * 0.9);
      controls.maxDistance = Math.max(5.5, maxSpan * 4.5);
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 1.8;
      controls.target.set(0, Math.max(0.32, (dims.heightCm / 100) * 0.42), 0);
      controls.update();

      // Studio lighting rig
      const hemi = new THREE.HemisphereLight('#fffaf2', '#d7cbb8', 0.85);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#fff8ee', 2.2);
      keyLight.position.set(3.2, 5.2, 2.8);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      const shadowBound = Math.max(2.2, maxSpan * 1.3);
      keyLight.shadow.camera.left = -shadowBound;
      keyLight.shadow.camera.right = shadowBound;
      keyLight.shadow.camera.top = shadowBound;
      keyLight.shadow.camera.bottom = -shadowBound;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#dfe8f6', 0.65);
      fillLight.position.set(-3.4, 2.4, -2.2);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight('#ffeedb', 0.5);
      rimLight.position.set(0, 2.0, -4.0);
      scene.add(rimLight);

      // Soft studio floor + optional grid
      const shadowFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ opacity: 0.16 })
      );
      shadowFloor.rotation.x = -Math.PI / 2;
      shadowFloor.receiveShadow = true;
      scene.add(shadowFloor);

      if (showGrid) {
        const grid = new THREE.GridHelper(6, 12, '#c89b82', '#dfd2c2');
        grid.position.y = 0.002;
        scene.add(grid);
      }

      let furnitureGroup = buildFurnitureGroup(shape, dims, { colorHex: product.color_hex });
      scene.add(furnitureGroup);

      if (showDimensions) {
        scene.add(buildDimensionOverlay(dims));
      }

      if (showHumanRef) {
        const fig = buildHumanScaleFigure();
        fig.position.set(-dims.widthCm / 200 - 0.58, 0, 0);
        scene.add(fig);
      }

      if (product.image_url && (applyPhotoTexture || showPhotoBackdrop)) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(product.image_url, (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          if (applyPhotoTexture) {
            scene.remove(furnitureGroup);
            furnitureGroup = buildFurnitureGroup(shape, dims, {
              colorHex: product.color_hex,
              texture: tex,
            });
            scene.add(furnitureGroup);
          }
          if (showPhotoBackdrop) {
            const frame = new THREE.Mesh(
              new THREE.BoxGeometry(1.12, 0.82, 0.03),
              new THREE.MeshStandardMaterial({ color: '#2e2a27', roughness: 0.6 })
            );
            const photoMesh = new THREE.Mesh(
              new THREE.PlaneGeometry(1.04, 0.74),
              new THREE.MeshBasicMaterial({ map: tex })
            );
            photoMesh.position.z = 0.018;
            const easel = new THREE.Group();
            easel.add(frame, photoMesh);
            easel.position.set(-dims.widthCm / 200 - 0.88, 0.82, -dims.depthCm / 200 - 0.3);
            easel.rotation.y = 0.35;
            scene.add(easel);
          }
        });
      }

      const targetY = Math.max(0.32, (dims.heightCm / 100) * 0.42);
      webglControlRef.current = {
        setPreset: (preset) => {
          if (!controls) return;
          if (preset === 'front') camera.position.set(0, targetY + 0.45, radius);
          else if (preset === 'side') camera.position.set(radius, targetY + 0.45, 0);
          else if (preset === 'top') camera.position.set(0, radius * 1.18, 0.05);
          else {
            camera.position.set(
              radius * Math.sin(0.62) * Math.cos(0.36),
              radius * Math.sin(0.36) + 0.35,
              radius * Math.cos(0.62) * Math.cos(0.36)
            );
          }
          controls.target.set(0, targetY, 0);
          controls.update();
        },
        zoomBy: (factor) => {
          if (!controls) return;
          const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
          const dist = offset.length();
          if (dist >= controls.minDistance && dist <= controls.maxDistance) {
            camera.position.copy(controls.target).add(offset);
            controls.update();
          }
        },
      };

      const renderFrame = () => {
        if (disposed || !renderer || !controls) return;
        controls.update();
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(renderFrame);
      };
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);

      const resizeObserver = new ResizeObserver(() => {
        if (!renderer || !container) return;
        const w = container.clientWidth || 640;
        const h = container.clientHeight || 420;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
      });
      resizeObserver.observe(container);

      return () => {
        disposed = true;
        webglControlRef.current = null;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls?.dispose();
        envRT?.dispose();
        pmrem?.dispose();
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m.dispose());
          }
        });
        renderer?.dispose();
        canvasRef.current = null;
      };
    } catch {
      setEngineMode('hd');
      return undefined;
    }
  }, [
    engineMode,
    product.id,
    product.name,
    product.shape_3d,
    product.category,
    product.color_hex,
    product.image_url,
    shape,
    dims,
    showDimensions,
    showHumanRef,
    applyPhotoTexture,
    showGrid,
    showPhotoBackdrop,
    autoRotate,
    splitPhotoView,
  ]);

  // HD Software 3D Engine mount
  useEffect(() => {
    if (engineMode !== 'hd') return;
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
  }, [engineMode, splitPhotoView]);

  // HD Software 3D Engine draw loop & interactions
  useEffect(() => {
    if (engineMode !== 'hd') return;
    const container = mountRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let photoImg: HTMLImageElement | null = null;
    let disposed = false;

    const draw = () => {
      renderSoftwareFurnitureFrame(
        canvas,
        {
          id: product.id,
          name: product.name,
          shape_3d: product.shape_3d,
          category: product.category,
          color_hex: product.color_hex,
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
          photoImg,
        }
      );
    };

    if (product.image_url) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!disposed) {
          photoImg = img;
          draw();
        }
      };
      img.src = product.image_url;
    }

    draw();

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
      draw();
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraRef.current.zoom = Math.max(0.55, Math.min(2.2, cameraRef.current.zoom - e.deltaY * 0.001));
      draw();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    if (autoRotate) {
      const spin = () => {
        cameraRef.current.yaw += 0.01;
        draw();
        rafId = requestAnimationFrame(spin);
      };
      rafId = requestAnimationFrame(spin);
    }

    const resizeObserver = new ResizeObserver(() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = container.clientWidth || 640;
      const ch = container.clientHeight || 420;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      canvas.dataset.cw = String(cw);
      canvas.dataset.ch = String(ch);
      draw();
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [
    engineMode,
    product.id,
    product.name,
    product.shape_3d,
    product.category,
    product.color_hex,
    product.image_url,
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
    if (!canvas || engineMode !== 'hd') return;
    let photoImg: HTMLImageElement | null = null;
    if (product.image_url && (showPhotoBackdrop || applyPhotoTexture)) {
      const img = new Image();
      img.src = product.image_url;
      if (img.complete) photoImg = img;
    }
    renderSoftwareFurnitureFrame(
      canvas,
      {
        id: product.id,
        name: product.name,
        shape_3d: product.shape_3d,
        category: product.category,
        color_hex: product.color_hex,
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
        photoImg,
      }
    );
  };

  const setCameraPreset = (preset: 'iso' | 'front' | 'side' | 'top') => {
    if (engineMode === 'webgl' && webglControlRef.current) {
      webglControlRef.current.setPreset(preset);
      return;
    }
    if (preset === 'front') redrawWithCamera({ yaw: 0, pitch: 0.16, zoom: 1 });
    else if (preset === 'side') redrawWithCamera({ yaw: Math.PI / 2, pitch: 0.16, zoom: 1 });
    else if (preset === 'top') redrawWithCamera({ yaw: 0, pitch: 1.35, zoom: 1 });
    else redrawWithCamera({ yaw: 0.62, pitch: 0.36, zoom: 1 });
  };

  const handleZoom = (direction: 'in' | 'out') => {
    if (engineMode === 'webgl' && webglControlRef.current) {
      webglControlRef.current.zoomBy(direction === 'in' ? 0.84 : 1.18);
      return;
    }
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

  return (
    <div className={cn('relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-gradient-to-b from-[#fcf9f3] to-[#eae0d0]', className)}>
      <div className={cn('grid', splitPhotoView && product.image_url ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1')}>
        <div className="relative">
          <div ref={mountRef} className={cn('w-full cursor-grab active:cursor-grabbing', heightClassName)} />

          {/* Top-left spec & engine pills */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 pointer-events-none">
            <span className="px-2.5 py-1 rounded-full bg-white/92 backdrop-blur text-[11px] font-semibold text-neutral-800 shadow-xs border border-neutral-200 tabular-nums">
              {dims.widthCm} × {dims.heightCm} × {dims.depthCm} cm ({volumeM3} m³)
            </span>
            {product.material && (
              <span className="px-2.5 py-1 rounded-full bg-white/92 backdrop-blur text-[11px] text-neutral-700 shadow-xs border border-neutral-200">
                {product.material}
              </span>
            )}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-900/80 text-white text-[10px] font-medium backdrop-blur">
              <Sparkles className="h-2.5 w-2.5 text-primary-400" />
              {engineMode === 'webgl' ? 'Motor PBR WebGL' : 'Motor Estudio HD'}
            </span>
          </div>

          {/* Picture-in-Picture photo when not in side-by-side mode */}
          {product.image_url && !splitPhotoView && (
            <button
              type="button"
              onClick={() => setSplitPhotoView(true)}
              title="Clic para comparar Foto vs 3D lado a lado"
              className="hidden sm:block absolute top-3 right-3 w-28 rounded-xl overflow-hidden border-2 border-white shadow-md bg-white hover:scale-105 transition-transform"
            >
              <img src={product.image_url} alt={product.name ?? 'Foto del mueble'} className="w-full h-16 object-cover" />
              <p className="text-[10px] font-semibold text-center py-0.5 text-neutral-700 bg-white">Foto · Comparar</p>
            </button>
          )}
        </div>

        {/* Split side-by-side real photo panel */}
        {splitPhotoView && product.image_url && (
          <div className={cn('relative bg-[#ede5d8] border-t md:border-t-0 md:border-l border-neutral-200 flex flex-col items-center justify-center p-4', heightClassName)}>
            <img
              src={product.image_url}
              alt={product.name ?? 'Foto del mueble'}
              className="max-h-[82%] max-w-full rounded-xl object-contain shadow-md border border-white"
            />
            <div className="mt-2.5 flex items-center gap-2 text-xs text-neutral-700">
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
            {webglCapable && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setEngineMode((m) => (m === 'webgl' ? 'hd' : 'webgl'))}
                title="Alternar entre motor PBR WebGL y Estudio HD"
              >
                {engineMode === 'webgl' ? 'PBR' : 'HD'}
              </Button>
            )}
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
