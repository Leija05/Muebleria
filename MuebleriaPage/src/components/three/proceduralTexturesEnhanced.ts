import * as THREE from 'three';

export interface PBRTextures {
  map: THREE.Texture;
  bumpMap: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
  metalnessMap: THREE.Texture;
  displacementMap: THREE.Texture;
}

export interface MaterialPreset {
  name: string;
  color: string;
  roughness: number;
  metalness: number;
  bumpScale: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  transmission?: number;
  ior?: number;
  thickness?: number;
  sheen?: number;
  sheenRoughness?: number;
  envMapIntensity?: number;
  textures: PBRTextures;
}

const textureCache = new Map<string, PBRTextures>();
const presetCache = new Map<string, MaterialPreset[]>();

function createCanvasTexture(width: number, height: number, drawFn: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create canvas context');
  drawFn(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createNormalFromHeight(heightMap: THREE.Texture, scale = 1): THREE.Texture {
  const canvas = document.createElement('canvas');
  const size = 512;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to create canvas context');

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = size;
  tempCanvas.height = size;
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('Failed to create temp canvas context');

  const img = heightMap.image as HTMLCanvasElement;
  tempCtx.drawImage(img, 0, 0, size, size);
  const imgData = tempCtx.getImageData(0, 0, size, size);
  const data = imgData.data;
  const normalData = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hL = x > 0 ? data[(y * size + x - 1) * 4] : data[idx];
      const hR = x < size - 1 ? data[(y * size + x + 1) * 4] : data[idx];
      const hU = y > 0 ? data[((y - 1) * size + x) * 4] : data[idx];
      const hD = y < size - 1 ? data[((y + 1) * size + x) * 4] : data[idx];

      const dx = (hR! - hL!) * scale;
      const dy = (hD! - hU!) * scale;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const nx = (dx / len) * 0.5 + 0.5;
      const ny = (dy / len) * 0.5 + 0.5;
      const nz = (1 / len) * 0.5 + 0.5;

      normalData[idx] = nx * 255;
      normalData[idx + 1] = ny * 255;
      normalData[idx + 2] = nz * 255;
      normalData[idx + 3] = 255;
    }
  }

  ctx.putImageData(new ImageData(normalData, size, size), 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function generateWoodGrain(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, grainScale: number = 1): void {
  const baseColor = new THREE.Color(color);
  const dark = new THREE.Color(color).offsetHSL(0, 0.05, -0.25);
  const light = new THREE.Color(color).offsetHSL(0, -0.05, 0.2);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  const rings = Math.floor(w / (40 * grainScale));
  for (let i = 0; i < rings; i++) {
    const cx = w * 0.3 + Math.sin(i * 0.7) * w * 0.2;
    const cy = h * 0.5 + Math.cos(i * 1.3) * h * 0.15;
    const rx = (15 + i * 3) * grainScale;
    const ry = (8 + i * 2) * grainScale;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
    gradient.addColorStop(0, `#${light.getHexString()}`);
    gradient.addColorStop(0.4, `#${baseColor.getHexString()}`);
    gradient.addColorStop(0.7, `#${dark.getHexString()}`);
    gradient.addColorStop(1, `#${baseColor.getHexString()}`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, Math.sin(i) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  const grainLines = Math.floor(h / (3 * grainScale));
  for (let i = 0; i < grainLines; i++) {
    const y = (i / grainLines) * h;
    const variance = Math.sin(i * 0.5) * 2;
    ctx.strokeStyle = `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0.12)`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, y + variance);
    for (let x = 0; x < w; x += 5) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 1.5 + variance);
    }
    ctx.stroke();
  }

  const knotCount = Math.floor((w * h) / 80000);
  for (let k = 0; k < knotCount; k++) {
    const kx = Math.random() * w;
    const ky = Math.random() * h;
    const kr = (5 + Math.random() * 10) * grainScale;
    const gradient = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr);
    gradient.addColorStop(0, `rgba(${Math.floor(light.r * 255)}, ${Math.floor(light.g * 255)}, ${Math.floor(light.b * 255)}, 0.4)`);
    gradient.addColorStop(0.3, `rgba(${Math.floor(baseColor.r * 255)}, ${Math.floor(baseColor.g * 255)}, ${Math.floor(baseColor.b * 255)}, 0.6)`);
    gradient.addColorStop(0.7, `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0.8)`);
    gradient.addColorStop(1, `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0.3)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(kx, ky, kr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function generateFabricWeave(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, weaveScale: number = 1): void {
  const baseColor = new THREE.Color(color);
  const dark = new THREE.Color(color).offsetHSL(0, 0.08, -0.15);
  const light = new THREE.Color(color).offsetHSL(0, -0.08, 0.12);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  const threadW = Math.max(1, Math.floor(4 * weaveScale));
  const threadH = Math.max(1, Math.floor(4 * weaveScale));
  const spacing = Math.max(2, Math.floor(5 * weaveScale));

  for (let y = 0; y < h; y += spacing) {
    for (let x = 0; x < w; x += spacing) {
      const isWarp = (Math.floor(x / spacing) + Math.floor(y / spacing)) % 2 === 0;
      const threadColor = isWarp ? light : dark;
      ctx.fillStyle = `rgba(${Math.floor(threadColor.r * 255)}, ${Math.floor(threadColor.g * 255)}, ${Math.floor(threadColor.b * 255)}, 0.25)`;
      if (isWarp) {
        ctx.fillRect(x, y, threadW, h);
      } else {
        ctx.fillRect(x, y, w, threadH);
      }
    }
  }

  const highlightPasses = 3;
  for (let p = 0; p < highlightPasses; p++) {
    const hy = Math.random() * h;
    const hx = Math.random() * w;
    const hr = 50 + Math.random() * 80;
    const gradient = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    gradient.addColorStop(0, `rgba(255,255,255,${0.03 + p * 0.01})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }
}

function generateLeatherGrain(ctx: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  const baseColor = new THREE.Color(color);
  const dark = new THREE.Color(color).offsetHSL(0, 0.1, -0.2);
  const light = new THREE.Color(color).offsetHSL(0, -0.1, 0.15);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  const poreCount = Math.floor((w * h) / 2000);
  for (let i = 0; i < poreCount; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    const pr = 1 + Math.random() * 2;
    const shade = Math.random() > 0.5 ? light : dark;
    ctx.fillStyle = `rgba(${Math.floor(shade.r * 255)}, ${Math.floor(shade.g * 255)}, ${Math.floor(shade.b * 255)}, ${0.15 + Math.random() * 0.15})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  const creaseCount = Math.floor(w / 80);
  for (let i = 0; i < creaseCount; i++) {
    const cx = Math.random() * w;
    const cy = Math.random() * h;
    const len = 30 + Math.random() * 80;
    const angle = Math.random() * Math.PI * 2;
    const gradient = ctx.createLinearGradient(
      cx - Math.cos(angle) * len / 2,
      cy - Math.sin(angle) * len / 2,
      cx + Math.cos(angle) * len / 2,
      cy + Math.sin(angle) * len / 2
    );
    gradient.addColorStop(0, `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0)`);
    gradient.addColorStop(0.5, `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0.12)`);
    gradient.addColorStop(1, `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0)`);
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angle) * len / 2, cy - Math.sin(angle) * len / 2);
    ctx.lineTo(cx + Math.cos(angle) * len / 2, cy + Math.sin(angle) * len / 2);
    ctx.stroke();
  }
}

function generateBrushedMetal(ctx: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  const baseColor = new THREE.Color(color);
  const dark = new THREE.Color(color).offsetHSL(0, 0, -0.1);
  const light = new THREE.Color(color).offsetHSL(0, 0, 0.1);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const alpha = 0.02 + Math.random() * 0.04;
    ctx.strokeStyle = `rgba(${Math.floor((Math.random() > 0.5 ? light : dark).r * 255)}, ${Math.floor((Math.random() > 0.5 ? light : dark).g * 255)}, ${Math.floor((Math.random() > 0.5 ? light : dark).b * 255)}, ${alpha})`;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const scratchCount = Math.floor((w * h) / 30000);
  for (let i = 0; i < scratchCount; i++) {
    const sx = Math.random() * w;
    const sy = Math.random() * h;
    const len = 20 + Math.random() * 60;
    const angle = Math.random() * Math.PI * 2;
    ctx.strokeStyle = `rgba(${Math.floor(light.r * 255)}, ${Math.floor(light.g * 255)}, ${Math.floor(light.b * 255)}, 0.15)`;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    ctx.stroke();
  }
}

function generateCeramic(ctx: CanvasRenderingContext2D, w: number, h: number, color: string): void {
  const baseColor = new THREE.Color(color);
  const dark = new THREE.Color(color).offsetHSL(0, 0.05, -0.08);
  const light = new THREE.Color(color).offsetHSL(0, -0.05, 0.06);

  ctx.fillStyle = `#${baseColor.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  const glazePasses = 4;
  for (let i = 0; i < glazePasses; i++) {
    const cx = Math.random() * w;
    const cy = Math.random() * h;
    const r = 80 + Math.random() * 120;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    gradient.addColorStop(0, `rgba(${Math.floor(light.r * 255)}, ${Math.floor(light.g * 255)}, ${Math.floor(light.b * 255)}, ${0.02 + i * 0.01})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }

  const crackleCount = Math.floor((w * h) / 15000);
  for (let i = 0; i < crackleCount; i++) {
    const cx = Math.random() * w;
    const cy = Math.random() * h;
    const segments = 3 + Math.floor(Math.random() * 4);
    ctx.strokeStyle = `rgba(${Math.floor(dark.r * 255)}, ${Math.floor(dark.g * 255)}, ${Math.floor(dark.b * 255)}, 0.08)`;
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

function generateGlassTexture(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = 'rgba(232, 244, 253, 0.15)';
  ctx.fillRect(0, 0, w, h);

  const streakCount = Math.floor(h / 20);
  for (let i = 0; i < streakCount; i++) {
    const y = (i / streakCount) * h + Math.random() * 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (Math.random() - 0.5) * 10);
    ctx.stroke();
  }

  const bubbleCount = Math.floor((w * h) / 20000);
  for (let i = 0; i < bubbleCount; i++) {
    const bx = Math.random() * w;
    const by = Math.random() * h;
    const br = 2 + Math.random() * 6;
    const gradient = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    gradient.addColorStop(0, 'rgba(255,255,255,0.1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
}

function generateRoughnessMap(ctx: CanvasRenderingContext2D, w: number, h: number, baseRoughness: number, variation: number): void {
  const baseVal = Math.floor(baseRoughness * 255);
  ctx.fillStyle = `rgb(${baseVal}, ${baseVal}, ${baseVal})`;
  ctx.fillRect(0, 0, w, h);

  const noisePasses = 3;
  for (let p = 0; p < noisePasses; p++) {
    const scale = 2 ** p;
    for (let y = 0; y < h; y += scale) {
      for (let x = 0; x < w; x += scale) {
        const val = baseVal + (Math.random() - 0.5) * variation * 255;
        ctx.fillStyle = `rgb(${Math.floor(val)}, ${Math.floor(val)}, ${Math.floor(val)})`;
        ctx.fillRect(x, y, scale, scale);
      }
    }
  }
}

function generateAOMap(ctx: CanvasRenderingContext2D, w: number, h: number, depth: number): void {
  ctx.fillStyle = 'rgb(255, 255, 255)';
  ctx.fillRect(0, 0, w, h);

  const shadowCount = Math.floor((w * h) / 5000);
  for (let i = 0; i < shadowCount; i++) {
    const cx = Math.random() * w;
    const cy = Math.random() * h;
    const r = 20 + Math.random() * 60;
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    gradient.addColorStop(0, `rgba(0,0,0,${0.15 * depth})`);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }
}

function generateDisplacementMap(ctx: CanvasRenderingContext2D, w: number, h: number, _color: string, type: 'wood' | 'fabric' | 'leather' | 'metal' | 'ceramic'): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  if (type === 'wood') {
    const rings = Math.floor(w / 50);
    for (let i = 0; i < rings; i++) {
      const cx = w * 0.3 + Math.sin(i * 0.7) * w * 0.2;
      const cy = h * 0.5 + Math.cos(i * 1.3) * h * 0.15;
      const rx = 15 + i * 3;
      const ry = 8 + i * 2;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      gradient.addColorStop(0, '#ffffff');
      gradient.addColorStop(0.5, '#e0e0e0');
      gradient.addColorStop(1, '#ffffff');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, Math.sin(i) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'fabric') {
    const spacing = 5;
    for (let y = 0; y < h; y += spacing) {
      for (let x = 0; x < w; x += spacing) {
        const isWarp = (Math.floor(x / spacing) + Math.floor(y / spacing)) % 2 === 0;
        const val = isWarp ? 240 : 220;
        ctx.fillStyle = `rgb(${val}, ${val}, ${val})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else if (type === 'leather') {
    const poreCount = Math.floor((w * h) / 2000);
    for (let i = 0; i < poreCount; i++) {
      const px = Math.random() * w;
      const py = Math.random() * h;
      const pr = 1 + Math.random() * 2;
      const gradient = ctx.createRadialGradient(px, py, 0, px, py, pr);
      gradient.addColorStop(0, '#f0f0f0');
      gradient.addColorStop(1, '#ffffff');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function createPBRTextures(color: string, type: 'wood' | 'fabric' | 'leather' | 'metal' | 'ceramic' | 'glass', options: {
  roughness?: number;
  metalness?: number;
  scale?: number;
  detailLevel?: 'low' | 'medium' | 'high' | 'ultra';
} = {}): PBRTextures {
  const cacheKey = `${color}-${type}-${options.roughness ?? 0.5}-${options.metalness ?? 0}-${options.scale ?? 1}-${options.detailLevel ?? 'high'}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = options.detailLevel === 'ultra' ? 1024 : options.detailLevel === 'high' ? 512 : 256;
  const roughness = options.roughness ?? (type === 'metal' ? 0.3 : type === 'glass' ? 0.05 : type === 'ceramic' ? 0.22 : type === 'leather' ? 0.65 : type === 'wood' ? 0.42 : 0.84);
  const metalness = options.metalness ?? (type === 'metal' ? 0.85 : type === 'glass' ? 0.1 : 0);
  const scale = options.scale ?? 1;

  let map: THREE.Texture;
  let bumpMap: THREE.Texture;
  let roughnessMap: THREE.Texture;
  let aoMap: THREE.Texture;
  let displacementMap: THREE.Texture;
  let metalnessMap: THREE.Texture;
  let normalMap: THREE.Texture;

  if (type === 'wood') {
    map = createCanvasTexture(size, size, (ctx) => generateWoodGrain(ctx, size, size, color, scale));
    bumpMap = createCanvasTexture(size, size, (ctx) => generateWoodGrain(ctx, size, size, color, scale));
    displacementMap = createCanvasTexture(size, size, (ctx) => generateDisplacementMap(ctx, size, size, color, 'wood'));
  } else if (type === 'fabric') {
    map = createCanvasTexture(size, size, (ctx) => generateFabricWeave(ctx, size, size, color, scale));
    bumpMap = createCanvasTexture(size, size, (ctx) => generateFabricWeave(ctx, size, size, color, scale));
    displacementMap = createCanvasTexture(size, size, (ctx) => generateDisplacementMap(ctx, size, size, color, 'fabric'));
  } else if (type === 'leather') {
    map = createCanvasTexture(size, size, (ctx) => generateLeatherGrain(ctx, size, size, color));
    bumpMap = createCanvasTexture(size, size, (ctx) => generateLeatherGrain(ctx, size, size, color));
    displacementMap = createCanvasTexture(size, size, (ctx) => generateDisplacementMap(ctx, size, size, color, 'leather'));
  } else if (type === 'metal') {
    map = createCanvasTexture(size, size, (ctx) => generateBrushedMetal(ctx, size, size, color));
    bumpMap = createCanvasTexture(size, size, (ctx) => generateBrushedMetal(ctx, size, size, color));
    displacementMap = createCanvasTexture(size, size, (ctx) => generateDisplacementMap(ctx, size, size, color, 'metal'));
  } else if (type === 'ceramic') {
    map = createCanvasTexture(size, size, (ctx) => generateCeramic(ctx, size, size, color));
    bumpMap = createCanvasTexture(size, size, (ctx) => generateCeramic(ctx, size, size, color));
    displacementMap = createCanvasTexture(size, size, (ctx) => generateDisplacementMap(ctx, size, size, color, 'ceramic'));
  } else {
    map = createCanvasTexture(size, size, (ctx) => generateGlassTexture(ctx, size, size));
    bumpMap = map.clone();
    bumpMap.needsUpdate = true;
    displacementMap = createCanvasTexture(size, size, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size); });
  }

  roughnessMap = createCanvasTexture(size, size, (ctx) => generateRoughnessMap(ctx, size, size, roughness, 0.15));
  aoMap = createCanvasTexture(size, size, (ctx) => generateAOMap(ctx, size, size, 0.5));
  metalnessMap = createCanvasTexture(size, size, (ctx) => {
    const val = Math.floor(metalness * 255);
    ctx.fillStyle = `rgb(${val}, ${val}, ${val})`;
    ctx.fillRect(0, 0, size, size);
  });

  normalMap = createNormalFromHeight(bumpMap, type === 'fabric' ? 1.5 : type === 'leather' ? 1.2 : 1);

  const textures: PBRTextures = {
    map,
    bumpMap,
    normalMap,
    roughnessMap,
    aoMap,
    metalnessMap,
    displacementMap,
  };

  textureCache.set(cacheKey, textures);
  return textures;
}

export function getWoodPresets(baseColor: string): MaterialPreset[] {
  const cacheKey = `wood-${baseColor}`;
  if (presetCache.has(cacheKey)) return presetCache.get(cacheKey)!;

  const textures = createPBRTextures(baseColor, 'wood', { roughness: 0.42, metalness: 0.04, detailLevel: 'high' });
  const presets: MaterialPreset[] = [
    {
      name: 'Roble Natural',
      color: '#b4532a',
      roughness: 0.42,
      metalness: 0.04,
      bumpScale: 0.008,
      envMapIntensity: 1.0,
      textures,
    },
    {
      name: 'Nogal Oscuro',
      color: '#3d2314',
      roughness: 0.45,
      metalness: 0.05,
      bumpScale: 0.01,
      envMapIntensity: 0.9,
      textures: createPBRTextures('#3d2314', 'wood', { roughness: 0.45, metalness: 0.05 }),
    },
    {
      name: 'Roble Blanqueado',
      color: '#d4c4b0',
      roughness: 0.4,
      metalness: 0.03,
      bumpScale: 0.007,
      envMapIntensity: 1.1,
      textures: createPBRTextures('#d4c4b0', 'wood', { roughness: 0.4, metalness: 0.03 }),
    },
    {
      name: 'Cerezo',
      color: '#8b3e2f',
      roughness: 0.38,
      metalness: 0.04,
      bumpScale: 0.009,
      envMapIntensity: 1.0,
      textures: createPBRTextures('#8b3e2f', 'wood', { roughness: 0.38, metalness: 0.04 }),
    },
    {
      name: 'Teca',
      color: '#c9964a',
      roughness: 0.4,
      metalness: 0.05,
      bumpScale: 0.008,
      envMapIntensity: 1.0,
      textures: createPBRTextures('#c9964a', 'wood', { roughness: 0.4, metalness: 0.05 }),
    },
    {
      name: 'Wengué',
      color: '#2b1d1a',
      roughness: 0.48,
      metalness: 0.06,
      bumpScale: 0.01,
      envMapIntensity: 0.8,
      textures: createPBRTextures('#2b1d1a', 'wood', { roughness: 0.48, metalness: 0.06 }),
    },
    {
      name: 'Arce',
      color: '#e8d5b7',
      roughness: 0.38,
      metalness: 0.03,
      bumpScale: 0.006,
      envMapIntensity: 1.15,
      textures: createPBRTextures('#e8d5b7', 'wood', { roughness: 0.38, metalness: 0.03 }),
    },
    {
      name: 'Olmo',
      color: '#a67c52',
      roughness: 0.44,
      metalness: 0.04,
      bumpScale: 0.009,
      envMapIntensity: 0.95,
      textures: createPBRTextures('#a67c52', 'wood', { roughness: 0.44, metalness: 0.04 }),
    },
  ];
  presetCache.set(cacheKey, presets);
  return presets;
}

export function getFabricPresets(baseColor: string): MaterialPreset[] {
  const cacheKey = `fabric-${baseColor}`;
  if (presetCache.has(cacheKey)) return presetCache.get(cacheKey)!;

  const textures = createPBRTextures(baseColor, 'fabric', { roughness: 0.84, metalness: 0, detailLevel: 'high' });
  const presets: MaterialPreset[] = [
    {
      name: 'Lino Natural',
      color: '#f5f0e6',
      roughness: 0.88,
      metalness: 0,
      bumpScale: 0.012,
      sheen: 0.15,
      sheenRoughness: 0.6,
      envMapIntensity: 0.8,
      textures,
    },
    {
      name: 'Terciopelo',
      color: '#4a2c5a',
      roughness: 0.75,
      metalness: 0,
      bumpScale: 0.015,
      sheen: 0.35,
      sheenRoughness: 0.4,
      envMapIntensity: 0.9,
      textures: createPBRTextures('#4a2c5a', 'fabric', { roughness: 0.75, metalness: 0 }),
    },
    {
      name: 'Chenilla',
      color: '#c47c5c',
      roughness: 0.82,
      metalness: 0,
      bumpScale: 0.013,
      sheen: 0.2,
      sheenRoughness: 0.5,
      envMapIntensity: 0.85,
      textures: createPBRTextures('#c47c5c', 'fabric', { roughness: 0.82, metalness: 0 }),
    },
    {
      name: 'Bouclé',
      color: '#e8e0d4',
      roughness: 0.9,
      metalness: 0,
      bumpScale: 0.018,
      sheen: 0.1,
      sheenRoughness: 0.7,
      envMapIntensity: 0.75,
      textures: createPBRTextures('#e8e0d4', 'fabric', { roughness: 0.9, metalness: 0 }),
    },
    {
      name: 'Tela Canvas',
      color: '#d4c8b8',
      roughness: 0.86,
      metalness: 0,
      bumpScale: 0.011,
      sheen: 0.08,
      sheenRoughness: 0.65,
      envMapIntensity: 0.8,
      textures: createPBRTextures('#d4c8b8', 'fabric', { roughness: 0.86, metalness: 0 }),
    },
    {
      name: 'Microfibra',
      color: '#6b5b4f',
      roughness: 0.78,
      metalness: 0,
      bumpScale: 0.01,
      sheen: 0.25,
      sheenRoughness: 0.45,
      envMapIntensity: 0.9,
      textures: createPBRTextures('#6b5b4f', 'fabric', { roughness: 0.78, metalness: 0 }),
    },
  ];
  presetCache.set(cacheKey, presets);
  return presets;
}

export function getLeatherPresets(baseColor: string): MaterialPreset[] {
  const cacheKey = `leather-${baseColor}`;
  if (presetCache.has(cacheKey)) return presetCache.get(cacheKey)!;

  const textures = createPBRTextures(baseColor, 'leather', { roughness: 0.65, metalness: 0, detailLevel: 'high' });
  const presets: MaterialPreset[] = [
    {
      name: 'Cuero Natural',
      color: '#8b5a3c',
      roughness: 0.65,
      metalness: 0,
      bumpScale: 0.012,
      envMapIntensity: 0.9,
      textures,
    },
    {
      name: 'Cuero Negro',
      color: '#1a1a1a',
      roughness: 0.6,
      metalness: 0.05,
      bumpScale: 0.01,
      envMapIntensity: 1.0,
      textures: createPBRTextures('#1a1a1a', 'leather', { roughness: 0.6, metalness: 0.05 }),
    },
    {
      name: 'Cuero Blanco',
      color: '#f5f0e6',
      roughness: 0.68,
      metalness: 0,
      bumpScale: 0.01,
      envMapIntensity: 1.05,
      textures: createPBRTextures('#f5f0e6', 'leather', { roughness: 0.68, metalness: 0 }),
    },
    {
      name: 'Cuero Caramelo',
      color: '#c4904c',
      roughness: 0.62,
      metalness: 0,
      bumpScale: 0.011,
      envMapIntensity: 0.95,
      textures: createPBRTextures('#c4904c', 'leather', { roughness: 0.62, metalness: 0 }),
    },
  ];
  presetCache.set(cacheKey, presets);
  return presets;
}

export function getMetalPresets(baseColor: string): MaterialPreset[] {
  const cacheKey = `metal-${baseColor}`;
  if (presetCache.has(cacheKey)) return presetCache.get(cacheKey)!;

  const presets: MaterialPreset[] = [
    {
      name: 'Acero Cepillado',
      color: '#34363a',
      roughness: 0.35,
      metalness: 0.72,
      bumpScale: 0.005,
      envMapIntensity: 1.2,
      textures: createPBRTextures('#34363a', 'metal', { roughness: 0.35, metalness: 0.72 }),
    },
    {
      name: 'Latón Pulido',
      color: '#d4a36a',
      roughness: 0.2,
      metalness: 0.92,
      bumpScale: 0.003,
      clearcoat: 0.3,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.3,
      textures: createPBRTextures('#d4a36a', 'metal', { roughness: 0.2, metalness: 0.92 }),
    },
    {
      name: 'Cromo',
      color: '#c8ccd0',
      roughness: 0.1,
      metalness: 0.98,
      bumpScale: 0.002,
      clearcoat: 0.5,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.4,
      textures: createPBRTextures('#c8ccd0', 'metal', { roughness: 0.1, metalness: 0.98 }),
    },
    {
      name: 'Cobre',
      color: '#b87333',
      roughness: 0.25,
      metalness: 0.88,
      bumpScale: 0.004,
      envMapIntensity: 1.2,
      textures: createPBRTextures('#b87333', 'metal', { roughness: 0.25, metalness: 0.88 }),
    },
    {
      name: 'Negro Mate',
      color: '#1a1a1a',
      roughness: 0.6,
      metalness: 0.7,
      bumpScale: 0.006,
      envMapIntensity: 0.9,
      textures: createPBRTextures('#1a1a1a', 'metal', { roughness: 0.6, metalness: 0.7 }),
    },
    {
      name: 'Oro Rosa',
      color: '#e8b4a0',
      roughness: 0.18,
      metalness: 0.9,
      bumpScale: 0.003,
      clearcoat: 0.4,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
      textures: createPBRTextures('#e8b4a0', 'metal', { roughness: 0.18, metalness: 0.9 }),
    },
  ];
  presetCache.set(cacheKey, presets);
  return presets;
}

export function getGlassPresets(): MaterialPreset[] {
  if (presetCache.has('glass')) return presetCache.get('glass')!;

  const presets: MaterialPreset[] = [
    {
      name: 'Vidrio Claro',
      color: '#e8f4fd',
      roughness: 0.05,
      metalness: 0.1,
      bumpScale: 0.001,
      transmission: 0.95,
      thickness: 0.008,
      ior: 1.52,
      envMapIntensity: 1.5,
      textures: createPBRTextures('#e8f4fd', 'glass', { roughness: 0.05, metalness: 0.1 }),
    },
    {
      name: 'Vidrio Ahumado',
      color: '#2d3a4a',
      roughness: 0.08,
      metalness: 0.15,
      bumpScale: 0.001,
      transmission: 0.75,
      thickness: 0.01,
      ior: 1.52,
      envMapIntensity: 1.3,
      textures: createPBRTextures('#2d3a4a', 'glass', { roughness: 0.08, metalness: 0.15 }),
    },
    {
      name: 'Vidrio Esmerilado',
      color: '#e8e8e8',
      roughness: 0.35,
      metalness: 0.05,
      bumpScale: 0.005,
      transmission: 0.6,
      thickness: 0.012,
      ior: 1.5,
      envMapIntensity: 1.0,
      textures: createPBRTextures('#e8e8e8', 'glass', { roughness: 0.35, metalness: 0.05 }),
    },
    {
      name: 'Espejo',
      color: '#1a1a1a',
      roughness: 0.02,
      metalness: 0.98,
      bumpScale: 0.001,
      envMapIntensity: 1.5,
      textures: createPBRTextures('#1a1a1a', 'glass', { roughness: 0.02, metalness: 0.98 }),
    },
  ];
  presetCache.set('glass', presets);
  return presets;
}

export function getCeramicPresets(baseColor: string): MaterialPreset[] {
  const cacheKey = `ceramic-${baseColor}`;
  if (presetCache.has(cacheKey)) return presetCache.get(cacheKey)!;

  const presets: MaterialPreset[] = [
    {
      name: 'Cerámica Blanca',
      color: '#f1ece4',
      roughness: 0.18,
      metalness: 0.03,
      bumpScale: 0.004,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.1,
      textures: createPBRTextures('#f1ece4', 'ceramic', { roughness: 0.18, metalness: 0.03 }),
    },
    {
      name: 'Cerámica Terracota',
      color: '#c45d2e',
      roughness: 0.25,
      metalness: 0.04,
      bumpScale: 0.006,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.0,
      textures: createPBRTextures('#c45d2e', 'ceramic', { roughness: 0.25, metalness: 0.04 }),
    },
    {
      name: 'Porcelana',
      color: '#faf9f5',
      roughness: 0.12,
      metalness: 0.02,
      bumpScale: 0.003,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.2,
      textures: createPBRTextures('#faf9f5', 'ceramic', { roughness: 0.12, metalness: 0.02 }),
    },
    {
      name: 'Gres',
      color: '#8b7a6a',
      roughness: 0.32,
      metalness: 0.05,
      bumpScale: 0.008,
      clearcoat: 0.3,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.9,
      textures: createPBRTextures('#8b7a6a', 'ceramic', { roughness: 0.32, metalness: 0.05 }),
    },
  ];
  presetCache.set(cacheKey, presets);
  return presets;
}

export function getMaterialPreset(type: 'wood' | 'fabric' | 'leather' | 'metal' | 'ceramic' | 'glass', baseColor: string, index = 0): MaterialPreset {
  let presets: MaterialPreset[];
  switch (type) {
    case 'wood': presets = getWoodPresets(baseColor); break;
    case 'fabric': presets = getFabricPresets(baseColor); break;
    case 'leather': presets = getLeatherPresets(baseColor); break;
    case 'metal': presets = getMetalPresets(baseColor); break;
    case 'ceramic': presets = getCeramicPresets(baseColor); break;
    case 'glass': presets = getGlassPresets(); break;
    default: throw new Error(`Unknown material type: ${type}`);
  }
  return presets[index % presets.length]!;
}

export function clearTextureCache(): void {
  textureCache.clear();
  presetCache.clear();
}

export function getCacheStats(): { textures: number; presets: number } {
  return { textures: textureCache.size, presets: presetCache.size };
}

export function createMaterialFromPreset(preset: MaterialPreset): THREE.Material {
  const hasTransmission = (preset.transmission ?? 0) > 0;
  const hasClearcoat = (preset.clearcoat ?? 0) > 0;
  const hasSheen = (preset.sheen ?? 0) > 0;
  const usePhysical = hasTransmission || hasClearcoat || hasSheen;

  const commonProps = {
    color: preset.color,
    map: preset.textures.map,
    bumpMap: preset.textures.bumpMap,
    bumpScale: preset.bumpScale,
    normalMap: preset.textures.normalMap,
    roughnessMap: preset.textures.roughnessMap,
    metalnessMap: preset.textures.metalnessMap,
    aoMap: preset.textures.aoMap,
    displacementMap: preset.textures.displacementMap,
    displacementScale: 0.005,
    roughness: preset.roughness,
    metalness: preset.metalness,
    envMapIntensity: preset.envMapIntensity ?? 1,
    clearcoat: preset.clearcoat ?? 0,
    clearcoatRoughness: preset.clearcoatRoughness ?? 0,
    sheen: preset.sheen ?? 0,
    sheenRoughness: preset.sheenRoughness ?? 0.5,
  };

  if (usePhysical) {
    return new THREE.MeshPhysicalMaterial({
      ...commonProps,
      transmission: preset.transmission ?? 0,
      thickness: preset.thickness ?? 0,
      ior: preset.ior ?? 1.5,
    });
  }

  return new THREE.MeshStandardMaterial(commonProps);
}

export const materialPresets = {
  wood: (baseColor: string) => getWoodPresets(baseColor),
  fabric: (baseColor: string) => getFabricPresets(baseColor),
  leather: (baseColor: string) => getLeatherPresets(baseColor),
  metal: (baseColor: string) => getMetalPresets(baseColor),
  ceramic: (baseColor: string) => getCeramicPresets(baseColor),
  glass: () => getGlassPresets(),
};

export function createAnisotropicMaterial(baseColor: string, direction: 'x' | 'y' | 'z' = 'x'): THREE.MeshPhysicalMaterial {
  const textures = createPBRTextures(baseColor, 'metal', { roughness: 0.3, metalness: 0.8, detailLevel: 'high' });
  return new THREE.MeshPhysicalMaterial({
    color: baseColor,
    map: textures.map,
    roughnessMap: textures.roughnessMap,
    metalnessMap: textures.metalnessMap,
    normalMap: textures.normalMap,
    roughness: 0.3,
    metalness: 0.8,
    clearcoat: 0.4,
    clearcoatRoughness: 0.15,
    anisotropy: 0.8,
    anisotropyRotation: direction === 'x' ? 0 : direction === 'y' ? Math.PI / 2 : 0,
    envMapIntensity: 1.2,
  });
}

export function createSubsurfaceMaterial(baseColor: string, thickness = 0.03): THREE.MeshPhysicalMaterial {
  const textures = createPBRTextures(baseColor, 'fabric', { roughness: 0.8, metalness: 0, detailLevel: 'high' });
  return new THREE.MeshPhysicalMaterial({
    color: baseColor,
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: 0.012,
    normalMap: textures.normalMap,
    roughness: 0.8,
    metalness: 0,
    thickness,
    transmission: 0.15,
    ior: 1.4,
    attenuationDistance: 0.1,
    attenuationColor: new THREE.Color(baseColor).offsetHSL(0, -0.1, 0.1),
    envMapIntensity: 0.8,
  });
}