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
}

const woodCache = new Map<string, MaterialTextureSet>();
const fabricCache = new Map<string, MaterialTextureSet>();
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
