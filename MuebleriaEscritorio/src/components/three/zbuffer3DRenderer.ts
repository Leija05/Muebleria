import type { AIPart3D, FurnitureSpec3D } from '@lib/types';

export type ZMaterialFinish = 'matte' | 'wood' | 'fabric' | 'leather' | 'brass' | 'steel' | 'glass' | 'ceramic' | 'emissive';
export type ZSurfaceCurvature = 'flat' | 'pillow' | 'tufted' | 'channel';

export interface ZVec3 {
  x: number;
  y: number;
  z: number;
}

export interface ZTriMesh {
  kind: 'box' | 'bevel' | 'cylinder' | 'sphere';
  w: number;
  h: number;
  d: number;
  rTop?: number;
  rBottom?: number;
  segments?: number;
  x: number;
  y: number;
  z: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  color: string;
  finish?: ZMaterialFinish;
  curvature?: ZSurfaceCurvature;
  tuftCols?: number;
  tuftRows?: number;
  alpha?: number;
  isMainSurface?: boolean;
  worldOffset?: ZVec3;
  worldRotY?: number;
  applyPhoto?: boolean;
}

interface TriVertex {
  sx: number;
  sy: number;
  depth: number;
  wx: number;
  wy: number;
  wz: number;
  u: number;
  v: number;
}

interface RenderTri {
  v0: TriVertex;
  v1: TriVertex;
  v2: TriVertex;
  r: number;
  g: number;
  b: number;
  finish: ZMaterialFinish;
  curvature: ZSurfaceCurvature;
  tuftCols: number;
  tuftRows: number;
  alpha: number;
  applyPhoto: boolean;
  normal: ZVec3;
  tangentU: ZVec3;
  tangentV: ZVec3;
}

export interface PhotoSampleBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  meanLuma: number;
}

const photoBufferCache = new WeakMap<HTMLImageElement, PhotoSampleBuffer>();

/**
 * Extracts a clean 64x64 seamless material texture patch from the foreground furniture region
 * instead of copying the entire room photo (walls, frames, curtains, floor).
 */
export function getPhotoSampleBuffer(img: HTMLImageElement | null): PhotoSampleBuffer | null {
  if (!img || !img.complete || img.naturalWidth <= 0) return null;
  const cached = photoBufferCache.get(img);
  if (cached) return cached;
  try {
    const srcW = 96;
    const srcH = 96;
    const c = document.createElement('canvas');
    c.width = srcW;
    c.height = srcH;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, srcW, srcH);
    const raw = ctx.getImageData(0, 0, srcW, srcH).data;

    // Sample corner background color to exclude walls/windows
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    let bgN = 0;
    for (const [bx, by] of [[2, 2], [srcW - 3, 2], [2, 18], [srcW - 3, 18], [srcW / 2, 2]]) {
      const idx = (Math.floor(by!) * srcW + Math.floor(bx!)) * 4;
      bgR += raw[idx]!;
      bgG += raw[idx + 1]!;
      bgB += raw[idx + 2]!;
      bgN++;
    }
    bgR /= bgN;
    bgG /= bgN;
    bgB /= bgN;

    // Collect foreground pixels from the central furniture bounding box
    const fgIndices: number[] = [];
    for (let y = 18; y < 82; y++) {
      for (let x = 16; x < 80; x++) {
        const idx = (y * srcW + x) * 4;
        const dr = raw[idx]! - bgR;
        const dg = raw[idx + 1]! - bgG;
        const db = raw[idx + 2]! - bgB;
        if (dr * dr + dg * dg + db * db > 900) {
          fgIndices.push(idx);
        }
      }
    }

    if (fgIndices.length < 40) return null;

    // Compute median foreground luminance to keep only consistent material texture samples
    let avgR = 0;
    let avgG = 0;
    let avgB = 0;
    for (const idx of fgIndices) {
      avgR += raw[idx]!;
      avgG += raw[idx + 1]!;
      avgB += raw[idx + 2]!;
    }
    avgR /= fgIndices.length;
    avgG /= fgIndices.length;
    avgB /= fgIndices.length;

    const cleanSamples: number[] = [];
    for (const idx of fgIndices) {
      const dr = raw[idx]! - avgR;
      const dg = raw[idx + 1]! - avgG;
      const db = raw[idx + 2]! - avgB;
      if (dr * dr + dg * dg + db * db < 2800) {
        cleanSamples.push(idx);
      }
    }
    const pool = cleanSamples.length >= 24 ? cleanSamples : fgIndices;

    const outSize = 64;
    const out = new Uint8ClampedArray(outSize * outSize * 4);
    for (let y = 0; y < outSize; y++) {
      for (let x = 0; x < outSize; x++) {
        const sIdx = pool[(y * 13 + x * 7) % pool.length]!;
        const oIdx = (y * outSize + x) * 4;
        // Blend sampled pixel subtly toward foreground mean so there are zero harsh blocks
        out[oIdx] = Math.round(avgR * 0.45 + raw[sIdx]! * 0.55);
        out[oIdx + 1] = Math.round(avgG * 0.45 + raw[sIdx + 1]! * 0.55);
        out[oIdx + 2] = Math.round(avgB * 0.45 + raw[sIdx + 2]! * 0.55);
        out[oIdx + 3] = 255;
      }
    }

    const meanLuma = Math.max(24, (avgR + avgG + avgB) / 3);
    const buf = { data: out, width: outSize, height: outSize, meanLuma };
    photoBufferCache.set(img, buf);
    return buf;
  } catch {
    return null;
  }
}

function parseRgb(color: string): [number, number, number] {
  const clean = color.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  const m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(color.trim());
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return [180, 83, 42];
}

function normalize(v: ZVec3): ZVec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function rotateXYZ(p: ZVec3, rx: number, ry: number, rz: number): ZVec3 {
  let { x, y, z } = p;
  if (rz) {
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    const nx = x * cz - y * sz;
    const ny = x * sz + y * cz;
    x = nx;
    y = ny;
  }
  if (rx) {
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const ny = y * cx - z * sx;
    const nz = y * sx + z * cx;
    y = ny;
    z = nz;
  }
  if (ry) {
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const nx = x * cy - z * sy;
    const nz = x * sy + z * cy;
    x = nx;
    z = nz;
  }
  return { x, y, z };
}

function rotateY(p: ZVec3, rad: number): ZVec3 {
  if (!rad) return p;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: p.x * c - p.z * s, y: p.y, z: p.x * s + p.z * c };
}

function transformCam(p: ZVec3, yaw: number, pitch: number): ZVec3 {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = -z1 * cosP - p.y * sinP;
  return { x: x1, y: y2, z: z2 };
}

function projectVert(
  local: ZVec3,
  mesh: ZTriMesh,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number,
  u = 0,
  v = 0
): TriVertex {
  const r1 = rotateXYZ(local, mesh.rotX ?? 0, mesh.rotY ?? 0, mesh.rotZ ?? 0);
  const p1 = { x: r1.x + mesh.x, y: r1.y + mesh.y, z: r1.z + mesh.z };
  const r2 = rotateY(p1, mesh.worldRotY ?? 0);
  const off = mesh.worldOffset;
  const wx = r2.x + (off?.x ?? 0);
  const wy = r2.y + (off?.y ?? 0);
  const wz = r2.z + (off?.z ?? 0);

  const c = transformCam({ x: wx, y: wy, z: wz }, yaw, pitch);
  const perspective = 1 / Math.max(0.32, 1 + c.z * 0.068);
  return {
    sx: cx + c.x * scale * perspective,
    sy: cy - c.y * scale * perspective,
    depth: c.z,
    wx,
    wy,
    wz,
    u,
    v,
  };
}

const KEY_LIGHT = normalize({ x: 0.48, y: 0.82, z: 0.36 });
const FILL_LIGHT = normalize({ x: -0.62, y: 0.42, z: -0.32 });
const RIM_LIGHT = normalize({ x: 0.06, y: 0.36, z: -0.88 });

const BOX_FACES: {
  idx: [number, number, number, number];
  normal: ZVec3;
  tanU: ZVec3;
  tanV: ZVec3;
  isPhotoFace?: boolean;
}[] = [
  { idx: [4, 5, 6, 7], normal: { x: 0, y: 0, z: 1 }, tanU: { x: 1, y: 0, z: 0 }, tanV: { x: 0, y: 1, z: 0 }, isPhotoFace: true },
  { idx: [1, 0, 3, 2], normal: { x: 0, y: 0, z: -1 }, tanU: { x: -1, y: 0, z: 0 }, tanV: { x: 0, y: 1, z: 0 } },
  { idx: [5, 1, 2, 6], normal: { x: 1, y: 0, z: 0 }, tanU: { x: 0, y: 0, z: -1 }, tanV: { x: 0, y: 1, z: 0 } },
  { idx: [0, 4, 7, 3], normal: { x: -1, y: 0, z: 0 }, tanU: { x: 0, y: 0, z: 1 }, tanV: { x: 0, y: 1, z: 0 } },
  { idx: [7, 6, 2, 3], normal: { x: 0, y: 1, z: 0 }, tanU: { x: 1, y: 0, z: 0 }, tanV: { x: 0, y: 0, z: -1 }, isPhotoFace: true },
  { idx: [0, 1, 5, 4], normal: { x: 0, y: -1, z: 0 }, tanU: { x: 1, y: 0, z: 0 }, tanV: { x: 0, y: 0, z: 1 } },
];

function computeShadeFactor(
  normal: ZVec3,
  yaw: number,
  pitch: number,
  finish: ZMaterialFinish
): { factor: number; specular: number } {
  const n = normalize(normal);
  const key = Math.max(0, n.x * KEY_LIGHT.x + n.y * KEY_LIGHT.y + n.z * KEY_LIGHT.z);
  const fill = Math.max(0, n.x * FILL_LIGHT.x + n.y * FILL_LIGHT.y + n.z * FILL_LIGHT.z);
  const rim = Math.max(0, n.x * RIM_LIGHT.x + n.y * RIM_LIGHT.y + n.z * RIM_LIGHT.z);

  if (finish === 'emissive') {
    return { factor: 1.18 + key * 0.14, specular: 0.08 };
  }

  const viewDir = normalize({
    x: -Math.sin(yaw) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: Math.cos(yaw) * Math.cos(pitch),
  });
  const halfVec = normalize({
    x: KEY_LIGHT.x + viewDir.x,
    y: KEY_LIGHT.y + viewDir.y,
    z: KEY_LIGHT.z + viewDir.z,
  });
  const specDot = Math.max(0, n.x * halfVec.x + n.y * halfVec.y + n.z * halfVec.z);

  let specPower = 14;
  let specStrength = 0.045;
  if (finish === 'brass') {
    specPower = 26;
    specStrength = 0.25;
  } else if (finish === 'steel') {
    specPower = 20;
    specStrength = 0.17;
  } else if (finish === 'glass') {
    specPower = 38;
    specStrength = 0.34;
  } else if (finish === 'wood') {
    specPower = 18;
    specStrength = 0.085;
  } else if (finish === 'leather' || finish === 'ceramic') {
    specPower = 22;
    specStrength = 0.13;
  } else if (finish === 'fabric') {
    specPower = 10;
    specStrength = 0.065;
  }

  const specular = Math.pow(specDot, specPower) * specStrength;
  // Keep fabric colors close to the sampled photo in the shadowed faces while
  // preserving enough directional light to show the cushion volume.
  const factor = 0.7 + key * 0.34 + fill * 0.11 + rim * 0.06;
  return { factor, specular };
}

export function buildMeshTriangles(
  mesh: ZTriMesh,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number
): RenderTri[] {
  const tris: RenderTri[] = [];
  const [r, g, b] = parseRgb(mesh.color);
  const finish = mesh.finish ?? 'matte';
  const alpha = mesh.alpha ?? 1;
  const rx = mesh.rotX ?? 0;
  const ry = mesh.rotY ?? 0;
  const rz = mesh.rotZ ?? 0;
  const wRot = mesh.worldRotY ?? 0;
  const meshCurvature = mesh.curvature ?? (mesh.kind === 'bevel' && finish === 'fabric' ? 'pillow' : 'flat');
  const tuftCols = mesh.tuftCols ?? 5;
  const tuftRows = mesh.tuftRows ?? 4;

  const pushTri = (
    v0: TriVertex,
    v1: TriVertex,
    v2: TriVertex,
    localN: ZVec3,
    localTanU: ZVec3,
    localTanV: ZVec3,
    applyPhoto = false,
    triCurv: ZSurfaceCurvature = 'flat'
  ) => {
    const area2 = (v1.sx - v0.sx) * (v2.sy - v0.sy) - (v1.sy - v0.sy) * (v2.sx - v0.sx);
    if (area2 >= 0.02) return;
    const worldN = rotateY(rotateXYZ(localN, rx, ry, rz), wRot);
    const tangentU = rotateY(rotateXYZ(localTanU, rx, ry, rz), wRot);
    const tangentV = rotateY(rotateXYZ(localTanV, rx, ry, rz), wRot);
    tris.push({
      v0,
      v1,
      v2,
      r,
      g,
      b,
      finish,
      curvature: triCurv,
      tuftCols,
      tuftRows,
      alpha,
      applyPhoto,
      normal: worldN,
      tangentU,
      tangentV,
    });
  };

  if (mesh.kind === 'cylinder') {
    const segs = Math.max(10, mesh.segments ?? 14);
    const rTop = mesh.rTop ?? mesh.w / 2;
    const rBot = mesh.rBottom ?? mesh.w / 2;
    const hh = mesh.h / 2;

    const topRing: TriVertex[] = [];
    const botRing: TriVertex[] = [];
    const topCenter = projectVert({ x: 0, y: hh, z: 0 }, mesh, yaw, pitch, scale, cx, cy, 0.5, 0.5);
    const botCenter = projectVert({ x: 0, y: -hh, z: 0 }, mesh, yaw, pitch, scale, cx, cy, 0.5, 0.5);

    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      topRing.push(projectVert({ x: rTop * ca, y: hh, z: rTop * sa }, mesh, yaw, pitch, scale, cx, cy, i / segs, 0));
      botRing.push(projectVert({ x: rBot * ca, y: -hh, z: rBot * sa }, mesh, yaw, pitch, scale, cx, cy, i / segs, 1));
    }

    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      const midA = ((i + 0.5) / segs) * Math.PI * 2;
      const sideN = { x: Math.cos(midA), y: (rBot - rTop) / Math.max(0.04, mesh.h), z: Math.sin(midA) };
      const sideU = { x: -Math.sin(midA), y: 0, z: Math.cos(midA) };
      const sideV = { x: 0, y: 1, z: 0 };
      pushTri(botRing[next]!, botRing[i]!, topRing[next]!, sideN, sideU, sideV);
      pushTri(botRing[i]!, topRing[i]!, topRing[next]!, sideN, sideU, sideV);
      pushTri(topCenter, topRing[next]!, topRing[i]!, { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
      pushTri(botCenter, botRing[i]!, botRing[next]!, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    }
    return tris;
  }

  if (mesh.kind === 'sphere') {
    const rxS = mesh.w / 2;
    const ryS = mesh.h / 2;
    const rzS = mesh.d / 2;
    const stacks = 8;
    const slices = 14;
    const grid: TriVertex[][] = [];

    for (let st = 0; st <= stacks; st++) {
      const phi = (st / stacks) * Math.PI;
      const row: TriVertex[] = [];
      for (let sl = 0; sl <= slices; sl++) {
        const theta = (sl / slices) * Math.PI * 2;
        const x = Math.sin(phi) * Math.cos(theta) * rxS;
        const y = Math.cos(phi) * ryS;
        const z = Math.sin(phi) * Math.sin(theta) * rzS;
        row.push(projectVert({ x, y, z }, mesh, yaw, pitch, scale, cx, cy, sl / slices, st / stacks));
      }
      grid.push(row);
    }

    for (let st = 0; st < stacks; st++) {
      for (let sl = 0; sl < slices; sl++) {
        const p00 = grid[st]![sl]!;
        const p10 = grid[st + 1]![sl]!;
        const p11 = grid[st + 1]![sl + 1]!;
        const p01 = grid[st]![sl + 1]!;
        const midPhi = ((st + 0.5) / stacks) * Math.PI;
        const midTheta = ((sl + 0.5) / slices) * Math.PI * 2;
        const n = {
          x: Math.sin(midPhi) * Math.cos(midTheta),
          y: Math.cos(midPhi),
          z: Math.sin(midPhi) * Math.sin(midTheta),
        };
        const uAxis = { x: -Math.sin(midTheta), y: 0, z: Math.cos(midTheta) };
        const vAxis = { x: 0, y: 1, z: 0 };
        if (st > 0) pushTri(p00, p01, p11, n, uAxis, vAxis);
        if (st < stacks - 1) pushTri(p00, p11, p10, n, uAxis, vAxis);
      }
    }
    return tris;
  }

  // Rounded boxes keep cushions rectangular while softening every edge.
  // The previous bevel only capped the top face, leaving square sides.
  if (mesh.kind === 'bevel') {
    const radius = Math.min(0.055, mesh.w * 0.14, mesh.h * 0.3, mesh.d * 0.14);
    const hw = mesh.w / 2;
    const hh = mesh.h / 2;
    const hd = mesh.d / 2;
    const coreX = Math.max(0, hw - radius);
    const coreY = Math.max(0, hh - radius);
    const coreZ = Math.max(0, hd - radius);
    const segments = 4;
    const rounded = (point: ZVec3): { point: ZVec3; normal: ZVec3 } => {
      const core = {
        x: Math.max(-coreX, Math.min(coreX, point.x)),
        y: Math.max(-coreY, Math.min(coreY, point.y)),
        z: Math.max(-coreZ, Math.min(coreZ, point.z)),
      };
      const delta = { x: point.x - core.x, y: point.y - core.y, z: point.z - core.z };
      const len = Math.hypot(delta.x, delta.y, delta.z);
      if (len < 1e-6) return { point, normal: { x: 0, y: point.y < 0 ? -1 : 1, z: 0 } };
      const normal = { x: delta.x / len, y: delta.y / len, z: delta.z / len };
      return {
        point: { x: core.x + normal.x * radius, y: core.y + normal.y * radius, z: core.z + normal.z * radius },
        normal,
      };
    };

    for (const face of BOX_FACES) {
      const rawCorners = face.idx.map((idx) => {
        const c = [
          { x: -hw, y: -hh, z: -hd }, { x: hw, y: -hh, z: -hd },
          { x: hw, y: hh, z: -hd }, { x: -hw, y: hh, z: -hd },
          { x: -hw, y: -hh, z: hd }, { x: hw, y: -hh, z: hd },
          { x: hw, y: hh, z: hd }, { x: -hw, y: hh, z: hd },
        ];
        return c[idx]!;
      });
      const grid: TriVertex[][] = [];
      for (let row = 0; row <= segments; row++) {
        const v = row / segments;
        const line: TriVertex[] = [];
        for (let col = 0; col <= segments; col++) {
          const u = col / segments;
          const a = rawCorners[0]!;
          const b = rawCorners[1]!;
          const c = rawCorners[2]!;
          const d = rawCorners[3]!;
          const raw = {
            x: (1-u)*(1-v)*a.x + u*(1-v)*b.x + u*v*c.x + (1-u)*v*d.x,
            y: (1-u)*(1-v)*a.y + u*(1-v)*b.y + u*v*c.y + (1-u)*v*d.y,
            z: (1-u)*(1-v)*a.z + u*(1-v)*b.z + u*v*c.z + (1-u)*v*d.z,
          };
          line.push(projectVert(rounded(raw).point, mesh, yaw, pitch, scale, cx, cy, u, 1-v));
        }
        grid.push(line);
      }
      for (let row = 0; row < segments; row++) {
        for (let col = 0; col < segments; col++) {
          const u0 = col / segments; const u1 = (col + 1) / segments;
          const v0 = row / segments; const v1 = (row + 1) / segments;
          const p00 = grid[row]![col]!; const p10 = grid[row]![col + 1]!;
          const p11 = grid[row + 1]![col + 1]!; const p01 = grid[row + 1]![col]!;
          const localAt = (u: number, v: number) => ({
            x: (1-u)*(1-v)*rawCorners[0]!.x + u*(1-v)*rawCorners[1]!.x + u*v*rawCorners[2]!.x + (1-u)*v*rawCorners[3]!.x,
            y: (1-u)*(1-v)*rawCorners[0]!.y + u*(1-v)*rawCorners[1]!.y + u*v*rawCorners[2]!.y + (1-u)*v*rawCorners[3]!.y,
            z: (1-u)*(1-v)*rawCorners[0]!.z + u*(1-v)*rawCorners[1]!.z + u*v*rawCorners[2]!.z + (1-u)*v*rawCorners[3]!.z,
          });
          const n = rounded(localAt((u0+u1)/2, (v0+v1)/2)).normal;
          const faceCurvature: ZSurfaceCurvature = mesh.curvature ?? 'flat';
          pushTri(p00, p10, p11, n, face.tanU, face.tanV, Boolean(mesh.applyPhoto && mesh.isMainSurface && face.isPhotoFace), faceCurvature);
          pushTri(p00, p11, p01, n, face.tanU, face.tanV, Boolean(mesh.applyPhoto && mesh.isMainSurface && face.isPhotoFace), faceCurvature);
        }
      }
    }
    return tris;
  }

  const units: ZTriMesh[] = [mesh];

  for (const uMesh of units) {
    const hw = uMesh.w / 2;
    const hh = uMesh.h / 2;
    const hd = uMesh.d / 2;
    const corners: ZVec3[] = [
      { x: -hw, y: -hh, z: -hd },
      { x: hw, y: -hh, z: -hd },
      { x: hw, y: hh, z: -hd },
      { x: -hw, y: hh, z: -hd },
      { x: -hw, y: -hh, z: hd },
      { x: hw, y: -hh, z: hd },
      { x: hw, y: hh, z: hd },
      { x: -hw, y: hh, z: hd },
    ];

    for (let fIdx = 0; fIdx < BOX_FACES.length; fIdx++) {
      const f = BOX_FACES[fIdx]!;
      const usePhoto = Boolean(uMesh.applyPhoto && uMesh.isMainSurface && f.isPhotoFace);
      const p0 = projectVert(corners[f.idx[0]]!, uMesh, yaw, pitch, scale, cx, cy, 0, 1);
      const p1 = projectVert(corners[f.idx[1]]!, uMesh, yaw, pitch, scale, cx, cy, 1, 1);
      const p2 = projectVert(corners[f.idx[2]]!, uMesh, yaw, pitch, scale, cx, cy, 1, 0);
      const p3 = projectVert(corners[f.idx[3]]!, uMesh, yaw, pitch, scale, cx, cy, 0, 0);
      // Tufting/channeling applies primarily to front/top upholstery faces
      const faceCurv: ZSurfaceCurvature =
        (meshCurvature === 'tufted' || meshCurvature === 'channel') && (fIdx === 0 || fIdx === 4)
          ? meshCurvature
          : meshCurvature === 'pillow'
            ? 'pillow'
            : 'flat';
      pushTri(p0, p1, p2, f.normal, f.tanU, f.tanV, usePhoto, faceCurv);
      pushTri(p0, p2, p3, f.normal, f.tanU, f.tanV, usePhoto, faceCurv);
    }
  }

  return tris;
}

let sharedOffCanvas: HTMLCanvasElement | null = null;

function getOffscreenCanvas(w: number, h: number): HTMLCanvasElement {
  sharedOffCanvas ??= document.createElement('canvas');
  if (sharedOffCanvas.width !== w) sharedOffCanvas.width = w;
  if (sharedOffCanvas.height !== h) sharedOffCanvas.height = h;
  return sharedOffCanvas;
}

/**
 * Software Z-Buffer Rasterizer with analytic pillow curvature, 3D tufted/channel relief shading,
 * multi-point studio lighting + specular highlights, procedural fabric/wood grain, and clean photo material swatches.
 */
export function rasterizeZBufferMeshes(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  meshes: ZTriMesh[],
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number,
  photoBuf: PhotoSampleBuffer | null = null,
  resolutionScale = 0.85
) {
  const rw = Math.max(120, Math.round(cssW * resolutionScale));
  const rh = Math.max(100, Math.round(cssH * resolutionScale));
  const sxRatio = rw / Math.max(1, cssW);
  const syRatio = rh / Math.max(1, cssH);

  const off = getOffscreenCanvas(rw, rh);
  const oCtx = off.getContext('2d');
  if (!oCtx) return;

  const imgData = oCtx.createImageData(rw, rh);
  const buf = imgData.data;
  const zBuf = new Float32Array(rw * rh);
  zBuf.fill(Number.POSITIVE_INFINITY);

  const tris: RenderTri[] = [];
  for (const m of meshes) {
    tris.push(...buildMeshTriangles(m, yaw, pitch, scale * sxRatio, cx * sxRatio, cy * syRatio));
  }

  tris.sort((a, b) => (a.alpha < 1 ? 1 : 0) - (b.alpha < 1 ? 1 : 0));

  for (const tri of tris) {
    const { v0, v1, v2 } = tri;
    const minX = Math.max(0, Math.floor(Math.min(v0.sx, v1.sx, v2.sx)));
    const maxX = Math.min(rw - 1, Math.ceil(Math.max(v0.sx, v1.sx, v2.sx)));
    const minY = Math.max(0, Math.floor(Math.min(v0.sy, v1.sy, v2.sy)));
    const maxY = Math.min(rh - 1, Math.ceil(Math.max(v0.sy, v1.sy, v2.sy)));
    if (minX > maxX || minY > maxY) continue;

    const denom = (v1.sy - v2.sy) * (v0.sx - v2.sx) + (v2.sx - v1.sx) * (v0.sy - v2.sy);
    if (Math.abs(denom) < 1e-4) continue;
    const invDenom = 1 / denom;

    const baseShade = tri.curvature === 'flat' ? computeShadeFactor(tri.normal, yaw, pitch, tri.finish) : null;

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      const rowOff = y * rw;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((v1.sy - v2.sy) * (px - v2.sx) + (v2.sx - v1.sx) * (py - v2.sy)) * invDenom;
        if (w0 < -0.001) continue;
        const w1 = ((v2.sy - v0.sy) * (px - v2.sx) + (v0.sx - v2.sx) * (py - v2.sy)) * invDenom;
        if (w1 < -0.001) continue;
        const w2 = 1 - w0 - w1;
        if (w2 < -0.001) continue;

        const z = w0 * v0.depth + w1 * v1.depth + w2 * v2.depth;
        const idx = rowOff + x;
        if (z >= zBuf[idx]!) continue;

        let baseR = tri.r;
        let baseG = tri.g;
        let baseB = tri.b;

        const u = Math.max(0, Math.min(0.999, w0 * v0.u + w1 * v1.u + w2 * v2.u));
        const v = Math.max(0, Math.min(0.999, w0 * v0.v + w1 * v1.v + w2 * v2.v));

        let factor: number;
        let specLift: number;
        let seamAO = 1.0;

        if (baseShade) {
          factor = baseShade.factor;
          specLift = baseShade.specular * 255;
        } else {
          let pertU = 0;
          let pertV = 0;
          if (tri.curvature === 'pillow') {
            pertU = (u - 0.5) * 0.55;
            pertV = (v - 0.5) * 0.55;
            const dEdge = Math.min(u, 1 - u, v, 1 - v);
            if (dEdge < 0.08) seamAO *= 0.88 + (dEdge / 0.08) * 0.12;
          } else if (tri.curvature === 'tufted') {
            const cu = (u * tri.tuftCols) % 1;
            const cv = (v * tri.tuftRows) % 1;
            pertU = (cu - 0.5) * 0.95;
            pertV = (cv - 0.5) * 0.95;
            const seamDist = Math.min(cu, 1 - cu, cv, 1 - cv);
            if (seamDist < 0.075) seamAO *= 0.58 + (seamDist / 0.075) * 0.42;
          } else {
            // channel vertical fluting
            const cu = (u * tri.tuftCols) % 1;
            pertU = (cu - 0.5) * 0.95;
            pertV = (v - 0.5) * 0.25;
            const seamDist = Math.min(cu, 1 - cu);
            if (seamDist < 0.07) seamAO *= 0.62 + (seamDist / 0.07) * 0.38;
          }
          const bentN: ZVec3 = {
            x: tri.normal.x + tri.tangentU.x * pertU + tri.tangentV.x * pertV,
            y: tri.normal.y + tri.tangentU.y * pertU + tri.tangentV.y * pertV,
            z: tri.normal.z + tri.tangentU.z * pertU + tri.tangentV.z * pertV,
          };
          const shaded = computeShadeFactor(bentN, yaw, pitch, tri.finish);
          factor = shaded.factor;
          specLift = shaded.specular * 255;
        }

        const edgeDist = Math.min(w0, w1, w2);
        const edgeAO = edgeDist < 0.025 ? 0.91 + (edgeDist / 0.025) * 0.09 : 1.0;

        const wx = w0 * v0.wx + w1 * v1.wx + w2 * v2.wx;
        const wy = w0 * v0.wy + w1 * v1.wy + w2 * v2.wy;
        const wz = w0 * v0.wz + w1 * v1.wz + w2 * v2.wz;

        let grainFactor = 1.0;
        if (tri.finish === 'wood') {
          const ring = Math.sin((wx * 18 + Math.sin(wz * 7) * 0.9) * Math.PI) * 0.5 + 0.5;
          grainFactor = 0.93 + ring * 0.1;
        } else if (tri.finish === 'fabric') {
          const weave = Math.sin(wx * 95) * Math.sin((wy + wz) * 95) * 0.035;
          grainFactor = 1 + weave;
        }

        if (tri.applyPhoto && photoBuf) {
          const tx = Math.floor(((wx * 48) % photoBuf.width + photoBuf.width) % photoBuf.width);
          const ty = Math.floor((((wy + wz) * 48) % photoBuf.height + photoBuf.height) % photoBuf.height);
          const tIdx = (ty * photoBuf.width + tx) * 4;
          const luma = (photoBuf.data[tIdx]! + photoBuf.data[tIdx + 1]! + photoBuf.data[tIdx + 2]!) / 3;
          const detail = Math.max(0.7, Math.min(1.3, luma / photoBuf.meanLuma));
          const tintR = photoBuf.data[tIdx]! / Math.max(1, luma);
          const tintG = photoBuf.data[tIdx + 1]! / Math.max(1, luma);
          const tintB = photoBuf.data[tIdx + 2]! / Math.max(1, luma);
          baseR = baseR * (0.72 + detail * 0.28) * (0.85 + tintR * 0.15);
          baseG = baseG * (0.72 + detail * 0.28) * (0.85 + tintG * 0.15);
          baseB = baseB * (0.72 + detail * 0.28) * (0.85 + tintB * 0.15);
        }

        const totalMult = factor * grainFactor * edgeAO * seamAO;
        const fr = Math.max(0, Math.min(255, Math.round(baseR * totalMult + specLift)));
        const fg = Math.max(0, Math.min(255, Math.round(baseG * totalMult + specLift * 0.96)));
        const fb = Math.max(0, Math.min(255, Math.round(baseB * totalMult + specLift * 0.9)));

        const pIdx = idx * 4;
        if (tri.alpha >= 0.99) {
          zBuf[idx] = z;
          buf[pIdx] = fr;
          buf[pIdx + 1] = fg;
          buf[pIdx + 2] = fb;
          buf[pIdx + 3] = 255;
        } else {
          const prevA = buf[pIdx + 3]!;
          const a = tri.alpha;
          if (prevA > 0) {
            buf[pIdx] = Math.round(buf[pIdx]! * (1 - a) + fr * a);
            buf[pIdx + 1] = Math.round(buf[pIdx + 1]! * (1 - a) + fg * a);
            buf[pIdx + 2] = Math.round(buf[pIdx + 2]! * (1 - a) + fb * a);
            buf[pIdx + 3] = Math.min(255, Math.round(prevA + a * (255 - prevA)));
          } else {
            buf[pIdx] = fr;
            buf[pIdx + 1] = fg;
            buf[pIdx + 2] = fb;
            buf[pIdx + 3] = Math.round(a * 255);
          }
        }
      }
    }
  }

  oCtx.putImageData(imgData, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, cssW, cssH);
  ctx.restore();
}

function inferStyleHints(spec?: FurnitureSpec3D | null, productName?: string) {
  const txt = `${spec?.name ?? ''} ${spec?.description ?? ''} ${spec?.notes?.join(' ') ?? ''} ${productName ?? ''}`.toLowerCase();
  const explicitUph = spec?.style?.upholsteryStyle;
  const isTufted =
    explicitUph === 'tufted' ||
    explicitUph === 'diamond' ||
    txt.includes('capitonead') ||
    txt.includes('tufted') ||
    txt.includes('cuadro') ||
    txt.includes('acolchad');
  const isChannel =
    explicitUph === 'channel' ||
    txt.includes('canal') ||
    txt.includes('franja') ||
    txt.includes('vertical');

  return {
    upholstery: isTufted ? 'tufted' as const : isChannel ? 'channel' as const : 'plain' as const,
    tuftCols: spec?.style?.tuftCols ?? 5,
    tuftRows: spec?.style?.tuftRows ?? 4,
  };
}

/**
 * Converts AI/Photo 3D parts into grounded, sculpted ZTriMeshes:
 * - Aligns bounding box floor to y=0 & centers x/z around 0
 * - Applies pillow curvature on mattresses, cushions, pillows & blankets
 * - Expands tufted headboards/backrests with 3D capitoneado blocks + quilted seams
 * - Prevents blankets/throws from sinking inside mattresses
 */
export function aiPartsToZMeshes(
  parts: AIPart3D[],
  fallbackColorHex?: string | null,
  worldOffset?: ZVec3,
  worldRotY = 0,
  applyPhoto = false,
  specMeta?: FurnitureSpec3D | null,
  productName?: string
): ZTriMesh[] {
  if (!parts.length) return [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const p of parts) {
    const px = p.position[0] ?? 0;
    const py = p.position[1] ?? 0.2;
    const pz = p.position[2] ?? 0;
    const sx = (p.size[0] ?? 0.4) / 2;
    const sy = (p.size[1] ?? 0.4) / 2;
    const sz = (p.size[2] ?? 0.4) / 2;
    minX = Math.min(minX, px - sx);
    maxX = Math.max(maxX, px + sx);
    minY = Math.min(minY, py - sy);
    minZ = Math.min(minZ, pz - sz);
    maxZ = Math.max(maxZ, pz + sz);
  }

  const shiftX = -((minX + maxX) / 2);
  const shiftY = -minY;
  const shiftZ = -((minZ + maxZ) / 2);
  const styleHints = inferStyleHints(specMeta, productName);

  // Locate mattress/seat top so blankets/throws/pillows sit cleanly above it without clipping
  let mattressTopY = 0;
  for (const p of parts) {
    const lbl = (p.label ?? '').toLowerCase();
    if (lbl.includes('colch') || lbl.includes('mattress') || lbl.includes('asiento')) {
      mattressTopY = Math.max(mattressTopY, (p.position[1] ?? 0) + shiftY + (p.size[1] ?? 0) / 2);
    }
  }

  const meshes: ZTriMesh[] = [];
  const upholsteredShapes = new Set(['sofa', 'sectional', 'loveseat', 'chaise', 'butaca', 'reclinable', 'silla', 'silla-comedor', 'silla-oficina', 'cama', 'cama-matrimonial', 'cama-individual', 'cama-litera', 'cama-nido']);
  const isUpholsteredFurniture = upholsteredShapes.has(specMeta?.shape_3d ?? '');
  const hasExplicitTuftPanels = parts.filter((p) => {
    const l = (p.label ?? '').toLowerCase();
    return l.includes('cuadro') || l.includes('panel') || l.includes('botón') || l.includes('capiton');
  }).length >= 6;

  parts.forEach((p) => {
    const lbl = (p.label ?? '').toLowerCase();
    const isSoftPillow =
      lbl.includes('almoh') ||
      lbl.includes('coj') ||
      lbl.includes('pillow') ||
      lbl.includes('cushion') ||
      lbl.includes('edred') ||
      lbl.includes('colcha') ||
      lbl.includes('manta') ||
      lbl.includes('cobija') ||
      lbl.includes('pie de cama') ||
      lbl.includes('throw') ||
      lbl.includes('colch') ||
      lbl.includes('mattress') ||
      lbl.includes('brazo') ||
      (isUpholsteredFurniture && (p.material === 'fabric' || p.material === 'leather'));

    const isHeadOrBack =
      lbl.includes('cabecera') ||
      lbl.includes('headboard') ||
      lbl.includes('respaldo') ||
      lbl.includes('backrest');

    const isThrowBlanket =
      !lbl.includes('caída') &&
      !lbl.includes('caida') &&
      !lbl.includes('lateral') &&
      !lbl.includes('colcha') &&
      (lbl.includes('manta') ||
        lbl.includes('cobija') ||
        lbl.includes('pie de cama') ||
        lbl.includes('throw') ||
        lbl.includes('edred'));

    const matFinish: ZMaterialFinish =
      p.material === 'metal'
        ? 'steel'
        : p.material === 'wood'
          ? 'wood'
          : p.material === 'glass'
            ? 'glass'
            : p.material === 'leather'
              ? 'leather'
              : p.material === 'ceramic'
                ? 'ceramic'
                : 'fabric';

    let y = (p.position[1] ?? 0.2) + shiftY;
    const h = Math.max(0.02, p.size[1] ?? 0.4);
    if (isThrowBlanket && mattressTopY > 0 && y - h / 2 < mattressTopY - 0.015) {
      y = mattressTopY + h / 2 + 0.008;
    }

    const w = Math.max(0.018, p.size[0] ?? 0.4);
    const d = Math.max(0.018, p.size[2] ?? 0.4);
    const x = (p.position[0] ?? 0) + shiftX;
    const z = (p.position[2] ?? 0) + shiftZ;
    const color = p.color_hex || (fallbackColorHex ?? '#b4532a');

    const meshCurvature: ZSurfaceCurvature =
      isHeadOrBack && styleHints.upholstery !== 'plain' && !hasExplicitTuftPanels
        ? styleHints.upholstery
        : isSoftPillow
          ? 'pillow'
          : 'flat';

    const isMainSurface =
      isHeadOrBack ||
      lbl.includes('base') ||
      lbl.includes('cuerpo') ||
      lbl.includes('cubierta') ||
      lbl.includes('bastidor') ||
      lbl.includes('colch');

    const isWoodSlab =
      matFinish === 'wood' &&
      (lbl.includes('cubierta') || lbl.includes('repisa') || lbl.includes('cornisa') || lbl.includes('cajón') || lbl.includes('cuerpo') || lbl.includes('puerta'));
    const useBevel =
      p.kind === 'box' &&
      (isSoftPillow || isHeadOrBack || isWoodSlab) &&
      Math.min(w, h, d) >= 0.025;

    meshes.push({
      // Smooth chamfered bevels for cushions, upholstered volumes, and thick wood slabs
      // so silhouettes catch natural studio specular highlights instead of sharp edges.
      kind: p.kind === 'cylinder' ? 'cylinder' : useBevel ? 'bevel' : p.kind === 'sphere' ? 'sphere' : 'box',
      w,
      h,
      d,
      rTop: p.kind === 'cylinder' ? Math.max(0.01, w / 2) : undefined,
      rBottom: p.kind === 'cylinder' ? Math.max(0.01, w / 2) : undefined,
      x,
      y,
      z,
      rotX: p.rotation?.[0] ?? 0,
      rotY: p.rotation?.[1] ?? 0,
      rotZ: p.rotation?.[2] ?? 0,
      color,
      finish: matFinish,
      curvature: isSoftPillow ? 'pillow' : isHeadOrBack ? 'flat' : meshCurvature,
      tuftCols: styleHints.tuftCols,
      tuftRows: styleHints.tuftRows,
      alpha: matFinish === 'glass' ? 0.65 : 1,
      isMainSurface,
      worldOffset,
      worldRotY,
      applyPhoto: applyPhoto && isMainSurface && !lbl.includes('almoh') && !lbl.includes('colch'),
    });

    // Add real 3D padded capitoneado square blocks proud of the headboard when tufted style is present without explicit panels
    if (isHeadOrBack && styleHints.upholstery === 'tufted' && !hasExplicitTuftPanels && w > 0.65 && h > 0.45) {
      const cols = Math.max(3, Math.min(6, styleHints.tuftCols));
      const rows = Math.max(2, Math.min(5, styleHints.tuftRows));
      const padMarginX = 0.045;
      const padMarginTop = 0.045;
      const padBottomY = Math.max(y - h / 2 + 0.05, mattressTopY > 0 ? mattressTopY - 0.04 : y - h / 2 + h * 0.26);
      const usableW = w - padMarginX * 2;
      const usableH = Math.max(0.25, y + h / 2 - padMarginTop - padBottomY);
      const cellW = usableW / cols;
      const cellH = usableH / rows;
      for (let rIdx = 0; rIdx < rows; rIdx++) {
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          meshes.push({
            kind: 'bevel',
            w: cellW * 0.87,
            h: cellH * 0.85,
            d: 0.028,
            x: x - usableW / 2 + cellW * (cIdx + 0.5),
            y: padBottomY + cellH * (rIdx + 0.5),
            z: z + d / 2 + 0.014,
            color,
            finish: matFinish,
            curvature: 'pillow',
            worldOffset,
            worldRotY,
            applyPhoto,
          });
        }
      }
    }
  });

  return meshes;
}
