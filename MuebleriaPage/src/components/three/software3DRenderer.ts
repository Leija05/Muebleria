import type { FurnitureShape3D, ProductRecord } from '@lib/types';
import {
  inferShape3D,
  resolveDimensionsCm,
  type FurnitureDimensions,
} from './furnitureBuilder';

export type MaterialFinish = 'matte' | 'wood' | 'brass' | 'steel' | 'glass' | 'emissive';

export interface BoxPart {
  kind?: 'box' | 'cylinder' | 'bevel';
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
      segments: opts?.segments ?? 12,
      x,
      y,
      z,
      color,
      ...opts,
    });
  };

  const pushTaperedLeg = (x: number, z: number, legH: number, topR = 0.028, botR = 0.016) => {
    const ferruleH = Math.min(0.032, legH * 0.22);
    pushCyl(topR, botR, legH - ferruleH, x, ferruleH + (legH - ferruleH) / 2, z, leg, { finish: 'wood', segments: 10 });
    pushCyl(botR * 1.02, botR * 0.92, ferruleH, x, ferruleH / 2, z, brass, { finish: 'brass', metallic: true, segments: 10 });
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

    // Ceramic centerpiece + turned vase + brass bowl
    pushCyl(0.15, 0.135, 0.02, 0, h + 0.01, 0, ceramic, { finish: 'brass', segments: 14 });
    pushCyl(0.042, 0.064, 0.16, -0.035, h + 0.1, -0.01, ceramic, { finish: 'wood', segments: 12 });
    pushCyl(0.075, 0.055, 0.085, -0.035, h + 0.21, -0.01, foliage, { finish: 'matte', segments: 12 });
    pushCyl(0.06, 0.042, 0.045, 0.055, h + 0.042, 0.02, brass, { finish: 'brass', metallic: true, segments: 12 });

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
          pushCyl(0.018, 0.013, 0.43, cx - 0.16, 0.215, zSeat - 0.15 * dir!, leg, { finish: 'wood', segments: 8 });
          pushCyl(0.018, 0.013, 0.43, cx + 0.16, 0.215, zSeat - 0.15 * dir!, leg, { finish: 'wood', segments: 8 });
          pushCyl(0.018, 0.013, 0.43, cx - 0.16, 0.215, zBack, leg, { finish: 'wood', segments: 8 });
          pushCyl(0.018, 0.013, 0.43, cx + 0.16, 0.215, zBack, leg, { finish: 'wood', segments: 8 });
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
        segments: 8,
      });
    }

    // Desk mat, keyboard, mouse, monitor & modern desk lamp
    push(0.66, 0.008, 0.34, -0.14, h + 0.004, 0.08, '#282522');
    push(0.3, 0.012, 0.11, -0.16, h + 0.014, 0.1, steel, { finish: 'steel' });
    push(0.055, 0.016, 0.085, 0.08, h + 0.014, 0.1, steel, { finish: 'steel' });
    push(0.54, 0.3, 0.022, -0.14, h + 0.235, -d / 2 + 0.17, '#1b2638', { finish: 'glass' });
    pushCyl(0.018, 0.024, 0.11, -0.14, h + 0.055, -d / 2 + 0.17, steel, { finish: 'steel', segments: 10 });
    pushCyl(0.085, 0.09, 0.012, -0.14, h + 0.006, -d / 2 + 0.17, steel, { finish: 'steel', segments: 12 });

    // Lamp + ceramic cup
    pushCyl(0.06, 0.07, 0.014, -w / 2 + 0.18, h + 0.007, -d / 2 + 0.16, steel, { finish: 'steel', segments: 12 });
    pushCyl(0.01, 0.01, 0.3, -w / 2 + 0.18, h + 0.16, -d / 2 + 0.16, steel, { finish: 'steel', segments: 8 });
    pushCyl(0.042, 0.082, 0.095, -w / 2 + 0.22, h + 0.33, -d / 2 + 0.19, '#e7b16a', { finish: 'emissive', segments: 14 });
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
        pushCyl(0.072, 0.052, 0.09, w / 4, y + 0.22, 0, foliage, { finish: 'matte', segments: 12 });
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
    pushCyl(0.011, 0.011, 0.28, -0.055, h / 2, d / 2 + 0.03, brass, { finish: 'brass', metallic: true, segments: 10 });
    pushCyl(0.011, 0.011, 0.28, 0.055, h / 2, d / 2 + 0.03, brass, { finish: 'brass', metallic: true, segments: 10 });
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
      segments: 12,
    });
  } else {
    push(w, h - 0.06, d, 0, (h - 0.06) / 2 + 0.06, 0, main, { kind: 'bevel', isMainSurface: true });
    push(w * 0.92, 0.06, d * 0.92, 0, 0.03, 0, leg);
    pushCyl(0.01, 0.01, w * 0.32, 0, h * 0.72, d / 2 + 0.018, brass, {
      finish: 'brass',
      metallic: true,
      rotZ: Math.PI / 2,
      segments: 10,
    });
  }

  return parts;
}

function rotateXYZ(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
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

function rotateY(p: Vec3, rad: number): Vec3 {
  if (!rad) return p;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: p.x * c - p.z * s, y: p.y, z: p.x * s + p.z * c };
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
  const perspective = 1 / Math.max(0.01, 1 + Math.max(-1, Math.min(1, r.z)) * 0.068);
  return {
    x: cx + r.x * scale * perspective,
    y: cy - r.y * scale * perspective,
    depth: r.z,
  };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

const KEY_LIGHT = normalize({ x: 0.48, y: 0.82, z: 0.36 });
const FILL_LIGHT = normalize({ x: -0.62, y: 0.42, z: -0.32 });
const RIM_LIGHT = normalize({ x: 0.05, y: 0.36, z: -0.88 });

function computeLitColor(baseColor: string, worldNormal: Vec3, yaw: number, pitch: number, finish: MaterialFinish = 'matte', metallic = false): string {
  const n = normalize(worldNormal);
  const key = Math.max(0, n.x * KEY_LIGHT.x + n.y * KEY_LIGHT.y + n.z * KEY_LIGHT.z);
  const fill = Math.max(0, n.x * FILL_LIGHT.x + n.y * FILL_LIGHT.y + n.z * FILL_LIGHT.z);
  const rim = Math.max(0, n.x * RIM_LIGHT.x + n.y * RIM_LIGHT.y + n.z * RIM_LIGHT.z);

  const effectiveFinish: MaterialFinish = metallic && finish === 'matte' ? 'steel' : finish;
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

  let specPower = 12;
  let specStrength = 0.03;
  if (effectiveFinish === 'brass') {
    specPower = 26;
    specStrength = 0.24;
  } else if (effectiveFinish === 'steel') {
    specPower = 20;
    specStrength = 0.16;
  } else if (effectiveFinish === 'glass') {
    specPower = 36;
    specStrength = 0.32;
  } else if (effectiveFinish === 'wood') {
    specPower = 16;
    specStrength = 0.08;
  } else if (effectiveFinish === 'emissive') {
    return shadeColor(baseColor, 1.18 + key * 0.15, 0.08);
  }

  const specular = Math.pow(specDot, specPower) * specStrength;
  const lightFactor = 0.56 + key * 0.46 + fill * 0.14 + rim * 0.08;
  return shadeColor(baseColor, lightFactor, specular);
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

interface RenderFace {
  pts: { x: number; y: number; depth: number }[];
  outerEdges: boolean[];
  isSubdivided: boolean;
  avgDepth: number;
  sortKey: number;
  fill: string;
  stroke: string;
  alpha: number;
  photoImg: HTMLImageElement | null;
  drawPhoto: boolean;
  texBounds: { x: number; y: number; w: number; h: number } | null;
}

interface SubBoxPart extends BoxPart {
  ix: number;
  iy: number;
  iz: number;
  nx: number;
  ny: number;
  nz: number;
}

function subdividePart(part: BoxPart, maxSpan = 0.44): SubBoxPart[] {
  const hasTilt = Boolean(part.rotX || part.rotZ);
  if (hasTilt) {
    return [{ ...part, ix: 0, iy: 0, iz: 0, nx: 1, ny: 1, nz: 1 }];
  }
  const nx = Math.max(1, Math.min(4, Math.ceil(part.w / maxSpan)));
  const ny = Math.max(1, Math.min(3, Math.ceil(part.h / maxSpan)));
  const nz = Math.max(1, Math.min(4, Math.ceil(part.d / maxSpan)));
  if (nx === 1 && ny === 1 && nz === 1) {
    return [{ ...part, ix: 0, iy: 0, iz: 0, nx: 1, ny: 1, nz: 1 }];
  }

  const sub: SubBoxPart[] = [];
  const cw = part.w / nx;
  const ch = part.h / ny;
  const cd = part.d / nz;

  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        const localOffset: Vec3 = {
          x: -part.w / 2 + cw * (ix + 0.5),
          y: -part.h / 2 + ch * (iy + 0.5),
          z: -part.d / 2 + cd * (iz + 0.5),
        };
        const r = rotateY(localOffset, part.rotY ?? 0);
        sub.push({
          ...part,
          w: cw,
          h: ch,
          d: cd,
          x: part.x + r.x,
          y: part.y + r.y,
          z: part.z + r.z,
          ix,
          iy,
          iz,
          nx,
          ny,
          nz,
        });
      }
    }
  }
  return sub;
}

const BOX_FACES: { idx: [number, number, number, number]; normal: Vec3; isFront?: boolean }[] = [
  { idx: [4, 5, 6, 7], normal: { x: 0, y: 0, z: 1 }, isFront: true },
  { idx: [1, 0, 3, 2], normal: { x: 0, y: 0, z: -1 } },
  { idx: [5, 1, 2, 6], normal: { x: 1, y: 0, z: 0 } },
  { idx: [0, 4, 7, 3], normal: { x: -1, y: 0, z: 0 } },
  { idx: [7, 6, 2, 3], normal: { x: 0, y: 1, z: 0 }, isFront: true },
  { idx: [0, 1, 5, 4], normal: { x: 0, y: -1, z: 0 } },
];

function getFaceExteriorAndEdges(
  faceIndex: number,
  ix: number,
  iy: number,
  iz: number,
  nx: number,
  ny: number,
  nz: number
): { exterior: boolean; outerEdges: boolean[] } {
  switch (faceIndex) {
    case 0:
      return { exterior: iz === nz - 1, outerEdges: [iy === 0, ix === nx - 1, iy === ny - 1, ix === 0] };
    case 1:
      return { exterior: iz === 0, outerEdges: [iy === 0, ix === 0, iy === ny - 1, ix === nx - 1] };
    case 2:
      return { exterior: ix === nx - 1, outerEdges: [iy === 0, iz === 0, iy === ny - 1, iz === nz - 1] };
    case 3:
      return { exterior: ix === 0, outerEdges: [iy === 0, iz === nz - 1, iy === ny - 1, iz === 0] };
    case 4:
      return { exterior: iy === ny - 1, outerEdges: [iz === nz - 1, ix === nx - 1, iz === 0, ix === 0] };
    default:
      return { exterior: iy === 0, outerEdges: [iz === 0, ix === nx - 1, iz === nz - 1, ix === 0] };
  }
}

function projectTransformedBoxCorners(
  box: Pick<BoxPart, 'w' | 'h' | 'd' | 'x' | 'y' | 'z' | 'rotX' | 'rotY' | 'rotZ'>,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number,
  offset: Vec3,
  worldRotYRad: number
) {
  const hw = box.w / 2;
  const hh = box.h / 2;
  const hd = box.d / 2;
  const rx = box.rotX ?? 0;
  const ry = box.rotY ?? 0;
  const rz = box.rotZ ?? 0;

  const localCorners: Vec3[] = [
    { x: -hw, y: -hh, z: -hd },
    { x: hw, y: -hh, z: -hd },
    { x: hw, y: hh, z: -hd },
    { x: -hw, y: hh, z: -hd },
    { x: -hw, y: -hh, z: hd },
    { x: hw, y: -hh, z: hd },
    { x: hw, y: hh, z: hd },
    { x: -hw, y: hh, z: hd },
  ];

  return localCorners.map((c) => {
    const r1 = rotateXYZ(c, rx, ry, rz);
    const p1 = { x: r1.x + box.x, y: r1.y + box.y, z: r1.z + box.z };
    const r2 = rotateY(p1, worldRotYRad);
    return projectPoint({ x: r2.x + offset.x, y: r2.y + offset.y, z: r2.z + offset.z }, yaw, pitch, scale, cx, cy);
  });
}

function collectCylinderFaces(
  part: BoxPart,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number,
  offset: Vec3,
  alpha: number,
  worldRotYRad: number,
  borderAlpha = 0.09
): RenderFace[] {
  const segs = Math.max(8, part.segments ?? 12);
  const rTop = part.rTop ?? part.w / 2;
  const rBot = part.rBottom ?? part.w / 2;
  const hh = part.h / 2;
  const rx = part.rotX ?? 0;
  const ry = part.rotY ?? 0;
  const rz = part.rotZ ?? 0;

  const topRing: { x: number; y: number; depth: number }[] = [];
  const botRing: { x: number; y: number; depth: number }[] = [];
  const normalsLocal: Vec3[] = [];

  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pTop = rotateXYZ({ x: rTop * ca, y: hh, z: rTop * sa }, rx, ry, rz);
    const pBot = rotateXYZ({ x: rBot * ca, y: -hh, z: rBot * sa }, rx, ry, rz);

    const wTop = rotateY({ x: pTop.x + part.x, y: pTop.y + part.y, z: pTop.z + part.z }, worldRotYRad);
    const wBot = rotateY({ x: pBot.x + part.x, y: pBot.y + part.y, z: pBot.z + part.z }, worldRotYRad);

    topRing.push(projectPoint({ x: wTop.x + offset.x, y: wTop.y + offset.y, z: wTop.z + offset.z }, yaw, pitch, scale, cx, cy));
    botRing.push(projectPoint({ x: wBot.x + offset.x, y: wBot.y + offset.y, z: wBot.z + offset.z }, yaw, pitch, scale, cx, cy));

    const midA = ((i + 0.5) / segs) * Math.PI * 2;
    normalsLocal.push({ x: Math.cos(midA), y: (rBot - rTop) / Math.max(0.05, part.h), z: Math.sin(midA) });
  }

  const faces: RenderFace[] = [];
  const finish = part.finish ?? 'matte';

  // Side quads (CCW viewed from outside: b0 -> b1 -> t1 -> t0)
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    const b0 = botRing[i]!;
    const b1 = botRing[next]!;
    const t1 = topRing[next]!;
    const t0 = topRing[i]!;

    const area2 = (b1.x - b0.x) * (t1.y - b0.y) - (b1.y - b0.y) * (t1.x - b0.x);
    if (area2 >= 0.15) continue;

    const worldN = rotateY(rotateXYZ(normalsLocal[i]!, rx, ry, rz), worldRotYRad);
    const fill = computeLitColor(part.color, worldN, yaw, pitch, finish, part.metallic);
    const avgDepth = (b0.depth + b1.depth + t1.depth + t0.depth) / 4;
    const maxDepth = Math.max(b0.depth, b1.depth, t1.depth, t0.depth);

    faces.push({
      pts: [b0, b1, t1, t0],
      outerEdges: [true, false, true, false],
      isSubdivided: true,
      avgDepth,
      sortKey: avgDepth * 0.78 + maxDepth * 0.22,
      fill,
      stroke: `rgba(24, 20, 18, ${borderAlpha})`,
      alpha,
      photoImg: null,
      drawPhoto: false,
      texBounds: null,
    });
  }

  // Top & Bottom caps
  const pushCap = (ring: { x: number; y: number; depth: number }[], normalLocal: Vec3, reverse: boolean) => {
    const pts = reverse ? [...ring].reverse() : ring;
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    const p2 = pts[2]!;
    const area2 = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
    if (area2 >= 0.12) return;

    const worldN = rotateY(rotateXYZ(normalLocal, rx, ry, rz), worldRotYRad);
    const fill = computeLitColor(part.color, worldN, yaw, pitch, finish, part.metallic);
    const avgDepth = pts.reduce((s, p) => s + p.depth, 0) / pts.length;
    const maxDepth = Math.max(...pts.map((p) => p.depth));

    faces.push({
      pts,
      outerEdges: pts.map(() => true),
      isSubdivided: false,
      avgDepth,
      sortKey: avgDepth * 0.78 + maxDepth * 0.22,
      fill,
      stroke: `rgba(24, 20, 18, ${borderAlpha})`,
      alpha,
      photoImg: null,
      drawPhoto: false,
      texBounds: null,
    });
  };

  pushCap(topRing, { x: 0, y: 1, z: 0 }, false);
  pushCap(botRing, { x: 0, y: -1, z: 0 }, true);

  return faces;
}

function collectBoxFaces(
  part: BoxPart,
  yaw: number,
  pitch: number,
  scale: number,
  cx: number,
  cy: number,
  offset: Vec3,
  alpha: number,
  photoImg: HTMLImageElement | null,
  worldRotYRad: number,
  subdivideMaxSpan = 0.44,
  borderAlpha = 0.11
): RenderFace[] {
  if (part.kind === 'cylinder') {
    return collectCylinderFaces(part, yaw, pitch, scale, cx, cy, offset, alpha, worldRotYRad, borderAlpha);
  }

  const result: RenderFace[] = [];
  const partsToProcess: BoxPart[] = [];

  if (part.kind === 'bevel' && part.h >= 0.036 && !part.rotX && !part.rotZ) {
    const bevelH = Math.min(0.018, part.h * 0.22);
    const inset = Math.min(0.016, part.w * 0.04, part.d * 0.04);
    partsToProcess.push(
      { ...part, kind: 'box', h: part.h - bevelH, y: part.y - bevelH / 2, isMainSurface: false },
      {
        ...part,
        kind: 'box',
        w: Math.max(0.02, part.w - inset * 2),
        h: bevelH,
        d: Math.max(0.02, part.d - inset * 2),
        y: part.y + (part.h - bevelH) / 2,
      }
    );
  } else {
    partsToProcess.push(part);
  }

  for (const unit of partsToProcess) {
    const subParts = subdividePart(unit, subdivideMaxSpan);
    const parentProjected =
      photoImg && unit.isMainSurface
        ? projectTransformedBoxCorners(unit, yaw, pitch, scale, cx, cy, offset, worldRotYRad)
        : null;

    for (const sp of subParts) {
      const rx = sp.rotX ?? 0;
      const ry = sp.rotY ?? 0;
      const rz = sp.rotZ ?? 0;
      const projected = projectTransformedBoxCorners(sp, yaw, pitch, scale, cx, cy, offset, worldRotYRad);
      const isSubdivided = sp.nx > 1 || sp.ny > 1 || sp.nz > 1;
      const finish = sp.finish ?? 'matte';

      for (let fIdx = 0; fIdx < BOX_FACES.length; fIdx++) {
        const f = BOX_FACES[fIdx]!;
        const { exterior, outerEdges } = getFaceExteriorAndEdges(fIdx, sp.ix, sp.iy, sp.iz, sp.nx, sp.ny, sp.nz);
        if (!exterior) continue;

        const p0 = projected[f.idx[0]]!;
        const p1 = projected[f.idx[1]]!;
        const p2 = projected[f.idx[2]]!;
        const p3 = projected[f.idx[3]]!;

        const area2 = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
        if (area2 >= 0.18) continue;

        const worldN = rotateY(rotateXYZ(f.normal, rx, ry, rz), worldRotYRad);
        const avgDepth = (p0.depth + p1.depth + p2.depth + p3.depth) / 4;
        const maxDepth = Math.max(p0.depth, p1.depth, p2.depth, p3.depth);

        let texBounds: { x: number; y: number; w: number; h: number } | null = null;
        const drawPhoto = Boolean(photoImg && sp.isMainSurface && f.isFront);
        if (drawPhoto && parentProjected) {
          const pp0 = parentProjected[f.idx[0]]!;
          const pp1 = parentProjected[f.idx[1]]!;
          const pp2 = parentProjected[f.idx[2]]!;
          const pp3 = parentProjected[f.idx[3]]!;
          const minX = Math.min(pp0.x, pp1.x, pp2.x, pp3.x);
          const maxX = Math.max(pp0.x, pp1.x, pp2.x, pp3.x);
          const minY = Math.min(pp0.y, pp1.y, pp2.y, pp3.y);
          const maxY = Math.max(pp0.y, pp1.y, pp2.y, pp3.y);
          texBounds = { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
        }

        result.push({
          pts: [p0, p1, p2, p3],
          outerEdges,
          isSubdivided,
          avgDepth,
          sortKey: avgDepth * 0.78 + maxDepth * 0.22,
          fill: computeLitColor(sp.color, worldN, yaw, pitch, finish, sp.metallic),
          stroke: `rgba(24, 20, 18, ${borderAlpha})`,
          alpha,
          photoImg,
          drawPhoto,
          texBounds,
        });
      }
    }
  }

  return result;
}

function flushFaces(ctx: CanvasRenderingContext2D, faces: RenderFace[]) {
  faces.sort((a, b) => b.sortKey - a.sortKey);
  for (const face of faces) {
    const pts = face.pts;
    if (pts.length < 3) continue;
    ctx.save();
    ctx.globalAlpha = face.alpha;
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i]!.x, pts[i]!.y);
    }
    ctx.closePath();
    ctx.fillStyle = face.fill;
    ctx.fill();

    if (face.drawPhoto && face.photoImg && face.texBounds) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = face.alpha * 0.75;
      ctx.drawImage(face.photoImg, face.texBounds.x, face.texBounds.y, face.texBounds.w, face.texBounds.h);
      ctx.restore();
    }

    if (face.isSubdivided) {
      ctx.strokeStyle = face.fill;
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (!face.outerEdges[i]) {
          const a = pts[i]!;
          const b = pts[(i + 1) % pts.length]!;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
    }

    ctx.strokeStyle = face.stroke;
    ctx.lineWidth = 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (face.outerEdges[i]) {
        const a = pts[i]!;
        const b = pts[(i + 1) % pts.length]!;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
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
  const cy = h * 0.65;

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
  const shadowLayers = [
    { mult: 1.08, alpha: 0.08 },
    { mult: 0.94, alpha: 0.11 },
  ];
  for (const layer of shadowLayers) {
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

  const allFaces: RenderFace[] = [];

  if (options.showHumanRef) {
    const hx = -dims.widthCm / 200 - 0.58;
    allFaces.push(
      ...collectBoxFaces(
        { kind: 'cylinder', w: 0.24, rTop: 0.12, rBottom: 0.1, h: 0.85, d: 0.24, x: 0, y: 0.425, z: 0, color: '#6b7280', segments: 12 },
        options.yaw,
        options.pitch,
        scale,
        cx,
        cy,
        { x: hx, y: 0, z: 0 },
        0.5,
        null,
        0,
        2,
        0.1
      ),
      ...collectBoxFaces(
        { kind: 'cylinder', w: 0.32, rTop: 0.16, rBottom: 0.12, h: 0.62, d: 0.32, x: 0, y: 1.16, z: 0, color: '#6b7280', segments: 12 },
        options.yaw,
        options.pitch,
        scale,
        cx,
        cy,
        { x: hx, y: 0, z: 0 },
        0.5,
        null,
        0,
        2,
        0.1
      ),
      ...collectBoxFaces(
        { kind: 'cylinder', w: 0.22, rTop: 0.11, rBottom: 0.11, h: 0.22, d: 0.22, x: 0, y: 1.63, z: 0, color: '#6b7280', segments: 12 },
        options.yaw,
        options.pitch,
        scale,
        cx,
        cy,
        { x: hx, y: 0, z: 0 },
        0.5,
        null,
        0,
        2,
        0.1
      )
    );
  }

  const parts = getFurnitureParts(shape, dims, product.color_hex);
  const texImg = options.applyPhotoTexture ? options.photoImg : null;
  for (const part of parts) {
    allFaces.push(
      ...collectBoxFaces(part, options.yaw, options.pitch, scale, cx, cy, { x: 0, y: 0, z: 0 }, 1, texImg, 0, 0.54, 0.11)
    );
  }

  flushFaces(ctx, allFaces);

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

  flushFaces(
    ctx,
    collectBoxFaces(
      { w: slabW, h: 0.08, d: slabD, x: 0, y: -0.04, z: 0, color: '#24201d', finish: 'steel' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      3.5,
      0.1
    )
  );

  ctx.strokeStyle = 'rgba(234, 179, 8, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  for (let c = 0; c <= cols; c++) {
    const lx = (c - cols / 2) * spacingX;
    const a = projectPoint({ x: lx, y: 0.01, z: -slabD / 2 + 0.2 }, yaw, pitch, scale, cx, cy);
    const b = projectPoint({ x: lx, y: 0.01, z: slabD / 2 - 0.2 }, yaw, pitch, scale, cx, cy);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const hits: { product: ProductRecord; cx: number; cy: number; radius: number; depth: number }[] = [];
  const allFaces: RenderFace[] = [];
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

    allFaces.push(
      ...collectBoxFaces(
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
        },
        yaw,
        pitch,
        scale,
        cx,
        cy,
        { x, y: 0, z },
        1,
        null,
        0,
        1.4,
        0.12
      ),
      ...collectBoxFaces(
        { w: 2.58, h: 0.06, d: 0.14, x: 0, y: 0.11, z: 1.24, color: padBorder, finish: 'emissive' },
        yaw,
        pitch,
        scale,
        cx,
        cy,
        { x, y: 0, z },
        1,
        null,
        0,
        1.4,
        0.1
      )
    );

    if (showRacks) {
      const rackH = 2.05;
      [[-1.22, -1.22], [1.22, -1.22]].forEach(([rx, rz]) => {
        allFaces.push(
          ...collectBoxFaces(
            { w: 0.08, h: rackH, d: 0.08, x: rx!, y: rackH / 2 + 0.08, z: rz!, color: '#424752', finish: 'steel', metallic: true },
            yaw,
            pitch,
            scale,
            cx,
            cy,
            { x, y: 0, z },
            1,
            null,
            0,
            2,
            0.12
          )
        );
      });
      allFaces.push(
        ...collectBoxFaces(
          { w: 2.52, h: 0.07, d: 0.1, x: 0, y: rackH + 0.06, z: -1.22, color: '#d97706', finish: 'brass' },
          yaw,
          pitch,
          scale,
          cx,
          cy,
          { x, y: 0, z },
          1,
          null,
          0,
          1.4,
          0.12
        )
      );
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
    for (const p of parts) {
      allFaces.push(
        ...collectBoxFaces(p, yaw, pitch, scale, cx, cy, { x, y: 0.1, z }, 1, null, 0, 0.8, 0.1)
      );
    }

    const visualUnits = Math.min(8, Math.max(0, product.stock));
    if (visualUnits > 0) {
      allFaces.push(
        ...collectBoxFaces(
          { w: 1.0, h: 0.04, d: 0.28, x: -0.58, y: 0.12, z: -0.92, color: '#a17c52', finish: 'wood' },
          yaw,
          pitch,
          scale,
          cx,
          cy,
          { x, y: 0, z },
          1,
          null,
          0,
          1,
          0.1
        )
      );
    }
    for (let u = 0; u < visualUnits; u++) {
      allFaces.push(
        ...collectBoxFaces(
          {
            kind: 'bevel',
            w: 0.2,
            h: 0.15,
            d: 0.2,
            x: -0.94 + (u % 4) * 0.24,
            y: 0.21 + Math.floor(u / 4) * 0.16,
            z: -0.92,
            color: u < product.reserved ? '#3b82f6' : statusColor,
          },
          yaw,
          pitch,
          scale,
          cx,
          cy,
          { x, y: 0, z },
          1,
          null,
          0,
          1,
          0.12
        )
      );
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

  flushFaces(ctx, allFaces);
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
  const roomShellFaces: RenderFace[] = [
    ...collectBoxFaces(
      { w: roomWidthM, h: 0.08, d: roomDepthM, x: 0, y: -0.04, z: 0, color: palette.floor, finish: 'wood' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    ...collectBoxFaces(
      { w: roomWidthM, h: 2.35, d: 0.08, x: 0, y: 1.175, z: -roomDepthM / 2 - 0.04, color: palette.wallBack },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    ...collectBoxFaces(
      { w: 0.08, h: 2.35, d: roomDepthM, x: -roomWidthM / 2 - 0.04, y: 1.175, z: 0, color: palette.wallLeft },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    // Architectural baseboards (zócalos)
    ...collectBoxFaces(
      { w: roomWidthM, h: 0.1, d: 0.025, x: 0, y: 0.05, z: -roomDepthM / 2 + 0.012, color: '#ffffff' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    ...collectBoxFaces(
      { w: 0.025, h: 0.1, d: roomDepthM, x: -roomWidthM / 2 + 0.012, y: 0.05, z: 0, color: '#f3efe8' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    // Window frame + glass + mullion
    ...collectBoxFaces(
      { w: winW + 0.08, h: 1.13, d: 0.03, x: 0, y: 1.45, z: -roomDepthM / 2 + 0.01, color: '#453b34', finish: 'wood' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.1
    ),
    ...collectBoxFaces(
      { w: winW, h: 1.05, d: 0.02, x: 0, y: 1.45, z: -roomDepthM / 2 + 0.018, color: '#d7e9f7', finish: 'glass' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.1
    ),
    ...collectBoxFaces(
      { w: 0.03, h: 1.05, d: 0.03, x: 0, y: 1.45, z: -roomDepthM / 2 + 0.024, color: '#453b34' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    // Framed minimalist wall art on left wall
    ...collectBoxFaces(
      { w: 0.03, h: 0.72, d: 0.56, x: -roomWidthM / 2 + 0.015, y: 1.42, z: 0, color: '#3b2e26' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
    ...collectBoxFaces(
      { w: 0.02, h: 0.62, d: 0.46, x: -roomWidthM / 2 + 0.022, y: 1.42, z: 0, color: '#e8d7c3' },
      yaw,
      pitch,
      scale,
      cx,
      cy,
      { x: 0, y: 0, z: 0 },
      1,
      null,
      0,
      2,
      0.08
    ),
  ];
  flushFaces(ctx, roomShellFaces);

  // Subtle floor sunlight beam from window
  const sunPts = [
    projectPoint({ x: -winW / 2, y: 0.004, z: -roomDepthM / 2 + 0.1 }, yaw, pitch, scale, cx, cy),
    projectPoint({ x: winW / 2, y: 0.004, z: -roomDepthM / 2 + 0.1 }, yaw, pitch, scale, cx, cy),
    projectPoint({ x: winW * 0.68, y: 0.004, z: roomDepthM * 0.2 }, yaw, pitch, scale, cx, cy),
    projectPoint({ x: -winW * 0.45, y: 0.004, z: roomDepthM * 0.2 }, yaw, pitch, scale, cx, cy),
  ];
  ctx.save();
  ctx.fillStyle = 'rgba(255, 250, 232, 0.26)';
  ctx.beginPath();
  ctx.moveTo(sunPts[0]!.x, sunPts[0]!.y);
  sunPts.slice(1).forEach((pt) => ctx.lineTo(pt.x, pt.y));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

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

  const hits: { uid: string; cx: number; cy: number; radius: number }[] = [];
  const furnitureFaces: RenderFace[] = [];
  const tags: { x: number; y: number; text: string; border: string }[] = [];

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
      ctx.save();
      ctx.strokeStyle = hasIssue ? '#ef4444' : '#b4532a';
      ctx.fillStyle = hasIssue ? 'rgba(239,68,68,0.16)' : 'rgba(180,83,42,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(corners[0]!.x, corners[0]!.y);
      corners.slice(1).forEach((c) => ctx.lineTo(c.x, c.y));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const parts = getFurnitureParts(shape, dims, entry.product.color_hex);
    for (const p of parts) {
      furnitureFaces.push(
        ...collectBoxFaces(p, yaw, pitch, scale, cx, cy, { x: entry.x, y: 0, z: entry.z }, 1, null, worldRotRad, 0.55, 0.1)
      );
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

  flushFaces(ctx, furnitureFaces);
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
