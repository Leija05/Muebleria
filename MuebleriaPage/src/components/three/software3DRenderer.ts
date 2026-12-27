import type { FurnitureShape3D, FurnitureSpec3D, ProductRecord } from '@lib/types';
import {
  inferShape3D,
  resolveDimensionsCm,
  type FurnitureDimensions,
} from './furnitureBuilder';
import {
  aiPartsToZMeshes,
  getPhotoSampleBuffer,
  rasterizeZBufferMeshes,
  type ZMaterialFinish,
  type ZTriMesh,
} from './zbuffer3DRenderer';

export type MaterialFinish = 'matte' | 'wood' | 'brass' | 'steel' | 'glass' | 'emissive';

export interface BoxPart {
  kind?: 'box' | 'cylinder' | 'bevel' | 'sphere';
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
  isMainSurface?: boolean;
  metallic?: boolean;
  finish?: MaterialFinish;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function parseColor(color: string): [number, number, number] {
  const clean = color.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(color.trim());
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return [180, 83, 42];
}

export function shadeColor(color: string, factor: number, specularLift = 0): string {
  const [r0, g0, b0] = parseColor(color);
  const spec = specularLift * 255;
  const r = Math.max(0, Math.min(255, Math.round(r0 * factor + spec)));
  const g = Math.max(0, Math.min(255, Math.round(g0 * factor + spec * 0.96)));
  const b = Math.max(0, Math.min(255, Math.round(b0 * factor + spec * 0.9)));
  return `rgb(${r}, ${g}, ${b})`;
}

export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, Math.max(0, w / 2), Math.max(0, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function getFurnitureParts(
  shape: FurnitureShape3D,
  dims: FurnitureDimensions,
  colorHex?: string | null
): BoxPart[] {
  const w = dims.widthCm / 100;
  const h = dims.heightCm / 100;
  const d = dims.depthCm / 100;
  const main = colorHex ?? '#b4532a';
  const darkMain = shadeColor(main, 0.78);
  const lightMain = shadeColor(main, 1.12);
  const leg = '#2a201a';
  const brass = '#d4a36a';
  const steel = '#3a3d42';
  const mattress = '#f7f3eb';
  const ceramic = '#f0ebe2';
  const foliage = '#4e6e4d';
  const pillowOffWhite = '#ede4d5';
  const throwTerracotta = '#d47c54';

  const parts: BoxPart[] = [];
  const push = (
    bw: number,
    bh: number,
    bd: number,
    x: number,
    y: number,
    z: number,
    color: string,
    opts?: Omit<BoxPart, 'w' | 'h' | 'd' | 'x' | 'y' | 'z' | 'color'>
  ) => {
    parts.push({ w: bw, h: bh, d: bd, x, y, z, color, ...opts });
  };

  const pushCyl = (
    rTop: number,
    rBottom: number,
    ch: number,
    x: number,
    y: number,
    z: number,
    color: string,
    opts?: Omit<BoxPart, 'kind' | 'w' | 'h' | 'd' | 'rTop' | 'rBottom' | 'x' | 'y' | 'z' | 'color'>
  ) => {
    const rMax = Math.max(rTop, rBottom) * 2;
    parts.push({
      kind: 'cylinder',
      w: rMax,
      h: ch,
      d: rMax,
      rTop,
      rBottom,
      segments: opts?.segments ?? 14,
      x,
      y,
      z,
      color,
      ...opts,
    });
  };

  const pushTaperedLeg = (x: number, z: number, legH: number, topR = 0.028, botR = 0.016) => {
    const ferruleH = Math.min(0.032, legH * 0.22);
    pushCyl(topR, botR, legH - ferruleH, x, ferruleH + (legH - ferruleH) / 2, z, leg, { finish: 'wood', segments: 12 });
    pushCyl(botR * 1.02, botR * 0.92, ferruleH, x, ferruleH / 2, z, brass, { finish: 'brass', metallic: true, segments: 12 });
  };

  if (shape === 'sofa') {
    const legH = Math.min(0.14, h * 0.16);
    const armW = Math.min(0.22, w * 0.11);
    const seatH = Math.min(0.24, h * 0.28);
    const backH = Math.max(0.36, h - legH - seatH * 0.45);
    const backD = Math.min(0.22, d * 0.24);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      pushTaperedLeg(x!, z!, legH);
    });
    push(w - 0.02, 0.085, d - 0.02, 0, legH + 0.042, 0, leg, { finish: 'wood' });

    const innerW = w - armW * 2;
    const cushionW = innerW / 3 - 0.016;
    const seatY = legH + 0.085 + seatH / 2;
    for (let i = -1; i <= 1; i++) {
      const cx = i * (innerW / 3);
      push(cushionW, seatH, d - backD - 0.03, cx, seatY, backD / 2 + 0.015, main, {
        kind: 'bevel',
        isMainSurface: true,
        finish: 'matte',
      });
      push(cushionW, backH * 0.72, backD * 0.68, cx, legH + 0.12 + seatH + backH * 0.24, -d / 2 + backD + 0.03, lightMain, {
        kind: 'bevel',
        isMainSurface: true,
        rotX: -0.1,
        finish: 'matte',
      });
    }
    push(w - armW * 2 + 0.02, backH, backD, 0, legH + 0.085 + backH / 2, -d / 2 + backD / 2, darkMain, { finish: 'matte' });
    const armH = Math.min(h * 0.72, legH + seatH + 0.24);
    push(armW, armH - legH, d, -w / 2 + armW / 2, legH + (armH - legH) / 2, 0, darkMain, { kind: 'bevel', finish: 'matte' });
    push(armW, armH - legH, d, w / 2 - armW / 2, legH + (armH - legH) / 2, 0, darkMain, { kind: 'bevel', finish: 'matte' });

    push(0.28, 0.27, 0.095, -innerW / 2 + 0.18, seatY + seatH / 2 + 0.11, -d / 2 + backD + 0.18, pillowOffWhite, {
      kind: 'bevel',
      rotY: 0.26,
      rotX: -0.15,
    });
    push(0.28, 0.27, 0.095, innerW / 2 - 0.18, seatY + seatH / 2 + 0.11, -d / 2 + backD + 0.18, throwTerracotta, {
      kind: 'bevel',
      rotY: -0.26,
      rotX: -0.15,
    });
    push(0.34, 0.034, d - backD + 0.03, innerW / 3, seatY + seatH / 2 + 0.014, backD / 2 + 0.02, throwTerracotta, {
      kind: 'bevel',
    });
  } else if (shape === 'mesa') {
    const topT = 0.055;
    push(w, topT, d, 0, h - topT / 2, 0, main, { kind: 'bevel', isMainSurface: true, finish: 'wood' });
    push(w - 0.14, 0.055, d - 0.14, 0, h - topT - 0.028, 0, darkMain, { finish: 'wood' });
    const lx = w / 2 - 0.1;
    const lz = d / 2 - 0.1;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      pushTaperedLeg(x!, z!, h - topT, 0.036, 0.022);
    });

    pushCyl(0.15, 0.135, 0.02, 0, h + 0.01, 0, ceramic, { finish: 'brass', segments: 16 });
    pushCyl(0.042, 0.064, 0.16, -0.035, h + 0.1, -0.01, ceramic, { finish: 'wood', segments: 14 });
    push(0.16, 0.12, 0.16, -0.035, h + 0.22, -0.01, foliage, { kind: 'sphere', finish: 'matte' });
    pushCyl(0.06, 0.042, 0.045, 0.055, h + 0.042, 0.02, brass, { finish: 'brass', metallic: true, segments: 14 });

    if (w >= 1.35) {
      const chairCount = w >= 1.7 ? 3 : 2;
      const step = (w - 0.36) / (chairCount - 1);
      for (let i = 0; i < chairCount; i++) {
        const cx = -((w - 0.36) / 2) + i * step;
        [[-1, -0.14, -0.32], [1, 0.14, 0.32]].forEach(([dir, seatOffZ, backOffZ]) => {
          const zSeat = d / 2 + seatOffZ! * dir!;
          const zBack = d / 2 + backOffZ! * dir!;
          push(0.41, 0.052, 0.41, cx, 0.45, zSeat, darkMain, { kind: 'bevel', finish: 'wood' });
          push(0.39, 0.42, 0.046, cx, 0.69, zBack, main, { kind: 'bevel', finish: 'wood' });
          pushCyl(0.018, 0.013, 0.43, cx - 0.16, 0.215, zSeat - 0.15 * dir!, leg, { finish: 'wood', segments: 10 });
          pushCyl(0.018, 0.013, 0.43, cx + 0.16, 0.215, zSeat - 0.15 * dir!, leg, { finish: 'wood', segments: 10 });
          pushCyl(0.018, 0.013, 0.43, cx - 0.16, 0.215, zBack, leg, { finish: 'wood', segments: 10 });
          pushCyl(0.018, 0.013, 0.43, cx + 0.16, 0.215, zBack, leg, { finish: 'wood', segments: 10 });
        });
      }
    }
  } else if (shape === 'escritorio') {
    const topT = 0.05;
    push(w, topT, d, 0, h - topT / 2, 0, main, { kind: 'bevel', isMainSurface: true, finish: 'wood' });
    push(w - 0.1, 0.04, 0.036, 0, h - topT - 0.02, -d / 2 + 0.06, steel, { finish: 'steel', metallic: true });
    const pedW = Math.min(0.42, w * 0.28);
    push(0.045, h - topT, d - 0.08, -w / 2 + 0.06, (h - topT) / 2, 0, steel, { finish: 'steel', metallic: true });
    push(pedW, h - topT - 0.06, d - 0.08, w / 2 - pedW / 2 - 0.04, (h - topT - 0.06) / 2 + 0.06, 0, darkMain, { finish: 'wood' });
    push(0.04, 0.06, d - 0.12, w / 2 - pedW / 2 - 0.04, 0.03, 0, steel, { finish: 'steel' });
    const drawerH = (h - topT - 0.12) / 3;
    for (let i = 0; i < 3; i++) {
      const dy = 0.09 + drawerH / 2 + i * drawerH;
      push(pedW - 0.04, drawerH - 0.016, 0.02, w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.009, lightMain, { finish: 'wood' });
      pushCyl(0.008, 0.008, 0.12, w / 2 - pedW / 2 - 0.04, dy, (d - 0.08) / 2 + 0.026, brass, {
        finish: 'brass',
        metallic: true,
        rotZ: Math.PI / 2,
        segments: 10,
      });
    }

    push(0.66, 0.008, 0.34, -0.14, h + 0.004, 0.08, '#282522');
    push(0.3, 0.012, 0.11, -0.16, h + 0.014, 0.1, steel, { finish: 'steel' });
    push(0.055, 0.016, 0.085, 0.08, h + 0.014, 0.1, steel, { finish: 'steel' });
    push(0.54, 0.3, 0.022, -0.14, h + 0.235, -d / 2 + 0.17, '#1b2638', { finish: 'glass' });
    pushCyl(0.018, 0.024, 0.11, -0.14, h + 0.055, -d / 2 + 0.17, steel, { finish: 'steel', segments: 12 });
    pushCyl(0.085, 0.09, 0.012, -0.14, h + 0.006, -d / 2 + 0.17, steel, { finish: 'steel', segments: 14 });

    pushCyl(0.06, 0.07, 0.014, -w / 2 + 0.18, h + 0.007, -d / 2 + 0.16, steel, { finish: 'steel', segments: 14 });
    pushCyl(0.01, 0.01, 0.3, -w / 2 + 0.18, h + 0.16, -d / 2 + 0.16, steel, { finish: 'steel', segments: 10 });
    pushCyl(0.042, 0.082, 0.095, -w / 2 + 0.22, h + 0.33, -d / 2 + 0.19, '#e7b16a', { finish: 'emissive', segments: 16 });
    pushCyl(0.034, 0.03, 0.09, 0.28, h + 0.045, -d / 2 + 0.18, ceramic, { finish: 'brass', segments: 12 });
  } else if (shape === 'cama') {
    const legH = 0.12;
    const baseH = 0.22;
    const matH = 0.24;
    const headT = 0.1;
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      pushTaperedLeg(x!, z!, legH);
    });
    push(w, baseH, d - headT, 0, legH + baseH / 2, headT / 2, darkMain, { kind: 'bevel', finish: 'wood' });
    push(w, h, headT, 0, h / 2, -d / 2 + headT / 2, main, { kind: 'bevel', isMainSurface: true, finish: 'wood' });

    const channels = 4;
    const panelW = (w - 0.18) / channels;
    for (let i = 0; i < channels; i++) {
      const px = -w / 2 + 0.09 + panelW * (i + 0.5);
      push(panelW - 0.014, h * 0.56, 0.026, px, h * 0.68, -d / 2 + headT + 0.012, lightMain, { kind: 'bevel', finish: 'matte' });
    }

    const matY = legH + baseH + matH / 2;
    push(w - 0.06, matH, d - headT - 0.06, 0, matY, headT / 2, mattress, { kind: 'bevel', isMainSurface: true, finish: 'matte' });
    push(w - 0.02, matH * 0.48, (d - headT) * 0.58, 0, matY + matH * 0.28, d * 0.14, '#e9e1d5', { kind: 'bevel', finish: 'matte' });
    push(w + 0.01, 0.042, (d - headT) * 0.22, 0, matY + matH * 0.56, d * 0.29, throwTerracotta, { kind: 'bevel', finish: 'matte' });

    const pillowW = (w - 0.28) / 2;
    const py = legH + baseH + matH + 0.065;
    push(pillowW, 0.13, 0.36, -w / 4, py, -d / 2 + headT + 0.24, mattress, { kind: 'bevel' });
    push(pillowW, 0.13, 0.36, w / 4, py, -d / 2 + headT + 0.24, mattress, { kind: 'bevel' });
    push(pillowW * 0.82, 0.11, 0.24, -w / 4, py + 0.03, -d / 2 + headT + 0.44, lightMain, { kind: 'bevel' });
    push(pillowW * 0.82, 0.11, 0.24, w / 4, py + 0.03, -d / 2 + headT + 0.44, lightMain, { kind: 'bevel' });
  } else if (shape === 'estante') {
    const lx = w / 2 - 0.025;
    const lz = d / 2 - 0.025;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      push(0.038, h, 0.038, x!, h / 2, z!, steel, { finish: 'steel', metallic: true });
    });
    const diagLen = Math.hypot(w - 0.06, h * 0.55);
    const angle = Math.atan2(h * 0.55, w - 0.06);
    push(diagLen, 0.014, 0.014, 0, h * 0.52, -lz, steel, { rotZ: angle, finish: 'steel' });
    push(diagLen, 0.014, 0.014, 0, h * 0.52, -lz, steel, { rotZ: -angle, finish: 'steel' });

    for (let i = 0; i < 5; i++) {
      const y = 0.08 + (i * (h - 0.14)) / 4;
      push(w - 0.02, 0.036, d - 0.02, 0, y, 0, main, { kind: 'bevel', isMainSurface: i === 2, finish: 'wood' });
      if (i === 1) {
        push(0.055, 0.22, d * 0.58, -w / 4, y + 0.13, 0, '#b4532a');
        push(0.05, 0.2, d * 0.58, -w / 4 + 0.06, y + 0.12, 0, '#3b6e8c');
        push(0.055, 0.24, d * 0.58, -w / 4 + 0.12, y + 0.14, 0, '#d99038');
      }
      if (i === 2) {
        pushCyl(0.048, 0.066, 0.17, w / 4, y + 0.105, 0, ceramic, { finish: 'brass', segments: 12 });
        push(0.14, 0.14, 0.14, w / 4, y + 0.23, 0, foliage, { kind: 'sphere', finish: 'matte' });
      }
      if (i === 3) {
        push(w * 0.34, 0.19, d * 0.74, -w / 5, y + 0.11, 0, '#9c7c5b', { kind: 'bevel', finish: 'matte' });
      }
    }
  } else if (shape === 'ropero') {
    push(w, h - 0.08, d, 0, (h - 0.08) / 2 + 0.06, 0, main, { isMainSurface: true, finish: 'wood' });
    push(w + 0.05, 0.05, d + 0.04, 0, h - 0.025, 0, darkMain, { kind: 'bevel', finish: 'wood' });
    push(w * 0.95, 0.06, d * 0.92, 0, 0.03, 0, leg, { finish: 'wood' });
    const doorW = w / 2 - 0.055;
    push(doorW, h - 0.24, 0.022, -w / 4, h / 2, d / 2 + 0.008, lightMain, { kind: 'bevel', finish: 'wood' });
    push(doorW, h - 0.24, 0.022, w / 4, h / 2, d / 2 + 0.008, lightMain, { kind: 'bevel', finish: 'wood' });
    push(0.014, h - 0.16, 0.024, 0, h / 2, d / 2 + 0.012, leg);
    pushCyl(0.011, 0.011, 0.28, -0.055, h / 2, d / 2 + 0.03, brass, { finish: 'brass', metallic: true, segments: 12 });
    pushCyl(0.011, 0.011, 0.28, 0.055, h / 2, d / 2 + 0.03, brass, { finish: 'brass', metallic: true, segments: 12 });
  } else if (shape === 'silla') {
    const legH = 0.15;
    const seatH = 0.26;
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
      pushTaperedLeg(x!, z!, legH);
    });
    push(w - 0.04, 0.075, d - 0.04, 0, legH + 0.038, 0, leg, { finish: 'wood' });
    push(w * 0.72, seatH, d * 0.78, 0, legH + 0.075 + seatH / 2, 0.04, main, { kind: 'bevel', isMainSurface: true });
    push(w * 0.72, h - legH - seatH * 0.45, d * 0.25, 0, legH + 0.1 + (h - legH - 0.1) / 2, -d / 2 + d * 0.16, lightMain, {
      kind: 'bevel',
      isMainSurface: true,
      rotX: -0.1,
    });
    push(w * 0.16, seatH + 0.2, d * 0.88, -w / 2 + w * 0.08, legH + 0.08 + (seatH + 0.2) / 2, 0, darkMain, { kind: 'bevel' });
    push(w * 0.16, seatH + 0.2, d * 0.88, w / 2 - w * 0.08, legH + 0.08 + (seatH + 0.2) / 2, 0, darkMain, { kind: 'bevel' });
    pushCyl(0.065, 0.065, w * 0.56, 0, legH + 0.08 + seatH + 0.07, -d / 2 + d * 0.34, pillowOffWhite, {
      rotZ: Math.PI / 2,
      segments: 14,
    });
  } else {
    push(w, h - 0.06, d, 0, (h - 0.06) / 2 + 0.06, 0, main, { kind: 'bevel', isMainSurface: true });
    push(w * 0.92, 0.06, d * 0.92, 0, 0.03, 0, leg);
    pushCyl(0.01, 0.01, w * 0.32, 0, h * 0.72, d / 2 + 0.018, brass, {
      finish: 'brass',
      metallic: true,
      rotZ: Math.PI / 2,
      segments: 12,
    });
  }

  return parts;
}

function boxPartsToZMeshes(
  parts: BoxPart[],
  opts?: { worldOffset?: Vec3; worldRotY?: number; alpha?: number; applyPhoto?: boolean }
): ZTriMesh[] {
  return parts.map((p) => {
    const finish: ZMaterialFinish =
      p.finish === 'wood'
        ? 'wood'
        : p.finish === 'brass'
          ? 'brass'
          : p.finish === 'steel'
            ? 'steel'
            : p.finish === 'glass'
              ? 'glass'
              : p.finish === 'emissive'
                ? 'emissive'
                : 'fabric';
    return {
      kind: p.kind ?? 'box',
      w: p.w,
      h: p.h,
      d: p.d,
      rTop: p.rTop,
      rBottom: p.rBottom,
      segments: p.segments,
      x: p.x,
      y: p.y,
      z: p.z,
      rotX: p.rotX,
      rotY: p.rotY,
      rotZ: p.rotZ,
      color: p.color,
      finish: p.metallic && finish === 'fabric' ? 'steel' : finish,
      alpha: opts?.alpha ?? (finish === 'glass' ? 0.65 : 1),
      isMainSurface: p.isMainSurface,
      worldOffset: opts?.worldOffset,
      worldRotY: opts?.worldRotY,
      applyPhoto: opts?.applyPhoto,
    };
  });
}

export function rotateCameraPoint(p: Vec3, yaw: number, pitch: number): Vec3 {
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

export function projectPoint(
  p: Vec3,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number
): { x: number; y: number; depth: number } {
  const r = rotateCameraPoint(p, yaw, pitch);
  const perspective = 1 / Math.max(0.32, 1 + r.z * 0.068);
  return {
    x: cx + r.x * scale * perspective,
    y: cy - r.y * scale * perspective,
    depth: r.z,
  };
}

function rotateY(p: Vec3, rad: number): Vec3 {
  if (!rad) return p;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: p.x * c - p.z * s, y: p.y, z: p.x * s + p.z * c };
}

function resolveCanvasViewport(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D | null; w: number; h: number } {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ctx: null, w: canvas.width, h: canvas.height };
  const w = Number(canvas.dataset.cw) || canvas.clientWidth || canvas.width;
  const h = Number(canvas.dataset.ch) || canvas.clientHeight || canvas.height;
  const dpr = canvas.width / Math.max(1, w);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function renderSoftwareFurnitureFrame(
  canvas: HTMLCanvasElement,
  product: Partial<ProductRecord>,
  options: {
    yaw: number;
    pitch: number;
    zoom: number;
    showDimensions: boolean;
    showHumanRef: boolean;
    showGrid: boolean;
    showPhotoBackdrop: boolean;
    applyPhotoTexture: boolean;
    photoImg: HTMLImageElement | null;
    aiSpec?: FurnitureSpec3D | null;
    interactive?: boolean;
  }
) {
  const { ctx, w, h } = resolveCanvasViewport(canvas);
  if (!ctx) return;

  const shape = inferShape3D({
    shape_3d: product.shape_3d,
    category: product.category,
    name: product.name ?? 'Mueble',
  });
  const dims = resolveDimensionsCm(product, shape);
  const maxSpan = Math.max(dims.widthCm, dims.heightCm, dims.depthCm) / 100;
  const scale = (Math.min(w, h) * 0.45 * options.zoom) / Math.max(1.2, maxSpan);
  const cx = w * 0.5;
  const cy = h * 0.66;

  // Warm showroom cyclorama backdrop + spotlight pool
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#fdfaf5');
  bgGrad.addColorStop(0.65, '#f2eadc');
  bgGrad.addColorStop(1, '#e5d9c7');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const centerFloor = projectPoint({ x: 0, y: 0, z: 0 }, options.yaw, options.pitch, scale, cx, cy);
  const spotRadius = Math.max(140, maxSpan * scale * 1.15);
  const spotGrad = ctx.createRadialGradient(
    centerFloor.x,
    centerFloor.y,
    spotRadius * 0.08,
    centerFloor.x,
    centerFloor.y,
    spotRadius
  );
  spotGrad.addColorStop(0, 'rgba(255, 252, 246, 0.72)');
  spotGrad.addColorStop(1, 'rgba(255, 252, 246, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, w, h);

  if (options.showGrid) {
    ctx.strokeStyle = 'rgba(180, 83, 42, 0.12)';
    ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i += 0.5) {
      const a = projectPoint({ x: i, y: 0, z: -3 }, options.yaw, options.pitch, scale, cx, cy);
      const b = projectPoint({ x: i, y: 0, z: 3 }, options.yaw, options.pitch, scale, cx, cy);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = projectPoint({ x: -3, y: 0, z: i }, options.yaw, options.pitch, scale, cx, cy);
      const d = projectPoint({ x: 3, y: 0, z: i }, options.yaw, options.pitch, scale, cx, cy);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
  }

  // Soft two-tier studio contact shadow
  for (const layer of [{ mult: 1.08, alpha: 0.08 }, { mult: 0.94, alpha: 0.11 }]) {
    const sw = (dims.widthCm / 195) * layer.mult;
    const sd = (dims.depthCm / 195) * layer.mult;
    const shadowPts = [
      projectPoint({ x: -sw, y: 0.004, z: -sd }, options.yaw, options.pitch, scale, cx, cy),
      projectPoint({ x: sw, y: 0.004, z: -sd }, options.yaw, options.pitch, scale, cx, cy),
      projectPoint({ x: sw, y: 0.004, z: sd }, options.yaw, options.pitch, scale, cx, cy),
      projectPoint({ x: -sw, y: 0.004, z: sd }, options.yaw, options.pitch, scale, cx, cy),
    ];
    ctx.save();
    ctx.fillStyle = `rgba(26, 20, 16, ${layer.alpha})`;
    ctx.beginPath();
    ctx.moveTo(shadowPts[0]!.x, shadowPts[0]!.y);
    shadowPts.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  if (options.photoImg && options.showPhotoBackdrop) {
    const easelPos = projectPoint(
      { x: -dims.widthCm / 200 - 0.85, y: 0.85, z: -dims.depthCm / 200 - 0.35 },
      options.yaw,
      options.pitch,
      scale,
      cx,
      cy
    );
    const pw = 120 * options.zoom;
    const ph = 84 * options.zoom;
    ctx.save();
    ctx.fillStyle = '#2e2a27';
    roundedRectPath(ctx, easelPos.x - pw / 2 - 5, easelPos.y - ph / 2 - 5, pw + 10, ph + 10, 8);
    ctx.fill();
    ctx.drawImage(options.photoImg, easelPos.x - pw / 2, easelPos.y - ph / 2, pw, ph);
    ctx.restore();
  }

  const meshes: ZTriMesh[] = [];

  if (options.showHumanRef) {
    const hx = -dims.widthCm / 200 - 0.58;
    meshes.push(
      { kind: 'cylinder', w: 0.24, rTop: 0.12, rBottom: 0.1, h: 0.85, d: 0.24, x: 0, y: 0.425, z: 0, color: '#6b7280', alpha: 0.52, worldOffset: { x: hx, y: 0, z: 0 } },
      { kind: 'cylinder', w: 0.32, rTop: 0.16, rBottom: 0.12, h: 0.62, d: 0.32, x: 0, y: 1.16, z: 0, color: '#6b7280', alpha: 0.52, worldOffset: { x: hx, y: 0, z: 0 } },
      { kind: 'sphere', w: 0.22, h: 0.23, d: 0.22, x: 0, y: 1.63, z: 0, color: '#6b7280', alpha: 0.52, worldOffset: { x: hx, y: 0, z: 0 } }
    );
  }

  const customSpec = options.aiSpec ?? product.spec_3d ?? null;
  if (customSpec?.parts?.length) {
    meshes.push(
      ...aiPartsToZMeshes(
        customSpec.parts,
        product.color_hex,
        undefined,
        0,
        options.applyPhotoTexture,
        customSpec,
        product.name
      )
    );
  } else {
    const parts = getFurnitureParts(shape, dims, product.color_hex);
    meshes.push(...boxPartsToZMeshes(parts, { applyPhoto: options.applyPhotoTexture }));
  }

  const photoBuf = options.applyPhotoTexture ? getPhotoSampleBuffer(options.photoImg) : null;
  rasterizeZBufferMeshes(
    ctx,
    w,
    h,
    meshes,
    options.yaw,
    options.pitch,
    scale,
    cx,
    cy,
    photoBuf,
    options.interactive ? 0.72 : 0.92
  );

  if (options.showHumanRef) {
    const hx = -dims.widthCm / 200 - 0.58;
    const tagPt = projectPoint({ x: hx, y: 1.92, z: 0 }, options.yaw, options.pitch, scale, cx, cy);
    drawTag(ctx, tagPt.x, tagPt.y, 'Ref. 175 cm', '#525252');
  }

  if (options.showDimensions) {
    const fw = dims.widthCm / 100;
    const fh = dims.heightCm / 100;
    const fd = dims.depthCm / 100;
    const off = 0.26;

    const drawDim = (s: Vec3, e: Vec3, label: string, labelOffset: { x: number; y: number }) => {
      const ps = projectPoint(s, options.yaw, options.pitch, scale, cx, cy);
      const pe = projectPoint(e, options.yaw, options.pitch, scale, cx, cy);
      ctx.save();
      ctx.strokeStyle = '#b4532a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ps.x, ps.y);
      ctx.lineTo(pe.x, pe.y);
      ctx.stroke();

      ctx.fillStyle = '#b4532a';
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, 4, 0, Math.PI * 2);
      ctx.arc(pe.x, pe.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawTag(ctx, (ps.x + pe.x) / 2 + labelOffset.x, (ps.y + pe.y) / 2 + labelOffset.y, label, '#b4532a');
    };

    drawDim({ x: -fw / 2, y: 0.02, z: fd / 2 + off }, { x: fw / 2, y: 0.02, z: fd / 2 + off }, `Ancho: ${dims.widthCm} cm`, { x: 0, y: 18 });
    drawDim({ x: fw / 2 + off, y: 0, z: -fd / 2 }, { x: fw / 2 + off, y: fh, z: -fd / 2 }, `Alto: ${dims.heightCm} cm`, { x: 54, y: 0 });
    drawDim({ x: fw / 2 + off, y: 0.02, z: -fd / 2 }, { x: fw / 2 + off, y: 0.02, z: fd / 2 }, `Fondo: ${dims.depthCm} cm`, { x: 54, y: 16 });
  }
}

export function renderSoftwareWarehouseFrame(
  canvas: HTMLCanvasElement,
  products: ProductRecord[],
  selectedId: number | null,
  hoveredId: number | null,
  yaw: number,
  pitch: number,
  zoom = 1,
  showRacks = true
): { product: ProductRecord; cx: number; cy: number; radius: number }[] {
  const { ctx, w, h } = resolveCanvasViewport(canvas);
  if (!ctx) return [];

  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
  bgGrad.addColorStop(0, '#2d2621');
  bgGrad.addColorStop(1, '#131110');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const cols = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(Math.max(1, products.length)))));
  const rows = Math.max(1, Math.ceil(products.length / cols));
  const spacingX = 3.6;
  const spacingZ = 3.6;
  const spanWorld = Math.max(cols * spacingX, rows * spacingZ);
  const scale = (Math.min(w, h) * 0.88 * zoom) / Math.max(7.2, spanWorld);
  const cx = w * 0.5;
  const cy = h * 0.54;

  const slabW = cols * spacingX + 1.4;
  const slabD = rows * spacingZ + 1.4;

  const allMeshes: ZTriMesh[] = [
    { kind: 'box', w: slabW, h: 0.08, d: slabD, x: 0, y: -0.04, z: 0, color: '#24201d', finish: 'steel' },
  ];

  const hits: { product: ProductRecord; cx: number; cy: number; radius: number; depth: number }[] = [];
  const tagDrawCalls: { x: number; y: number; text: string; border: string; bg: string }[] = [];

  products.forEach((product, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = (col - (cols - 1) / 2) * spacingX;
    const z = (row - (rows - 1) / 2) * spacingZ;
    const proj = projectPoint({ x, y: 0.3, z }, yaw, pitch, scale, cx, cy);

    const isSelected = product.id === selectedId;
    const isHovered = product.id === hoveredId;
    const isOut = product.available <= 0;
    const isLow = product.stock < product.min_stock;
    const statusColor = isOut ? '#ef4444' : isLow ? '#eab308' : '#22c55e';
    const padBorder = isSelected ? '#e96034' : isHovered ? '#f6ae90' : statusColor;

    allMeshes.push(
      {
        kind: 'bevel',
        w: 2.6,
        h: isSelected ? 0.14 : 0.09,
        d: 2.6,
        x: 0,
        y: isSelected ? 0.07 : 0.045,
        z: 0,
        color: isSelected ? '#522918' : isHovered ? '#3d332d' : '#312b27',
        finish: 'steel',
        worldOffset: { x, y: 0, z },
      },
      {
        kind: 'box',
        w: 2.58,
        h: 0.06,
        d: 0.14,
        x: 0,
        y: 0.11,
        z: 1.24,
        color: padBorder,
        finish: 'emissive',
        worldOffset: { x, y: 0, z },
      }
    );

    if (showRacks) {
      const rackH = 2.05;
      [[-1.22, -1.22], [1.22, -1.22]].forEach(([rx, rz]) => {
        allMeshes.push({
          kind: 'box',
          w: 0.08,
          h: rackH,
          d: 0.08,
          x: rx!,
          y: rackH / 2 + 0.08,
          z: rz!,
          color: '#424752',
          finish: 'steel',
          worldOffset: { x, y: 0, z },
        });
      });
      allMeshes.push({
        kind: 'box',
        w: 2.52,
        h: 0.07,
        d: 0.1,
        x: 0,
        y: rackH + 0.06,
        z: -1.22,
        color: '#d97706',
        finish: 'brass',
        worldOffset: { x, y: 0, z },
      });
    }

    const shape = inferShape3D(product);
    const dims = resolveDimensionsCm(product, shape);
    const maxDim = Math.max(dims.widthCm, dims.depthCm) / 100;
    const norm = maxDim > 1.9 ? 1.8 / maxDim : 0.85;
    const parts = getFurnitureParts(shape, dims, product.color_hex).map((p) => ({
      ...p,
      w: p.w * norm,
      h: p.h * norm,
      d: p.d * norm,
      rTop: p.rTop ? p.rTop * norm : undefined,
      rBottom: p.rBottom ? p.rBottom * norm : undefined,
      x: p.x * norm,
      y: p.y * norm,
      z: p.z * norm,
    }));
    allMeshes.push(...boxPartsToZMeshes(parts, { worldOffset: { x, y: 0.1, z } }));

    const visualUnits = Math.min(8, Math.max(0, product.stock));
    if (visualUnits > 0) {
      allMeshes.push({
        kind: 'box',
        w: 1.0,
        h: 0.04,
        d: 0.28,
        x: -0.58,
        y: 0.12,
        z: -0.92,
        color: '#a17c52',
        finish: 'wood',
        worldOffset: { x, y: 0, z },
      });
    }
    for (let u = 0; u < visualUnits; u++) {
      allMeshes.push({
        kind: 'bevel',
        w: 0.2,
        h: 0.15,
        d: 0.2,
        x: -0.94 + (u % 4) * 0.24,
        y: 0.21 + Math.floor(u / 4) * 0.16,
        z: -0.92,
        color: u < product.reserved ? '#3b82f6' : statusColor,
        worldOffset: { x, y: 0, z },
      });
    }

    const frontTag = projectPoint({ x, y: 0.05, z: z + 1.48 }, yaw, pitch, scale, cx, cy);
    tagDrawCalls.push({
      x: frontTag.x,
      y: frontTag.y,
      text: isSelected || isHovered ? `${product.sku} · ${product.available} disp.` : product.sku,
      border: padBorder,
      bg: isSelected ? '#fff3eb' : 'rgba(255,255,255,0.94)',
    });

    hits.push({ product, cx: proj.x, cy: proj.y, radius: Math.max(36, scale * 1.25), depth: proj.depth });
  });

  rasterizeZBufferMeshes(ctx, w, h, allMeshes, yaw, pitch, scale, cx, cy, null, 0.85);

  ctx.strokeStyle = 'rgba(234, 179, 8, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 6]);
  for (let c = 0; c <= cols; c++) {
    const lx = (c - cols / 2) * spacingX;
    const a = projectPoint({ x: lx, y: 0.02, z: -slabD / 2 + 0.2 }, yaw, pitch, scale, cx, cy);
    const b = projectPoint({ x: lx, y: 0.02, z: slabD / 2 - 0.2 }, yaw, pitch, scale, cx, cy);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  tagDrawCalls.forEach((t) => drawTag(ctx, t.x, t.y, t.text, t.border, t.bg));
  return hits;
}

export interface RoomFinishPalette {
  floor: string;
  wallBack: string;
  wallLeft: string;
  grid: string;
}

export const ROOM_FINISHES: Record<string, RoomFinishPalette> = {
  roble: { floor: '#dfc7a7', wallBack: '#f8f4ee', wallLeft: '#efe8dd', grid: 'rgba(130, 88, 52, 0.18)' },
  nogal: { floor: '#9c7352', wallBack: '#f5f1ea', wallLeft: '#eae2d6', grid: 'rgba(60, 38, 22, 0.2)' },
  marmol: { floor: '#edeae4', wallBack: '#faf9f7', wallLeft: '#efede8', grid: 'rgba(140, 140, 140, 0.18)' },
  concreto: { floor: '#c8c5bf', wallBack: '#f2f1ee', wallLeft: '#e4e2dd', grid: 'rgba(80, 80, 80, 0.18)' },
};

export function checkRoomItemIssues(
  item: { uid: string; product: ProductRecord; x: number; z: number; rotationDeg: number },
  allItems: { uid: string; product: ProductRecord; x: number; z: number; rotationDeg: number }[],
  roomWidthM: number,
  roomDepthM: number
): { outOfBounds: boolean; collides: boolean } {
  const dims = resolveDimensionsCm(item.product, inferShape3D(item.product));
  const rad = (item.rotationDeg * Math.PI) / 180;
  const hw = (Math.abs(Math.cos(rad)) * dims.widthCm + Math.abs(Math.sin(rad)) * dims.depthCm) / 200;
  const hd = (Math.abs(Math.sin(rad)) * dims.widthCm + Math.abs(Math.cos(rad)) * dims.depthCm) / 200;

  const outOfBounds =
    item.x - hw < -roomWidthM / 2 - 0.02 ||
    item.x + hw > roomWidthM / 2 + 0.02 ||
    item.z - hd < -roomDepthM / 2 - 0.02 ||
    item.z + hd > roomDepthM / 2 + 0.02;

  const collides = allItems.some((other) => {
    if (other.uid === item.uid) return false;
    const od = resolveDimensionsCm(other.product, inferShape3D(other.product));
    const orad = (other.rotationDeg * Math.PI) / 180;
    const ohw = (Math.abs(Math.cos(orad)) * od.widthCm + Math.abs(Math.sin(orad)) * od.depthCm) / 200;
    const ohd = (Math.abs(Math.sin(orad)) * od.widthCm + Math.abs(Math.cos(orad)) * od.depthCm) / 200;
    return Math.abs(item.x - other.x) < hw + ohw - 0.04 && Math.abs(item.z - other.z) < hd + ohd - 0.04;
  });

  return { outOfBounds, collides };
}

export function renderSoftwareRoomFrame(
  canvas: HTMLCanvasElement,
  roomWidthM: number,
  roomDepthM: number,
  items: { uid: string; product: ProductRecord; x: number; z: number; rotationDeg: number }[],
  selectedUid: string | null,
  yaw: number,
  pitch: number,
  zoom = 1,
  finishKey = 'roble'
): {
  hits: { uid: string; cx: number; cy: number; radius: number }[];
  screenToFloor: (sx: number, sy: number) => { x: number; z: number };
} {
  const { ctx, w, h } = resolveCanvasViewport(canvas);
  const noop = { hits: [], screenToFloor: () => ({ x: 0, z: 0 }) };
  if (!ctx) return noop;

  const palette = ROOM_FINISHES[finishKey] ?? ROOM_FINISHES.roble!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#faf6f0');
  grad.addColorStop(1, '#e6dccd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const scale = (Math.min(w, h) * 0.85 * zoom) / Math.max(3.6, Math.max(roomWidthM, roomDepthM) * 1.35);
  const cx = w * 0.5;
  const cy = h * 0.62;

  const winW = Math.min(1.5, roomWidthM * 0.42);
  const sceneMeshes: ZTriMesh[] = [
    { kind: 'box', w: roomWidthM, h: 0.08, d: roomDepthM, x: 0, y: -0.04, z: 0, color: palette.floor, finish: 'wood' },
    { kind: 'box', w: roomWidthM, h: 2.35, d: 0.08, x: 0, y: 1.175, z: -roomDepthM / 2 - 0.04, color: palette.wallBack },
    { kind: 'box', w: 0.08, h: 2.35, d: roomDepthM, x: -roomWidthM / 2 - 0.04, y: 1.175, z: 0, color: palette.wallLeft },
    { kind: 'box', w: roomWidthM, h: 0.1, d: 0.025, x: 0, y: 0.05, z: -roomDepthM / 2 + 0.012, color: '#ffffff' },
    { kind: 'box', w: 0.025, h: 0.1, d: roomDepthM, x: -roomWidthM / 2 + 0.012, y: 0.05, z: 0, color: '#f3efe8' },
    { kind: 'box', w: winW + 0.08, h: 1.13, d: 0.03, x: 0, y: 1.45, z: -roomDepthM / 2 + 0.01, color: '#453b34', finish: 'wood' },
    { kind: 'box', w: winW, h: 1.05, d: 0.02, x: 0, y: 1.45, z: -roomDepthM / 2 + 0.018, color: '#d7e9f7', finish: 'glass' },
    { kind: 'box', w: 0.03, h: 1.05, d: 0.03, x: 0, y: 1.45, z: -roomDepthM / 2 + 0.024, color: '#453b34' },
    { kind: 'box', w: 0.03, h: 0.72, d: 0.56, x: -roomWidthM / 2 + 0.015, y: 1.42, z: 0, color: '#3b2e26' },
    { kind: 'box', w: 0.02, h: 0.62, d: 0.46, x: -roomWidthM / 2 + 0.022, y: 1.42, z: 0, color: '#e8d7c3' },
  ];

  const hits: { uid: string; cx: number; cy: number; radius: number }[] = [];
  const tags: { x: number; y: number; text: string; border: string }[] = [];
  const selectionHighlights: { corners: { x: number; y: number }[]; hasIssue: boolean }[] = [];

  items.forEach((entry) => {
    const shape = inferShape3D(entry.product);
    const dims = resolveDimensionsCm(entry.product, shape);
    const worldRotRad = (entry.rotationDeg * Math.PI) / 180;
    const { outOfBounds, collides } = checkRoomItemIssues(entry, items, roomWidthM, roomDepthM);
    const hasIssue = outOfBounds || collides;
    const isSel = entry.uid === selectedUid;

    if (isSel || hasIssue) {
      const hw = dims.widthCm / 200 + 0.06;
      const hd = dims.depthCm / 200 + 0.06;
      const corners = [
        { x: -hw, y: 0.012, z: -hd },
        { x: hw, y: 0.012, z: -hd },
        { x: hw, y: 0.012, z: hd },
        { x: -hw, y: 0.012, z: hd },
      ].map((c) => {
        const r = rotateY(c, worldRotRad);
        return projectPoint({ x: r.x + entry.x, y: r.y, z: r.z + entry.z }, yaw, pitch, scale, cx, cy);
      });
      selectionHighlights.push({ corners, hasIssue });
    }

    if (entry.product.spec_3d?.parts?.length) {
      sceneMeshes.push(
        ...aiPartsToZMeshes(
          entry.product.spec_3d.parts,
          entry.product.color_hex,
          { x: entry.x, y: 0, z: entry.z },
          worldRotRad,
          false,
          entry.product.spec_3d,
          entry.product.name
        )
      );
    } else {
      const parts = getFurnitureParts(shape, dims, entry.product.color_hex);
      sceneMeshes.push(...boxPartsToZMeshes(parts, { worldOffset: { x: entry.x, y: 0, z: entry.z }, worldRotY: worldRotRad }));
    }

    const pt = projectPoint({ x: entry.x, y: 0.45, z: entry.z }, yaw, pitch, scale, cx, cy);
    if (isSel || hasIssue) {
      tags.push({
        x: pt.x,
        y: pt.y - 30,
        text: hasIssue ? `⚠ ${entry.product.name}` : `${entry.product.name} · ${entry.rotationDeg}°`,
        border: hasIssue ? '#ef4444' : '#b4532a',
      });
    }
    hits.push({ uid: entry.uid, cx: pt.x, cy: pt.y, radius: Math.max(30, scale * 0.85) });
  });

  rasterizeZBufferMeshes(ctx, w, h, sceneMeshes, yaw, pitch, scale, cx, cy, null, 0.85);

  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  for (let gx = -roomWidthM / 2; gx <= roomWidthM / 2 + 0.01; gx += 0.5) {
    const a = projectPoint({ x: gx, y: 0.008, z: -roomDepthM / 2 }, yaw, pitch, scale, cx, cy);
    const b = projectPoint({ x: gx, y: 0.008, z: roomDepthM / 2 }, yaw, pitch, scale, cx, cy);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let gz = -roomDepthM / 2; gz <= roomDepthM / 2 + 0.01; gz += 0.5) {
    const a = projectPoint({ x: -roomWidthM / 2, y: 0.008, z: gz }, yaw, pitch, scale, cx, cy);
    const b = projectPoint({ x: roomWidthM / 2, y: 0.008, z: gz }, yaw, pitch, scale, cx, cy);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  for (const sel of selectionHighlights) {
    ctx.save();
    ctx.strokeStyle = sel.hasIssue ? '#ef4444' : '#b4532a';
    ctx.fillStyle = sel.hasIssue ? 'rgba(239,68,68,0.16)' : 'rgba(180,83,42,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sel.corners[0]!.x, sel.corners[0]!.y);
    sel.corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  tags.forEach((t) => drawTag(ctx, t.x, t.y, t.text, t.border));

  const fl = projectPoint({ x: -roomWidthM / 2, y: 0.01, z: roomDepthM / 2 + 0.16 }, yaw, pitch, scale, cx, cy);
  const fr = projectPoint({ x: roomWidthM / 2, y: 0.01, z: roomDepthM / 2 + 0.16 }, yaw, pitch, scale, cx, cy);
  const br = projectPoint({ x: roomWidthM / 2 + 0.16, y: 0.01, z: -roomDepthM / 2 }, yaw, pitch, scale, cx, cy);
  const fr2 = projectPoint({ x: roomWidthM / 2 + 0.16, y: 0.01, z: roomDepthM / 2 }, yaw, pitch, scale, cx, cy);
  drawTag(ctx, (fl.x + fr.x) / 2, (fl.y + fr.y) / 2 + 12, `Ancho: ${roomWidthM.toFixed(1)} m`, '#737373');
  drawTag(ctx, (br.x + fr2.x) / 2 + 26, (br.y + fr2.y) / 2 + 8, `Fondo: ${roomDepthM.toFixed(1)} m`, '#737373');

  const screenToFloor = (sx: number, sy: number) => {
    const dx = (sx - cx) / scale;
    const dy = (cy - sy) / (scale * Math.max(0.25, Math.sin(pitch)));
    const cosY = Math.cos(-yaw);
    const sinY = Math.sin(-yaw);
    return {
      x: dx * cosY - (-dy) * sinY,
      z: dx * sinY + (-dy) * cosY,
    };
  };

  return { hits, screenToFloor };
}

function drawTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  borderColor: string,
  bg = 'rgba(255,255,255,0.95)'
) {
  ctx.save();
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const bw = metrics.width + padX * 2;
  const bh = 22;
  ctx.fillStyle = bg;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  roundedRectPath(ctx, x - bw / 2, y - bh / 2, bw, bh, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c1a18';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}
