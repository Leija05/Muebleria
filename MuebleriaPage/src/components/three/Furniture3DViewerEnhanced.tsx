import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { FurnitureSpec3D, ProductRecord } from '@lib/types';
import { buildAIFurnitureGroup } from './aiFurnitureBuilder';
import {
  buildDimensionOverlay,
  buildFurnitureGroup,
  buildHumanScaleFigure,
  buildExplodedView,
  inferShape3D,
  resolveDimensionsCm,
  type FurnitureBuildOptions,
} from './furnitureBuilderEnhanced';
import { canRenderWebGL } from './proceduralTextures';
import { renderSoftwareFurnitureFrame } from './software3DRenderer';
import { Button } from '@components/ui/Button';
import {
  Ruler, RotateCw, User, Image as ImageIcon, Grid, Columns, ZoomIn, ZoomOut,
  Layers, Layers2, Box, Eye, Sun, Moon, Cloud, Palette,
  Zap, Download, AlertTriangle
} from 'lucide-react';
import { cn } from '@lib/utils/cn';

interface Furniture3DViewerEnhancedProps {
  product: Partial<ProductRecord>;
  className?: string;
  heightClassName?: string;
  showControls?: boolean;
  onSnapshot?: (dataUrl: string) => void;
  onCameraChange?: (camera: { yaw: number; pitch: number; zoom: number }) => void;
  defaultPreset?: 'iso' | 'front' | 'side' | 'top';
  enableAnimations?: boolean;
  enableExplodedView?: boolean;
  initialDetailLevel?: 'low' | 'medium' | 'high' | 'ultra';
  aiSpec?: FurnitureSpec3D | null;
  styleOverrides?: Partial<FurnitureBuildOptions>;
}

interface CameraState {
  yaw: number;
  pitch: number;
  zoom: number;
}

interface AnimationState {
  type: 'drawer' | 'door' | 'cushion' | 'recliner' | 'none';
  progress: number;
  targetProgress: number;
  speed: number;
}

const CAMERA_PRESETS: Record<'iso' | 'front' | 'side' | 'top', { yaw: number; pitch: number; zoom: number }> = {
  iso: { yaw: 0.62, pitch: 0.36, zoom: 1 },
  front: { yaw: 0, pitch: 0.16, zoom: 1 },
  side: { yaw: Math.PI / 2, pitch: 0.16, zoom: 1 },
  top: { yaw: 0, pitch: 1.35, zoom: 1 },
};

export function Furniture3DViewerEnhanced({
  product,
  className,
  heightClassName = 'h-[480px]',
  showControls = true,
  onSnapshot,
  onCameraChange,
  defaultPreset = 'iso',
  enableAnimations = true,
  enableExplodedView = true,
  initialDetailLevel = 'high',
  aiSpec = null,
  styleOverrides,
}: Furniture3DViewerEnhancedProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<CameraState>(CAMERA_PRESETS[defaultPreset]);
  const webglControlRef = useRef<{
    setPreset: (preset: 'iso' | 'front' | 'side' | 'top') => void;
    zoomBy: (factor: number) => void;
    setCamera: (state: CameraState) => void;
  } | null>(null);
  const animationRef = useRef<AnimationState>({ type: 'none', progress: 0, targetProgress: 0, speed: 0 });
  const animationFrameRef = useRef<number>(0);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraThreeRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const furnitureGroupRef = useRef<THREE.Group | null>(null);
  const dimensionOverlayRef = useRef<THREE.Group | null>(null);
  const humanRefRef = useRef<THREE.Group | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const shadowFloorRef = useRef<THREE.Mesh | null>(null);
  const photoEaselRef = useRef<THREE.Group | null>(null);
  const rafIdRef = useRef<number>(0);
  const disposedRef = useRef(false);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const pmremRef = useRef<THREE.PMREMGenerator | null>(null);
  const envRTRef = useRef<THREE.WebGLRenderTarget | null>(null);

  const webglCapable = useMemo(() => canRenderWebGL(), []);
  const [engineMode, setEngineMode] = useState<'webgl' | 'hd'>(() => (webglCapable ? 'webgl' : 'hd'));
  const [showDimensions, setShowDimensions] = useState(true);
  const [showHumanRef, setShowHumanRef] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showPhotoBackdrop, setShowPhotoBackdrop] = useState(false);
  const [applyPhotoTexture, setApplyPhotoTexture] = useState(false);
  const [splitPhotoView, setSplitPhotoView] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [showExploded, setShowExploded] = useState(false);
  const [showWireframe, setShowWireframe] = useState(false);
  const [animationSpeed, setAnimationSpeed] = useState(1);
  const [selectedAnimation, setSelectedAnimation] = useState<'none' | 'openDrawers' | 'openDoors' | 'cushionPress' | 'recline'>('none');
  const [lightingPreset, setLightingPreset] = useState<'studio' | 'sunset' | 'overcast' | 'night'>('studio');
  const [materialPreset, setMaterialPreset] = useState<'default' | 'oak' | 'walnut' | 'cherry' | 'maple' | 'velvet' | 'linen' | 'leather'>('default');
  const [detailLevel, setDetailLevel] = useState<'low' | 'medium' | 'high' | 'ultra'>(() => initialDetailLevel);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shape = useMemo(() => inferShape3D({
    shape_3d: product.shape_3d,
    category: product.category,
    name: product.name ?? 'Mueble',
  }), [product.shape_3d, product.category, product.name]);

  const dims = useMemo(
    () => resolveDimensionsCm(
      { width_cm: product.width_cm, height_cm: product.height_cm, depth_cm: product.depth_cm },
      shape
    ),
    [product.width_cm, product.height_cm, product.depth_cm, shape]
  );

  const buildOptions: FurnitureBuildOptions = useMemo(() => ({
    colorHex: product.color_hex,
    detailLevel,
    showDecor: true,
    upholsteryStyle: 'plain',
    legStyle: 'tapered',
    armStyle: 'rolled',
    backStyle: 'tight',
    ...styleOverrides,
  }), [product.color_hex, detailLevel, styleOverrides]);

  // Animation loop
  useEffect(() => {
    if (!enableAnimations) return;
    const animate = () => {
      const anim = animationRef.current;
      if (anim.type !== 'none' && anim.progress !== anim.targetProgress) {
        const diff = anim.targetProgress - anim.progress;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), anim.speed * 0.016);
        anim.progress = Math.max(0, Math.min(1, anim.progress + step));
        // Trigger redraw
        const canvas = canvasRef.current;
        if (canvas && engineMode === 'hd') {
          redrawSoftware();
        }
        // WebGL redraw handled by render loop
      }
      animationFrameRef.current = requestAnimationFrame(animate);
    };
    animationFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [engineMode, enableAnimations]);

  const startAnimation = useCallback((type: 'openDrawers' | 'openDoors' | 'cushionPress' | 'recline', speed = 1) => {
    const anim = animationRef.current;
    anim.type = type.replace('openDrawers', 'drawer').replace('openDoors', 'door').replace('cushionPress', 'cushion') as AnimationState['type'];
    anim.targetProgress = anim.progress > 0.5 ? 0 : 1;
    anim.speed = speed;
    setSelectedAnimation(type);
  }, []);

  const redrawSoftware = useCallback(() => {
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
        photoImg: null,
      }
    );
  }, [product.id, product.name, product.shape_3d, product.category, product.color_hex, dims, showDimensions, showHumanRef, showGrid, showPhotoBackdrop, applyPhotoTexture]);

  const notifyCameraChange = useCallback(() => {
    if (onCameraChange) {
      onCameraChange({ ...cameraRef.current });
    }
  }, [onCameraChange]);

  const cleanupWebGL = useCallback(() => {
    disposedRef.current = true;
    webglControlRef.current = null;
    cancelAnimationFrame(rafIdRef.current);
    resizeObserverRef.current?.disconnect();
    resizeObserverRef.current = null;
    controlsRef.current?.dispose();
    controlsRef.current = null;
    envRTRef.current?.dispose();
    envRTRef.current = null;
    pmremRef.current?.dispose();
    pmremRef.current = null;
    sceneRef.current?.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
    sceneRef.current = null;
    cameraThreeRef.current = null;
    furnitureGroupRef.current = null;
    dimensionOverlayRef.current = null;
    humanRefRef.current = null;
    gridHelperRef.current = null;
    shadowFloorRef.current = null;
    photoEaselRef.current = null;
    rendererRef.current?.dispose();
    rendererRef.current = null;
    canvasRef.current = null;
  }, []);

  // WebGL PBR Engine
  useEffect(() => {
    if (engineMode !== 'webgl') {
      cleanupWebGL();
      return;
    }

    const container = mountRef.current;
    if (!container) return;

    disposedRef.current = false;
    setIsLoading(true);
    setError(null);

    try {
      const cw = container.clientWidth || 640;
      const ch = container.clientHeight || 420;
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(cw, ch);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      rendererRef.current = renderer;

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(canvas);
      canvasRef.current = canvas;

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      // Environment map with error handling
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmremRef.current = pmrem;
        const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        envRTRef.current = envRT;
        scene.environment = envRT.texture;
      } catch {
        // Environment map optional - continue without it
      }

      const maxSpan = Math.max(dims.widthCm, dims.heightCm, dims.depthCm) / 100;
      const radius = Math.max(1.8, maxSpan * 1.65);

      const camera = new THREE.PerspectiveCamera(38, cw / Math.max(1, ch), 0.1, 40);
      camera.position.set(
        radius * Math.sin(cameraRef.current.yaw) * Math.cos(cameraRef.current.pitch),
        radius * Math.sin(cameraRef.current.pitch) + 0.35,
        radius * Math.cos(cameraRef.current.yaw) * Math.cos(cameraRef.current.pitch)
      );
      cameraThreeRef.current = camera;

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = Math.max(1.0, maxSpan * 0.9);
      controls.maxDistance = Math.max(5.5, maxSpan * 4.5);
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 1.8;
      const targetY = Math.max(0.32, (dims.heightCm / 100) * 0.42);
      controls.target.set(0, targetY, 0);
      controls.update();
      controlsRef.current = controls;

      // Lighting
      const setupLighting = (preset: typeof lightingPreset) => {
        if (!scene) return;
        // Clear existing lights except ambient
        const lightsToRemove: THREE.Light[] = [];
        scene.traverse(obj => {
          if (obj instanceof THREE.Light && !(obj instanceof THREE.HemisphereLight)) {
            lightsToRemove.push(obj);
          }
        });
        lightsToRemove.forEach(l => scene.remove(l));

        switch (preset) {
          case 'studio':
            const hemi = new THREE.HemisphereLight('#fffaf2', '#d7cbb8', 0.85);
            scene.add(hemi);
            const keyLight = new THREE.DirectionalLight('#fff8ee', 2.2);
            keyLight.position.set(3.2, 5.2, 2.8);
            keyLight.castShadow = true;
            keyLight.shadow.mapSize.set(2048, 2048);
            keyLight.shadow.camera.near = 0.5;
            keyLight.shadow.camera.far = 16;
            const sb = Math.max(2.2, maxSpan * 1.3);
            keyLight.shadow.camera.left = -sb;
            keyLight.shadow.camera.right = sb;
            keyLight.shadow.camera.top = sb;
            keyLight.shadow.camera.bottom = -sb;
            keyLight.shadow.bias = -0.0005;
            scene.add(keyLight);
            const fillLight = new THREE.DirectionalLight('#dfe8f6', 0.65);
            fillLight.position.set(-3.4, 2.4, -2.2);
            scene.add(fillLight);
            const rimLight = new THREE.DirectionalLight('#ffeedb', 0.5);
            rimLight.position.set(0, 2.0, -4.0);
            scene.add(rimLight);
            break;
          case 'sunset':
            const sunsetHemi = new THREE.HemisphereLight('#ffd4a3', '#4a3224', 0.7);
            scene.add(sunsetHemi);
            const sunLight = new THREE.DirectionalLight('#ffaa44', 3.5);
            sunLight.position.set(5, 3, 4);
            sunLight.castShadow = true;
            sunLight.shadow.mapSize.set(2048, 2048);
            sunLight.shadow.camera.near = 1;
            sunLight.shadow.camera.far = 20;
            sunLight.shadow.camera.left = -4;
            sunLight.shadow.camera.right = 4;
            sunLight.shadow.camera.top = 4;
            sunLight.shadow.camera.bottom = -4;
            scene.add(sunLight);
            const warmFill = new THREE.DirectionalLight('#ffcc88', 0.5);
            warmFill.position.set(-4, 2, -3);
            scene.add(warmFill);
            break;
          case 'overcast':
            const overcastHemi = new THREE.HemisphereLight('#d0d8e0', '#8a929e', 1.2);
            scene.add(overcastHemi);
            const softKey = new THREE.DirectionalLight('#e8ecf0', 1.8);
            softKey.position.set(4, 6, 3);
            softKey.castShadow = true;
            softKey.shadow.mapSize.set(2048, 2048);
            softKey.shadow.camera.near = 0.5;
            softKey.shadow.camera.far = 16;
            softKey.shadow.camera.left = -4;
            softKey.shadow.camera.right = 4;
            softKey.shadow.camera.top = 4;
            softKey.shadow.camera.bottom = -4;
            softKey.shadow.bias = -0.0005;
            scene.add(softKey);
            const softFill = new THREE.DirectionalLight('#c8d0da', 0.8);
            softFill.position.set(-4, 3, -3);
            scene.add(softFill);
            break;
          case 'night':
            const nightHemi = new THREE.HemisphereLight('#1a1a2e', '#0a0a12', 0.3);
            scene.add(nightHemi);
            const moonLight = new THREE.DirectionalLight('#88aaff', 1.5);
            moonLight.position.set(3, 8, 4);
            moonLight.castShadow = true;
            moonLight.shadow.mapSize.set(2048, 2048);
            moonLight.shadow.camera.near = 1;
            moonLight.shadow.camera.far = 20;
            moonLight.shadow.camera.left = -5;
            moonLight.shadow.camera.right = 5;
            moonLight.shadow.camera.top = 5;
            moonLight.shadow.camera.bottom = -5;
            scene.add(moonLight);
            const ambientFill = new THREE.DirectionalLight('#446688', 0.4);
            ambientFill.position.set(-4, 4, -4);
            scene.add(ambientFill);
            // Add some accent lights
            const accent1 = new THREE.PointLight('#ff6644', 0.8, 5);
            accent1.position.set(-2, 1.5, 2);
            scene.add(accent1);
            const accent2 = new THREE.PointLight('#4488ff', 0.6, 4);
            accent2.position.set(2, 1.2, -2);
            scene.add(accent2);
            break;
        }
      };
      setupLighting(lightingPreset);

      // Floor with shadow catching
      const shadowFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.ShadowMaterial({ opacity: 0.18 })
      );
      shadowFloor.rotation.x = -Math.PI / 2;
      shadowFloor.receiveShadow = true;
      shadowFloorRef.current = shadowFloor;
      scene.add(shadowFloor);

      if (showGrid) {
        const gridHelper = new THREE.GridHelper(8, 16, '#c89b82', '#dfd2c2');
        gridHelper.position.y = 0.002;
        gridHelperRef.current = gridHelper;
        scene.add(gridHelper);
      }

      // Build furniture
      const buildOpts: FurnitureBuildOptions = {
        ...buildOptions,
        colorHex: product.color_hex,
      };
      if (aiSpec?.parts?.length) {
        furnitureGroupRef.current = buildAIFurnitureGroup(aiSpec);
      } else if (showExploded) {
        furnitureGroupRef.current = buildExplodedView(shape, dims, buildOpts);
      } else {
        furnitureGroupRef.current = buildFurnitureGroup(shape, dims, buildOpts);
      }
      scene.add(furnitureGroupRef.current);

      if (showDimensions) {
        dimensionOverlayRef.current = buildDimensionOverlay(dims);
        scene.add(dimensionOverlayRef.current);
      }

      if (showHumanRef) {
        humanRefRef.current = buildHumanScaleFigure();
        humanRefRef.current.position.set(-dims.widthCm / 200 - 0.58, 0, 0);
        scene.add(humanRefRef.current);
      }

      // Photo texture loading
      if (product.image_url && (applyPhotoTexture || showPhotoBackdrop)) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(product.image_url, (tex) => {
          if (disposedRef.current) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          if (applyPhotoTexture && furnitureGroupRef.current && scene) {
            scene.remove(furnitureGroupRef.current);
            furnitureGroupRef.current = buildFurnitureGroup(shape, dims, { ...buildOpts, texture: tex });
            scene.add(furnitureGroupRef.current);
          }
          if (showPhotoBackdrop) {
            if (photoEaselRef.current) scene?.remove(photoEaselRef.current);
            const frame = new THREE.Mesh(
              new THREE.BoxGeometry(1.12, 0.82, 0.03),
              new THREE.MeshStandardMaterial({ color: '#2e2a27', roughness: 0.6 })
            );
            const photoMesh = new THREE.Mesh(
              new THREE.PlaneGeometry(1.04, 0.74),
              new THREE.MeshBasicMaterial({ map: tex })
            );
            photoMesh.position.z = 0.018;
            photoEaselRef.current = new THREE.Group();
            photoEaselRef.current.add(frame, photoMesh);
            photoEaselRef.current.position.set(-dims.widthCm / 200 - 0.88, 0.82, -dims.depthCm / 200 - 0.3);
            photoEaselRef.current.rotation.y = 0.35;
            scene?.add(photoEaselRef.current);
          }
        }, undefined, (err) => {
          console.warn('Failed to load photo texture:', err);
        });
      }

      webglControlRef.current = {
        setPreset: (preset) => {
          if (!controls || !camera) return;
          const presetState = CAMERA_PRESETS[preset];
          camera.position.set(
            radius * Math.sin(presetState.yaw) * Math.cos(presetState.pitch),
            radius * Math.sin(presetState.pitch) + 0.35,
            radius * Math.cos(presetState.yaw) * Math.cos(presetState.pitch)
          );
          controls.target.set(0, targetY, 0);
          controls.update();
          cameraRef.current = presetState;
          notifyCameraChange();
        },
        zoomBy: (factor) => {
          if (!controls || !camera) return;
          const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
          const dist = offset.length();
          if (dist >= controls.minDistance && dist <= controls.maxDistance) {
            camera.position.copy(controls.target).add(offset);
            controls.update();
            cameraRef.current.zoom *= factor;
            notifyCameraChange();
          }
        },
        setCamera: (state) => {
          if (!controls || !camera) return;
          cameraRef.current = state;
          camera.position.set(
            radius * Math.sin(state.yaw) * Math.cos(state.pitch),
            radius * Math.sin(state.pitch) + 0.35,
            radius * Math.cos(state.yaw) * Math.cos(state.pitch)
          );
          controls.target.set(0, targetY, 0);
          controls.update();
          notifyCameraChange();
        },
      };

      const renderFrame = () => {
        if (disposedRef.current || !renderer || !controls || !scene || !camera) return;
        controls.update();
        if (autoRotate && controls) {
          // Auto-rotate handled by controls.autoRotate
        }
        renderer.render(scene, camera);
        rafIdRef.current = requestAnimationFrame(renderFrame);
      };
      renderer.render(scene, camera);
      rafIdRef.current = requestAnimationFrame(renderFrame);

      const resizeObserver = new ResizeObserver(() => {
        if (!renderer || !container || !camera) return;
        const w = container.clientWidth || 640;
        const h = container.clientHeight || 420;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene!, camera!);
      });
      resizeObserver.observe(container);
      resizeObserverRef.current = resizeObserver;

      setIsLoading(false);
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      setError('Error al inicializar WebGL. Cambiando a renderizado por software...');
      setEngineMode('hd');
      setIsLoading(false);
    }

    return () => {
      cleanupWebGL();
    };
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
    showExploded,
    buildOptions,
    aiSpec,
    lightingPreset,
    notifyCameraChange,
    cleanupWebGL,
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
  }, [engineMode, splitPhotoView, showExploded]);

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
      img.onerror = () => {
        console.warn('Failed to load product image');
        photoImg = null;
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
      notifyCameraChange();
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraRef.current.zoom = Math.max(0.55, Math.min(2.2, cameraRef.current.zoom - e.deltaY * 0.001));
      draw();
      notifyCameraChange();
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
    showGrid,
    showPhotoBackdrop,
    applyPhotoTexture,
    autoRotate,
    notifyCameraChange,
  ]);

  const handleSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas && onSnapshot) {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        onSnapshot(dataUrl);
      } catch (err) {
        console.error('Snapshot failed:', err);
      }
    }
  }, [onSnapshot]);

  const handlePresetChange = useCallback((preset: 'iso' | 'front' | 'side' | 'top') => {
    cameraRef.current = CAMERA_PRESETS[preset];
    if (engineMode === 'webgl' && webglControlRef.current) {
      webglControlRef.current.setPreset(preset);
    } else if (engineMode === 'hd') {
      redrawSoftware();
    }
    notifyCameraChange();
  }, [engineMode, redrawSoftware, notifyCameraChange]);

  const handleZoom = useCallback((delta: number) => {
    cameraRef.current.zoom = Math.max(0.55, Math.min(2.2, cameraRef.current.zoom * delta));
    if (engineMode === 'webgl' && webglControlRef.current) {
      webglControlRef.current.zoomBy(delta);
    } else if (engineMode === 'hd') {
      redrawSoftware();
    }
    notifyCameraChange();
  }, [engineMode, redrawSoftware, notifyCameraChange]);

  const handleToggleAutoRotate = useCallback(() => {
    const newValue = !autoRotate;
    setAutoRotate(newValue);
    if (engineMode === 'webgl' && controlsRef.current) {
      controlsRef.current.autoRotate = newValue;
    } else if (engineMode === 'hd') {
      redrawSoftware();
    }
  }, [autoRotate, engineMode, redrawSoftware]);

  const Viewport = (
    <div
      ref={mountRef}
      className={cn('relative w-full bg-neutral-50 dark:bg-neutral-900 rounded-2xl overflow-hidden', heightClassName, className)}
      role="img"
      aria-label={`Visor 3D ${engineMode === 'webgl' ? 'PBR WebGL' : 'HD Software'} de ${product.name ?? 'mueble'}`}
    >
      {(isLoading || engineMode === 'webgl') && (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-50/80 dark:bg-neutral-900/80 z-10 transition-opacity duration-300">
          <div className="flex flex-col items-center gap-3 text-neutral-600 dark:text-neutral-400">
            <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary-500 border-t-transparent" />
            <span className="text-sm font-medium">{engineMode === 'webgl' ? 'Inicializando WebGL PBR...' : 'Preparando render HD...'}</span>
          </div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-4 bg-error-DEFAULT/10 border border-error-DEFAULT/20 rounded-2xl z-20">
          <div className="flex flex-col items-center gap-2 text-center text-error-DEFAULT">
            <AlertTriangle className="h-8 w-8" />
            <p className="text-sm font-medium">{error}</p>
            <Button variant="outline" size="sm" onClick={() => { setError(null); setEngineMode('hd'); }}>
              Usar motor HD
            </Button>
          </div>
        </div>
      )}
      {showControls && (
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          {/* Camera preset indicators */}
          <div className="absolute top-3 left-3 flex flex-col gap-1.5 pointer-events-auto">
            {(['iso', 'front', 'side', 'top'] as const).map((preset) => (
              <Button
                key={preset}
                type="button"
                variant="ghost"
                size="xs"
                className={cn('h-8 w-8 rounded-lg', cameraRef.current.yaw === CAMERA_PRESETS[preset].yaw && cameraRef.current.pitch === CAMERA_PRESETS[preset].pitch ? 'bg-primary-500 text-white' : 'bg-white/80 dark:bg-neutral-800/80')}
                onClick={() => handlePresetChange(preset)}
                title={`Vista ${preset}`}
              >
                <Box className="h-4 w-4" />
              </Button>
            ))}
          </div>

          {/* Dimensions display */}
          {showDimensions && (
            <div className="absolute bottom-3 right-3 pointer-events-auto">
              <div className="flex items-center gap-2 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-sm rounded-xl px-3 py-2 shadow-lg border border-neutral-200/50 dark:border-neutral-700/50">
                <Ruler className="h-4 w-4 text-primary-600 dark:text-primary-400" />
                <span className="text-xs font-mono tabular-nums text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                  {dims.widthCm} × {dims.heightCm} × {dims.depthCm} cm
                </span>
              </div>
            </div>
          )}

          {/* Engine badge */}
          <div className="absolute top-3 right-3 pointer-events-auto">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn('gap-1.5', engineMode === 'webgl' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-purple-500/10 text-purple-700 dark:text-purple-400')}
              onClick={() => setEngineMode(engineMode === 'webgl' ? 'hd' : 'webgl')}
              title={`Cambiar a ${engineMode === 'webgl' ? 'HD Software' : 'PBR WebGL'}`}
            >
              {engineMode === 'webgl' ? <Zap className="h-3.5 w-3.5" /> : <Box className="h-3.5 w-3.5" />}
              {engineMode === 'webgl' ? 'PBR WebGL' : 'HD Software'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  if (!showControls) {
    return <>{Viewport}</>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Motor de renderizado:</span>
          <div className="flex gap-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
            <Button
              type="button"
              size="xs"
              variant={engineMode === 'webgl' ? 'primary' : 'outline'}
              onClick={() => setEngineMode('webgl')}
              disabled={isLoading}
              title="WebGL PBR - Iluminación físicamente correcta, sombras suaves, IBL, tone mapping ACES"
            >
              <Zap className="h-3 w-3" />
              <span>PBR WebGL</span>
            </Button>
            <Button
              type="button"
              size="xs"
              variant={engineMode === 'hd' ? 'primary' : 'outline'}
              onClick={() => setEngineMode('hd')}
              title="Software HD - Render CPU con PBR completo, subsurface scattering, bloom, cascade shadows, TAA"
            >
              <Box className="h-3 w-3" />
              <span>HD Software</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
            <Button
              type="button"
              size="xs"
              variant={lightingPreset === 'studio' ? 'primary' : 'outline'}
              onClick={() => setLightingPreset('studio')}
              title="Iluminación de estudio - 3 puntos"
            >
              <Sun className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={lightingPreset === 'sunset' ? 'primary' : 'outline'}
              onClick={() => setLightingPreset('sunset')}
              title="Iluminación atardecer - luz cálida direccional"
            >
              <Sun className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={lightingPreset === 'overcast' ? 'primary' : 'outline'}
              onClick={() => setLightingPreset('overcast')}
              title="Iluminación nublado - luz suave difusa"
            >
              <Cloud className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={lightingPreset === 'night' ? 'primary' : 'outline'}
              onClick={() => setLightingPreset('night')}
              title="Iluminación nocturna - luz de luna + acentos"
            >
              <Moon className="h-3 w-3" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
            <Button
              type="button"
              size="xs"
              variant={showDimensions ? 'primary' : 'outline'}
              onClick={() => setShowDimensions(!showDimensions)}
              title="Mostrar/ocultar dimensiones"
            >
              <Ruler className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={showHumanRef ? 'primary' : 'outline'}
              onClick={() => setShowHumanRef(!showHumanRef)}
              title="Referencia humana 175cm"
            >
              <User className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={showGrid ? 'primary' : 'outline'}
              onClick={() => setShowGrid(!showGrid)}
              title="Cuadrícula de suelo"
            >
              <Grid className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={showPhotoBackdrop ? 'primary' : 'outline'}
              onClick={() => setShowPhotoBackdrop(!showPhotoBackdrop)}
              title="Fondo fotográfico"
            >
              <ImageIcon className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={applyPhotoTexture ? 'primary' : 'outline'}
              onClick={() => setApplyPhotoTexture(!applyPhotoTexture)}
              title="Textura fotográfica en modelo"
              disabled={!product.image_url}
            >
              <Palette className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={splitPhotoView ? 'primary' : 'outline'}
              onClick={() => setSplitPhotoView(!splitPhotoView)}
              title="Vista dividida foto/3D"
              disabled={!product.image_url}
            >
              <Columns className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
            <Button
              type="button"
              size="xs"
              variant={autoRotate ? 'primary' : 'outline'}
              onClick={handleToggleAutoRotate}
              title="Auto-rotar"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={showExploded ? 'primary' : 'outline'}
              onClick={() => setShowExploded(!showExploded)}
              title="Vista explotada"
              disabled={!enableExplodedView}
            >
              <Layers className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="xs"
              variant={showWireframe ? 'primary' : 'outline'}
              onClick={() => setShowWireframe(!showWireframe)}
              title="Modo alambre"
            >
              <Box className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
            <Button type="button" size="xs" variant="outline" onClick={() => handleZoom(0.8)} title="Alejar">
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={() => handleZoom(1.25)} title="Acercar">
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
            <Button type="button" size="xs" variant="outline" onClick={() => handlePresetChange('iso')} title="Isométrica">
              <Box className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={() => handlePresetChange('front')} title="Frontal">
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={() => handlePresetChange('side')} title="Lateral">
              <Box className="h-3.5 w-3.5" />
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={() => handlePresetChange('top')} title="Planta">
              <Layers2 className="h-3.5 w-3.5" />
            </Button>
          </div>

          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleSnapshot}
            title="Capturar imagen (PNG)"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Capturar</span>
          </Button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        {Viewport}
      </div>

      {enableAnimations && (
        <div className="flex flex-wrap items-center gap-3 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700">
          <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Animaciones:</span>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="xs"
              variant={selectedAnimation === 'openDrawers' ? 'primary' : 'outline'}
              onClick={() => startAnimation('openDrawers', animationSpeed)}
              title="Abrir/cerrar cajones"
            >
              <Layers className="h-3 w-3" />
              <span>Cajones</span>
            </Button>
            <Button
              type="button"
              size="xs"
              variant={selectedAnimation === 'openDoors' ? 'primary' : 'outline'}
              onClick={() => startAnimation('openDoors', animationSpeed)}
              title="Abrir/cerrar puertas"
            >
              <RotateCw className="h-3 w-3" />
              <span>Puertas</span>
            </Button>
            <Button
              type="button"
              size="xs"
              variant={selectedAnimation === 'cushionPress' ? 'primary' : 'outline'}
              onClick={() => startAnimation('cushionPress', animationSpeed)}
              title="Presión cojín"
            >
              <Box className="h-3 w-3" />
              <span>Cojín</span>
            </Button>
            <Button
              type="button"
              size="xs"
              variant={selectedAnimation === 'recline' ? 'primary' : 'outline'}
              onClick={() => startAnimation('recline', animationSpeed)}
              title="Reclinable"
            >
              <User className="h-3 w-3" />
              <span>Reclinable</span>
            </Button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-neutral-500">Velocidad:</span>
            <input
              type="range"
              min="0.25"
              max="2"
              step="0.25"
              value={animationSpeed}
              onChange={(e) => setAnimationSpeed(Number(e.target.value))}
              className="w-24 h-1.5 rounded-lg appearance-none bg-neutral-200 dark:bg-neutral-700"
            />
            <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400 w-8">{animationSpeed.toFixed(2)}x</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700">
        <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Detalle:</span>
        <select
          value={detailLevel}
          onChange={(e) => setDetailLevel(e.target.value as typeof detailLevel)}
          className="text-xs px-2 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
        >
          <option value="low">Bajo (rápido)</option>
          <option value="medium">Medio</option>
          <option value="high">Alto</option>
          <option value="ultra">Ultra (detalle máximo)</option>
        </select>

        <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400 ml-4">Material:</span>
        <select
          value={materialPreset}
          onChange={(e) => setMaterialPreset(e.target.value as typeof materialPreset)}
          className="text-xs px-2 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
        >
          <option value="default">Original</option>
          <optgroup label="Madera">
            <option value="oak">Roble</option>
            <option value="walnut">Nogal</option>
            <option value="cherry">Cerezo</option>
            <option value="maple">Arce</option>
          </optgroup>
          <optgroup label="Tela">
            <option value="velvet">Terciopelo</option>
            <option value="linen">Lino</option>
          </optgroup>
          <optgroup label="Cuero">
            <option value="leather">Cuero</option>
          </optgroup>
        </select>

        <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400 ml-4">Forma:</span>
        <span className="text-xs text-neutral-600 dark:text-neutral-400 font-mono capitalize">{shape}</span>
      </div>
    </div>
  );
}