import * as THREE from 'three';

let cachedWebGLResult: boolean | null = null;

/**
 * Verifies not only that a WebGL context exists, but that shaders compile and
 * actual pixels rasterize (protecting against blank-canvas browser/GPU setups).
 */
export function canRenderWebGL(): boolean {
  if (cachedWebGLResult !== null) return cachedWebGLResult;
  if (typeof document === 'undefined') {
    cachedWebGLResult = false;
    return false;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const gl =
      canvas.getContext('webgl2', { preserveDrawingBuffer: true, alpha: true }) ??
      canvas.getContext('webgl', { preserveDrawingBuffer: true, alpha: true });

    if (!gl) {
      cachedWebGLResult = false;
      return false;
    }

    const vsSrc = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
    const fsSrc = 'precision mediump float; void main(){ gl_FragColor = vec4(0.9, 0.35, 0.15, 1.0); }';

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) {
      cachedWebGLResult = false;
      return false;
    }

    const prog = gl.createProgram();
    if (!prog) {
      cachedWebGLResult = false;
      return false;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      cachedWebGLResult = false;
      return false;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 0, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.viewport(0, 0, 16, 16);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();

    const pixel = new Uint8Array(4);
    gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

    gl.deleteBuffer(buf);
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();

    cachedWebGLResult = (pixel[0] ?? 0) > 160 && (pixel[3] ?? 0) > 200;
    return cachedWebGLResult;
  } catch {
    cachedWebGLResult = false;
    return false;
  }
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [180, 83, 42];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface MaterialTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

const woodCache = new Map<string, MaterialTextureSet>();
const fabricCache = new Map<string, MaterialTextureSet>();
const leatherCache = new Map<string, MaterialTextureSet>();
const metalCache = new Map<string, MaterialTextureSet>();
const ceramicCache = new Map<string, THREE.CanvasTexture>();
const glassCache = new Map<string, THREE.CanvasTexture>();

const floorCache = new Map<string, THREE.CanvasTexture>();

export function getWoodTextures(hexColor: string): MaterialTextureSet {
  const key = hexColor.toLowerCase();
  const cached = woodCache.get(key);
  if (cached) return cached;

  const [r, g, b] = parseHexRgb(hexColor);
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;

  const mCtx = mapCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rand = seededRand(r * 31 + g * 17 + b);

  if (mCtx && bCtx) {
    mCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    mCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(135, 135, 135)';
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.08 + rand() * 0.6) * 0.5 + 0.5;
      const shade = 0.88 + wave * 0.18 + (rand() - 0.5) * 0.06;
      const rr = Math.max(0, Math.min(255, Math.round(r * shade)));
      const gg = Math.max(0, Math.min(255, Math.round(g * shade)));
      const bb = Math.max(0, Math.min(255, Math.round(b * shade)));
      mCtx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, 0.55)`;
      mCtx.fillRect(0, y, size, 2);

      const bv = Math.max(60, Math.min(220, Math.round(115 + wave * 55)));
      bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bCtx.fillRect(0, y, size, 1.5);
    }

    // Subtle organic wood fibers
    for (let i = 0; i < 42; i++) {
      const y = rand() * size;
      mCtx.strokeStyle = `rgba(${Math.max(0, r - 35)}, ${Math.max(0, g - 30)}, ${Math.max(0, b - 25)}, 0.16)`;
      mCtx.lineWidth = 0.8 + rand() * 1.4;
      mCtx.beginPath();
      mCtx.moveTo(0, y);
      mCtx.bezierCurveTo(size * 0.33, y + (rand() - 0.5) * 14, size * 0.66, y + (rand() - 0.5) * 14, size, y);
      mCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  const set = { map, bumpMap };
  woodCache.set(key, set);
  return set;
}

export function getFabricTextures(hexColor: string): MaterialTextureSet {
  const key = hexColor.toLowerCase();
  const cached = fabricCache.get(key);
  if (cached) return cached;

  const [r, g, b] = parseHexRgb(hexColor);
  const size = 128;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;

  const mCtx = mapCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rand = seededRand(r * 13 + g * 29 + b);

  if (mCtx && bCtx) {
    mCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    mCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, size, size);

    for (let x = 0; x < size; x += 4) {
      for (let y = 0; y < size; y += 4) {
        const delta = (rand() - 0.5) * 16;
        const rr = Math.max(0, Math.min(255, Math.round(r + delta)));
        const gg = Math.max(0, Math.min(255, Math.round(g + delta)));
        const bb = Math.max(0, Math.min(255, Math.round(b + delta)));
        mCtx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
        mCtx.fillRect(x, y, 2, 3);

        const bv = Math.max(70, Math.min(210, Math.round(128 + delta * 2.4)));
        bCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
        bCtx.fillRect(x, y, 2, 2);
      }
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  const set = { map, bumpMap };
  fabricCache.set(key, set);
  return set;
}

export function getLeatherTextures(hexColor: string): MaterialTextureSet {
  const key = hexColor.toLowerCase();
  const cached = leatherCache.get(key);
  if (cached) return cached;

  const [r, g, b] = parseHexRgb(hexColor);
  const size = 128;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;

  const mCtx = mapCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rand = seededRand(r * 13 + g * 29 + b);

  if (mCtx && bCtx) {
    mCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    mCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(128, 128, 128)';
    bCtx.fillRect(0, 0, size, size);

    const poreCount = Math.floor((size * size) / 2000);
    for (let i = 0; i < poreCount; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const pr = 1 + Math.random() * 2;
      mCtx.beginPath();
      mCtx.arc(px, py, pr, 0, Math.PI * 2);
      mCtx.fillStyle = `rgba(100, 80, 60, 0.15)`;
      mCtx.fill();
      bCtx.beginPath();
      bCtx.arc(px, py, pr, 0, Math.PI * 2);
      bCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      bCtx.fill();
    }

    const creaseCount = Math.floor(size / 80);
    for (let i = 0; i < creaseCount; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const len = 30 + Math.random() * 80;
      const angle = Math.random() * Math.PI * 2;
      const grad = mCtx.createLinearGradient(cx - Math.cos(angle) * len / 2, cy - Math.sin(angle) * len / 2, cx + Math.cos(angle) * len / 2, cy + Math.sin(angle) * len / 2);
      grad.addColorStop(0, `rgba(80, 60, 50, 0)`);
      grad.addColorStop(0.5, `rgba(80, 60, 50, 0.12)`);
      grad.addColorStop(1, `rgba(80, 60, 50, 0)`);
      mCtx.strokeStyle = grad;
      mCtx.lineWidth = 1.5;
      mCtx.beginPath();
      mCtx.moveTo(cx - Math.cos(angle) * len / 2, cy - Math.sin(angle) * len / 2);
      mCtx.lineTo(cx + Math.cos(angle) * len / 2, cy + Math.sin(angle) * len / 2);
      mCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.SRGBColorSpace;

  const set = { map, bumpMap };
  leatherCache.set(key, set);
  return set;
}

export function getMetalTextures(hexColor: string): MaterialTextureSet {
  const key = hexColor.toLowerCase();
  const cached = metalCache.get(key);
  if (cached) return cached;

  const [r, g, b] = parseHexRgb(hexColor);
  const size = 256;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = size;
  mapCanvas.height = size;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;

  const mCtx = mapCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rand = seededRand(r * 31 + g * 17 + b);

  if (mCtx && bCtx) {
    mCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    mCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = 'rgb(135, 135, 135)';
    bCtx.fillRect(0, 0, size, size);

    // Brushed metal lines
    for (let y = 0; y < size; y++) {
      const alpha = 0.03 + Math.random() * 0.05;
      const colorVal = Math.floor(150 + Math.random() * 80);
      bCtx.strokeStyle = `rgba(${colorVal}, ${colorVal}, ${colorVal}, ${alpha})`;
      bCtx.lineWidth = 0.5;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
    }

    // Scratches
    const scratchCount = Math.floor((size * size) / 30000);
    for (let i = 0; i < scratchCount; i++) {
      const sx = Math.random() * size;
      const sy = Math.random() * size;
      const len = 20 + Math.random() * 60;
      const angle = Math.random() * Math.PI * 2;
      bCtx.strokeStyle = `rgba(180, 180, 180, 0.15)`;
      bCtx.lineWidth = 0.5;
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.SRGBColorSpace;

  const set = { map, bumpMap };
  metalCache.set(key, set);
  return set;
}

export function getCeramicTextures(hexColor: string): THREE.CanvasTexture {
  const key = hexColor.toLowerCase();
  const cached = ceramicCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(hexColor.length * 101 + (hexColor.charCodeAt(0) || 0));

  if (ctx) {
    ctx.fillStyle = '#f0ebe2';
    ctx.fillRect(0, 0, size, size);

    const glazePasses = 4;
    for (let i = 0; i < glazePasses; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const r = 80 + Math.random() * 120;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      gradient.addColorStop(0, `rgba(232, 244, 253, ${0.02 + i * 0.01})`);
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
    }

    const crackleCount = Math.floor((size * size) / 15000);
    for (let i = 0; i < crackleCount; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const segments = 3 + Math.floor(Math.random() * 4);
      ctx.strokeStyle = `rgba(200, 200, 200, 0.08)`;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < segments; s++) {
        const angle = Math.random() * Math.PI * 2;
        const len = 5 + Math.random() * 15;
        ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  ceramicCache.set(key, tex);
  return tex;
}

export function getGlassTextures(hexColor: string): THREE.CanvasTexture {
  const key = hexColor.toLowerCase();
  const cached = glassCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = hexColor || 'rgba(232, 244, 253, 0.15)';
    ctx.fillRect(0, 0, size, size);

    const streakCount = Math.floor(size / 20);
    for (let i = 0; i < streakCount; i++) {
      const y = (i / streakCount) * size + Math.random() * 5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (Math.random() - 0.5) * 10);
      ctx.stroke();
    }

    const bubbleCount = Math.floor((size * size) / 20000);
    for (let i = 0; i < bubbleCount; i++) {
      const bx = Math.random() * size;
      const by = Math.random() * size;
      const br = 2 + Math.random() * 6;
      const gradient = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  floorCache.set(finishKey, tex);
  return tex;
}

/** AI-powered photo analysis for furniture detection */
export interface PhotoAnalysisResult {
  detectedShape: string | null;
  suggestedDimensions: {
    widthCm: number;
    heightCm: number;
    depthCm: number;
  } | null;
  confidence: number;
  furnitureType: string;
  notes: string[];
}

/** Analyze a product photo to detect furniture type and dimensions */
export function analyzeProductPhoto(
  imageUrl: string,
  onProgress?: (progress: number) => void // TODO: Implement progress tracking
): Promise<PhotoAnalysisResult> {
  /** TODO: Integrate with AI services:
   *  - Google Vision AI / Product Search
   *  - CLIP (OpenAI) for image-text matching
   *  - Custom furniture detection models
   *  - Photogrammetry services (Polyline, etc.)
   */
  return new Promise(resolve => {
    setTimeout(() => {
      resolve({
        detectedShape: null,
        suggestedDimensions: null,
        confidence: 0,
        furnitureType: 'unknown',
        notes: [
          'AI analysis not yet integrated',
          'Please upload a clear photo of the furniture',
          'Ensure the photo shows the full product from multiple angles',
        ],
      });
    }, 500);
  });
}

export function getRoomFloorTexture(finishKey: string): THREE.CanvasTexture {
  const cached = floorCache.get(finishKey);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = seededRand(finishKey.length * 101 + finishKey.charCodeAt(0));

  if (ctx) {
    if (finishKey === 'marmol') {
      ctx.fillStyle = '#eeebe4';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 12; i++) {
        ctx.strokeStyle = 'rgba(155, 150, 142, 0.25)';
        ctx.lineWidth = 1 + rand() * 2;
        ctx.beginPath();
        ctx.moveTo(rand() * size, 0);
        ctx.bezierCurveTo(rand() * size, size * 0.35, rand() * size, size * 0.7, rand() * size, size);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(180, 175, 168, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0, 0, size / 2, size / 2);
      ctx.strokeRect(size / 2, size / 2, size / 2, size / 2);
    } else if (finishKey === 'concreto') {
      ctx.fillStyle = '#c8c5bf';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 320; i++) {
        const v = Math.round(180 + (rand() - 0.5) * 28);
        ctx.fillStyle = `rgba(${v}, ${v - 2}, ${v - 5}, 0.32)`;
        ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 6, 3 + rand() * 6);
      }
    } else {
      const baseRgb = finishKey === 'nogal' ? [148, 106, 74] : [221, 194, 158];
      const plankH = 32;
      for (let y = 0; y < size; y += plankH) {
        const tone = 0.92 + rand() * 0.14;
        ctx.fillStyle = `rgb(${Math.round(baseRgb[0]! * tone)}, ${Math.round(baseRgb[1]! * tone)}, ${Math.round(baseRgb[2]! * tone)})`;
        ctx.fillRect(0, y, size, plankH - 1);
        ctx.fillStyle = 'rgba(45, 28, 16, 0.16)';
        ctx.fillRect(0, y + plankH - 1, size, 1);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  floorCache.set(finishKey, tex);
  return tex;
}
