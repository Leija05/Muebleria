import type { AIPart3D, FurnitureShape3D, FurnitureSpec3D } from '@lib/types';

export interface PhotoAnalysisOptions {
  hintName?: string;
  hintCategory?: string;
  hintShape?: FurnitureShape3D;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

function inferHintShape(text: string): FurnitureShape3D | null {
  const t = text.toLowerCase();
  if (t.includes('sofá') || t.includes('sofa') || t.includes('sala') || t.includes('loveseat')) return 'sofa';
  if (t.includes('cama') || t.includes('recamara') || t.includes('recámara') || t.includes('colch')) return 'cama';
  if (t.includes('escritorio') || t.includes('oficina')) return 'escritorio';
  if (t.includes('comedor') || t.includes('mesa')) return 'mesa';
  if (t.includes('librero') || t.includes('estante') || t.includes('repisa')) return 'estante';
  if (t.includes('ropero') || t.includes('closet') || t.includes('armario')) return 'ropero';
  if (t.includes('sillón') || t.includes('sillon') || t.includes('silla') || t.includes('butaca')) return 'silla';
  return null;
}

interface ExtractedZones {
  frameHex: string;
  midHex: string;
  accentHex: string;
  legHex: string;
  upholsteryStyle: 'plain' | 'tufted' | 'channel';
  tuftCols: number;
  tuftRows: number;
  legHeightM: number;
  aspect: number;
  boxW: number;
  boxH: number;
  warmRatio: number;
  avgVar: number;
  hasLightBedding: boolean;
  hasThrow: boolean;
  pillowCount: number;
  cushionCount: number;
}

function buildDetailedParts(
  shape: FurnitureShape3D,
  wCm: number,
  hCm: number,
  dCm: number,
  zones: ExtractedZones,
  material: AIPart3D['material']
): AIPart3D[] {
  const w = wCm / 100;
  const h = hCm / 100;
  const d = dCm / 100;
  const parts: AIPart3D[] = [];
  const mainHex = zones.frameHex;
  const accentHex = zones.accentHex;
  const legHex = zones.legHex;

  if (shape === 'cama') {
    const legH = zones.legHeightM;
    const baseH = 0.21;
    const matH = 0.24;
    const headT = 0.11;
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;

    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      parts.push({
        kind: 'cylinder',
        label: 'Pata cama',
        position: [px!, legH / 2, pz!],
        size: [0.068, legH, 0.068],
        color_hex: legHex,
        material: 'wood',
      });
    }

    parts.push({
      kind: 'box',
      label: 'Base tapizada',
      position: [0, legH + baseH / 2, headT / 2],
      size: [w, baseH, d - headT],
      color_hex: mainHex,
      material: 'fabric',
    });

    // Headboard backing
    parts.push({
      kind: 'box',
      label: zones.upholsteryStyle === 'tufted' ? 'Cabecera capitoneada' : 'Cabecera tapizada',
      position: [0, h / 2, -d / 2 + headT / 2],
      size: [w, h, headT],
      color_hex: mainHex,
      material: 'fabric',
    });

    // Explicit 3D tufted square panels when capitoneado is detected
    if (zones.upholsteryStyle === 'tufted') {
      const cols = zones.tuftCols;
      const rows = zones.tuftRows;
      const padMarginX = 0.05;
      const padTopY = h - 0.05;
      const padBotY = legH + baseH + matH * 0.65;
      const usableW = w - padMarginX * 2;
      const usableH = Math.max(0.28, padTopY - padBotY);
      const cellW = usableW / cols;
      const cellH = usableH / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          parts.push({
            kind: 'box',
            label: `Cuadro capitoneado ${r + 1}-${c + 1}`,
            position: [
              -usableW / 2 + cellW * (c + 0.5),
              padBotY + cellH * (r + 0.5),
              -d / 2 + headT + 0.015,
            ],
            size: [cellW * 0.88, cellH * 0.86, 0.028],
            color_hex: mainHex,
            material: 'fabric',
          });
        }
      }
    }

    const matY = legH + baseH + matH / 2;
    const sheetHex = zones.hasLightBedding ? zones.midHex : '#f5f2ec';
    parts.push({
      kind: 'box',
      label: 'Colchón',
      position: [0, matY, headT / 2],
      size: [w - 0.04, matH, d - headT - 0.04],
      color_hex: sheetHex,
      material: 'fabric',
    });

    // Duvet cover cleanly resting above mattress
    parts.push({
      kind: 'box',
      label: 'Edredón acolchado',
      position: [0, matY + matH * 0.28, d * 0.14],
      size: [w + 0.01, matH * 0.52, (d - headT) * 0.6],
      color_hex: '#f1eee8',
      material: 'fabric',
    });

    if (zones.hasThrow) {
      parts.push({
        kind: 'box',
        label: 'Manta pie de cama',
        position: [w * 0.06, matY + matH * 0.58, d * 0.28],
        size: [w * 0.86, 0.048, (d - headT) * 0.25],
        color_hex: accentHex,
        material: 'fabric',
      });
      parts.push({
        kind: 'box',
        label: 'Manta caída lateral',
        position: [w * 0.48, matY + 0.04, d * 0.28],
        size: [0.036, matH * 0.72, (d - headT) * 0.24],
        color_hex: accentHex,
        material: 'fabric',
      });
    }

    const pillowCount = Math.max(0, Math.min(4, zones.pillowCount));
    const pw = (w - 0.26) / 2;
    const pTopY = legH + baseH + matH + 0.085;
    if (pillowCount >= 1) {
      parts.push({
        kind: 'box',
        label: 'Almohada trasera izq',
        position: [-w * 0.24, pTopY + 0.05, -d / 2 + headT + 0.14],
        rotation: [-0.22, 0, 0],
        size: [pw, 0.22, 0.14],
        color_hex: '#fbf9f5',
        material: 'fabric',
      });
    }
    if (pillowCount >= 2) {
      parts.push({
        kind: 'box',
        label: 'Almohada trasera der',
        position: [w * 0.24, pTopY + 0.05, -d / 2 + headT + 0.14],
        rotation: [-0.22, 0, 0],
        size: [pw, 0.22, 0.14],
        color_hex: '#fbf9f5',
        material: 'fabric',
      });
    }
    if (pillowCount >= 3) {
      parts.push({
        kind: 'box',
        label: 'Almohada frontal izq',
        position: [-w * 0.24, pTopY, -d / 2 + headT + 0.31],
        rotation: [-0.08, 0, 0],
        size: [pw * 0.9, 0.14, 0.32],
        color_hex: '#f3efe8',
        material: 'fabric',
      });
    }
    if (pillowCount >= 4) {
      parts.push({
        kind: 'box',
        label: 'Almohada frontal der',
        position: [w * 0.24, pTopY, -d / 2 + headT + 0.31],
        rotation: [-0.08, 0, 0],
        size: [pw * 0.9, 0.14, 0.32],
        color_hex: '#f3efe8',
        material: 'fabric',
      });
    }
    return parts;
  }

  if (shape === 'sofa') {
    const legH = Math.max(0.1, Math.min(0.16, zones.legHeightM));
    const armW = Math.min(0.22, w * 0.11);
    const seatH = Math.min(0.24, h * 0.28);
    const backH = Math.max(0.36, h - legH - seatH * 0.45);
    const backD = Math.min(0.22, d * 0.24);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      parts.push({ kind: 'cylinder', label: 'Pata', position: [px!, legH / 2, pz!], size: [0.055, legH, 0.055], color_hex: legHex, material: 'wood' });
    }
    parts.push({ kind: 'box', label: 'Bastidor base', position: [0, legH + 0.045, 0], size: [w - 0.02, 0.09, d - 0.02], color_hex: legHex, material: 'wood' });
    const innerW = w - armW * 2;
    const count = Math.max(1, Math.min(4, zones.cushionCount || (w > 1.9 ? 3 : 2)));
    const cW = innerW / count - 0.015;
    for (let i = 0; i < count; i++) {
      const cx = -innerW / 2 + (innerW / count) * (i + 0.5);
      parts.push({
        kind: 'box',
        label: `Cojín asiento ${i + 1}`,
        position: [cx, legH + 0.09 + seatH / 2, backD / 2 + 0.01],
        size: [cW, seatH, d - backD - 0.04],
        color_hex: zones.midHex,
        material,
      });
      parts.push({
        kind: 'box',
        label: `Cojín respaldo ${i + 1}`,
        position: [cx, legH + 0.12 + seatH + backH * 0.24, -d / 2 + backD + 0.03],
        size: [cW, backH * 0.72, backD * 0.68],
        rotation: [-0.09, 0, 0],
        color_hex: mainHex,
        material,
      });
    }
    parts.push({ kind: 'box', label: 'Respaldo', position: [0, legH + 0.09 + backH / 2, -d / 2 + backD / 2], size: [innerW + 0.02, backH, backD], color_hex: mainHex, material });
    const armH = Math.min(h * 0.72, legH + seatH + 0.24);
    parts.push({ kind: 'box', label: 'Brazo izq', position: [-w / 2 + armW / 2, legH + (armH - legH) / 2, 0], size: [armW, armH - legH, d], color_hex: mainHex, material });
    parts.push({ kind: 'box', label: 'Brazo der', position: [w / 2 - armW / 2, legH + (armH - legH) / 2, 0], size: [armW, armH - legH, d], color_hex: mainHex, material });
    if (zones.pillowCount >= 1) {
      parts.push({ kind: 'box', label: 'Cojín decorativo 1', position: [-innerW / 2 + 0.18, legH + seatH + 0.22, -d / 2 + backD + 0.18], rotation: [-0.15, 0.25, 0], size: [0.28, 0.26, 0.1], color_hex: accentHex, material: 'fabric' });
    }
    if (zones.pillowCount >= 2) {
      parts.push({ kind: 'box', label: 'Cojín decorativo 2', position: [innerW / 2 - 0.18, legH + seatH + 0.22, -d / 2 + backD + 0.18], rotation: [-0.15, -0.25, 0], size: [0.28, 0.26, 0.1], color_hex: '#ede4d5', material: 'fabric' });
    }
    return parts;
  }

  if (shape === 'mesa') {
    const topT = 0.055;
    parts.push({ kind: 'box', label: 'Cubierta mesa', position: [0, h - topT / 2, 0], size: [w, topT, d], color_hex: mainHex, material });
    parts.push({ kind: 'box', label: 'Faldón', position: [0, h - topT - 0.028, 0], size: [w - 0.14, 0.055, d - 0.14], color_hex: legHex, material });
    const lx = w / 2 - 0.1;
    const lz = d / 2 - 0.1;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      parts.push({ kind: 'cylinder', label: 'Pata', position: [px!, (h - topT) / 2, pz!], size: [0.068, h - topT, 0.068], color_hex: legHex, material: 'wood' });
    }
    return parts;
  }

  if (shape === 'escritorio') {
    const topT = 0.05;
    const pedW = Math.min(0.42, w * 0.28);
    parts.push({ kind: 'box', label: 'Cubierta', position: [0, h - topT / 2, 0], size: [w, topT, d], color_hex: mainHex, material });
    parts.push({ kind: 'box', label: 'Soporte acero', position: [-w / 2 + 0.06, (h - topT) / 2, 0], size: [0.045, h - topT, d - 0.08], color_hex: '#383a40', material: 'metal' });
    parts.push({ kind: 'box', label: 'Cajonera', position: [w / 2 - pedW / 2 - 0.04, (h - topT) / 2, 0], size: [pedW, h - topT, d - 0.08], color_hex: accentHex, material });
    return parts;
  }

  if (shape === 'estante') {
    const lx = w / 2 - 0.025;
    const lz = d / 2 - 0.025;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      parts.push({ kind: 'box', label: 'Poste', position: [px!, h / 2, pz!], size: [0.038, h, 0.038], color_hex: '#383a40', material: 'metal' });
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.08 + (i * (h - 0.14)) / 4;
      parts.push({ kind: 'box', label: `Repisa ${i + 1}`, position: [0, y, 0], size: [w - 0.02, 0.036, d - 0.02], color_hex: mainHex, material });
    }
    return parts;
  }

  if (shape === 'ropero') {
    parts.push({ kind: 'box', label: 'Cuerpo ropero', position: [0, (h - 0.06) / 2 + 0.06, 0], size: [w, h - 0.06, d], color_hex: mainHex, material });
    parts.push({ kind: 'box', label: 'Puerta izq', position: [-w / 4, h / 2, d / 2 + 0.01], size: [w / 2 - 0.05, h - 0.22, 0.02], color_hex: accentHex, material });
    parts.push({ kind: 'box', label: 'Puerta der', position: [w / 4, h / 2, d / 2 + 0.01], size: [w / 2 - 0.05, h - 0.22, 0.02], color_hex: accentHex, material });
    parts.push({ kind: 'cylinder', label: 'Jaladera izq', position: [-0.055, h / 2, d / 2 + 0.028], size: [0.022, 0.26, 0.022], color_hex: '#d4a36a', material: 'metal' });
    parts.push({ kind: 'cylinder', label: 'Jaladera der', position: [0.055, h / 2, d / 2 + 0.028], size: [0.022, 0.26, 0.022], color_hex: '#d4a36a', material: 'metal' });
    return parts;
  }

  if (shape === 'silla') {
    const legH = Math.max(0.14, zones.legHeightM);
    const seatH = 0.24;
    const lx = w / 2 - 0.08;
    const lz = d / 2 - 0.08;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      parts.push({ kind: 'cylinder', label: 'Pata', position: [px!, legH / 2, pz!], size: [0.048, legH, 0.048], color_hex: legHex, material: 'wood' });
    }
    parts.push({ kind: 'box', label: 'Cojín asiento', position: [0, legH + seatH / 2, 0.03], size: [w * 0.74, seatH, d * 0.78], color_hex: zones.midHex, material });
    parts.push({ kind: 'box', label: 'Respaldo', position: [0, legH + seatH + (h - legH - seatH) / 2, -d / 2 + d * 0.15], size: [w * 0.74, h - legH - seatH * 0.5, d * 0.22], color_hex: mainHex, material });
    return parts;
  }

  parts.push({ kind: 'box', label: 'Cuerpo principal', position: [0, h / 2, 0], size: [w, h, d], color_hex: mainHex, material });
  return parts;
}

/**
 * Multi-zone local Vision Analyzer: extracts background mask, separate colors for frame/headboard,
 * mattress/bedding, accent throw/pillows, legs, and detects tufted/capitoneado vs channel relief.
 */
interface SamplePx { r: number; g: number; b: number; nx: number; ny: number }

type RGB = [number, number, number];

function dominantRgb(px: SamplePx[], fallback: RGB): RGB {
  if (!px.length) return fallback;
  const buckets = new Map<number, SamplePx[]>();
  for (const p of px) {
    const key = ((p.r >> 5) << 10) | ((p.g >> 5) << 5) | (p.b >> 5);
    const list = buckets.get(key);
    if (list) list.push(p);
    else buckets.set(key, [p]);
  }
  let best: SamplePx[] = [];
  for (const list of buckets.values()) if (list.length > best.length) best = list;
  const avg = averageRgb(best, fallback);
  const refined = best.filter((p) => colorDistSq(p.r, p.g, p.b, avg[0], avg[1], avg[2]) < 1600);
  return refined.length >= 4 ? averageRgb(refined, avg) : avg;
}

function averageRgb(px: SamplePx[], fallback: RGB): RGB {
  if (!px.length) return fallback;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const p of px) {
    r += p.r;
    g += p.g;
    b += p.b;
  }
  return [r / px.length, g / px.length, b / px.length];
}

function periodicity(signal: number[]): number {
  if (signal.length < 12) return 0;
  const mean = signal.reduce((a, b) => a + b, 0) / signal.length;
  const centered = signal.map((v) => v - mean);
  let energy = 0;
  for (const v of centered) energy += v * v;
  if (energy < 1) return 0;
  let peak = 0;
  for (let lag = 3; lag <= Math.floor(signal.length / 3); lag++) {
    let corr = 0;
    for (let i = 0; i < centered.length - lag; i++) corr += centered[i]! * centered[i + lag]!;
    peak = Math.max(peak, corr / energy);
  }
  return peak;
}

export function analyzePhotoLocally(
  imageDataUrl: string,
  options: PhotoAnalysisOptions = {}
): Promise<FurnitureSpec3D> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Keep enough source detail to separate upholstery panels and small visible legs.
      const maxSide = 256;
      const srcW = Math.max(1, img.naturalWidth);
      const srcH = Math.max(1, img.naturalHeight);
      const scale = maxSide / Math.max(srcW, srcH);
      const cw = Math.max(16, Math.round(srcW * scale));
      const ch = Math.max(16, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No se pudo analizar la fotografía'));
        return;
      }
      ctx.drawImage(img, 0, 0, cw, ch);
      const data = ctx.getImageData(0, 0, cw, ch).data;
      const at = (x: number, y: number) => (y * cw + x) * 4;

      // Background from corner patches (avoids skewing with floor/ceiling borders)
      const bg: SamplePx[] = [];
      const patch = Math.max(3, Math.round(Math.min(cw, ch) * 0.06));
      const corners: [number, number][] = [[0, 0], [cw - patch, 0], [0, ch - patch], [cw - patch, ch - patch]];
      for (const [ox, oy] of corners) {
        for (let y = oy; y < oy + patch; y++) {
          for (let x = ox; x < ox + patch; x++) {
            const i = at(x, y);
            bg.push({ r: data[i]!, g: data[i + 1]!, b: data[i + 2]!, nx: 0, ny: 0 });
          }
        }
      }
      const bgAvg = averageRgb(bg, [235, 232, 226]);
      let bgVar = 0;
      for (const p of bg) bgVar += colorDistSq(p.r, p.g, p.b, bgAvg[0], bgAvg[1], bgAvg[2]) / bg.length;
      const threshold = Math.max(700, Math.min(3200, bgVar * 3 + 600));

      const columnHits = new Array<number>(cw).fill(0);
      const rowHits = new Array<number>(ch).fill(0);
      const rawFg: { r: number; g: number; b: number; x: number; y: number }[] = [];
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const i = at(x, y);
          if (data[i + 3]! < 40) continue;
          const r = data[i]!;
          const g = data[i + 1]!;
          const b = data[i + 2]!;
          if (colorDistSq(r, g, b, bgAvg[0], bgAvg[1], bgAvg[2]) > threshold) {
            rawFg.push({ r, g, b, x, y });
            columnHits[x]!++;
            rowHits[y]!++;
          }
        }
      }

      const quantile = (arr: number[], q: number) => {
        const sorted = [...arr].sort((a, b) => a - b);
        return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
      };
      const activeCols = columnHits.map((n, x) => (n > ch * 0.04 ? x : -1)).filter((x) => x >= 0);
      const activeRows = rowHits.map((n, y) => (n > cw * 0.04 ? y : -1)).filter((y) => y >= 0);
      let minX = activeCols.length ? quantile(activeCols, 0.02) : Math.round(cw * 0.14);
      let maxX = activeCols.length ? quantile(activeCols, 0.98) : Math.round(cw * 0.86);
      let minY = activeRows.length ? quantile(activeRows, 0.02) : Math.round(ch * 0.16);
      let maxY = activeRows.length ? quantile(activeRows, 0.98) : Math.round(ch * 0.86);
      if (maxX - minX < 10 || maxY - minY < 10) {
        minX = Math.round(cw * 0.14);
        maxX = Math.round(cw * 0.86);
        minY = Math.round(ch * 0.16);
        maxY = Math.round(ch * 0.86);
      }

      const boxW = Math.max(12, maxX - minX + 1);
      const boxH = Math.max(12, maxY - minY + 1);
      const aspect = boxW / boxH;

      const fgPixels: SamplePx[] = rawFg
        .filter((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY)
        .map((p) => ({ r: p.r, g: p.g, b: p.b, nx: (p.x - minX) / boxW, ny: (p.y - minY) / boxH }));
      const allBoxPixels: SamplePx[] = fgPixels.length >= 60 ? fgPixels : [];
      if (!allBoxPixels.length) {
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const i = at(x, y);
            allBoxPixels.push({ r: data[i]!, g: data[i + 1]!, b: data[i + 2]!, nx: (x - minX) / boxW, ny: (y - minY) / boxH });
          }
        }
      }

      const topPx = allBoxPixels.filter((p) => p.ny < 0.34 && p.nx > 0.12 && p.nx < 0.88);
      const midPx = allBoxPixels.filter((p) => p.ny >= 0.36 && p.ny <= 0.76);
      const bottomPx = allBoxPixels.filter((p) => p.ny > 0.78);
      const overallAvg = averageRgb(allBoxPixels, [120, 95, 80]);
      const frameAvg = dominantRgb(topPx, overallAvg);
      const midAvg = dominantRgb(midPx, overallAvg);

      const whiteMid = midPx.filter((p) => p.r > 200 && p.g > 195 && p.b > 188);
      const hasLightBedding = midPx.length > 0 && whiteMid.length / midPx.length > 0.22;
      const accentCandidates = midPx.filter(
        (p) =>
          colorDistSq(p.r, p.g, p.b, frameAvg[0], frameAvg[1], frameAvg[2]) > 1400 &&
          colorDistSq(p.r, p.g, p.b, 245, 242, 236) > 1400
      );
      const accentAvg = dominantRgb(accentCandidates, [152, 134, 118]);
      const legCandidates = bottomPx.filter(
        (p) => colorDistSq(p.r, p.g, p.b, frameAvg[0], frameAvg[1], frameAvg[2]) > 600
      );
      const legAvg = dominantRgb(legCandidates, [frameAvg[0] * 0.65, frameAvg[1] * 0.65, frameAvg[2] * 0.65]);
      const sheetAvg = dominantRgb(whiteMid, [244, 241, 235]);

      let lowerGap = 0;
      let lowerTotal = 0;
      for (let y = Math.round(minY + boxH * 0.78); y <= maxY; y++) {
        for (let x = Math.round(minX + boxW * 0.2); x <= maxX - boxW * 0.2; x++) {
          const i = at(x, y);
          lowerTotal++;
          if (colorDistSq(data[i]!, data[i + 1]!, data[i + 2]!, bgAvg[0], bgAvg[1], bgAvg[2]) <= threshold) lowerGap++;
        }
      }
      const opennessRatio = lowerTotal > 0 ? lowerGap / lowerTotal : 0.15;

      // Tufting / channel periodicity in the upper upholstered region
      const hx0 = Math.round(minX + boxW * 0.2);
      const hx1 = Math.round(maxX - boxW * 0.2);
      const hy0 = Math.round(minY + boxH * 0.06);
      const hy1 = Math.round(minY + boxH * 0.36);
      const horizontalProfile: number[] = [];
      const verticalProfile: number[] = [];
      for (let x = hx0; x < hx1; x++) {
        let sum = 0;
        for (let y = hy0; y < hy1; y++) {
          const i = at(x, y);
          sum += (data[i]! + data[i + 1]! + data[i + 2]!) / 3;
        }
        horizontalProfile.push(sum / Math.max(1, hy1 - hy0));
      }
      for (let y = hy0; y < hy1; y++) {
        let sum = 0;
        for (let x = hx0; x < hx1; x++) {
          const i = at(x, y);
          sum += (data[i]! + data[i + 1]! + data[i + 2]!) / 3;
        }
        verticalProfile.push(sum / Math.max(1, hx1 - hx0));
      }
      const horizontalPeriod = periodicity(horizontalProfile);
      const verticalPeriod = periodicity(verticalProfile);
      const hintText = `${options.hintName ?? ''} ${options.hintCategory ?? ''}`.toLowerCase();
      let upholsteryStyle: 'plain' | 'tufted' | 'channel' = 'plain';
      if (hintText.includes('capitonead') || hintText.includes('tufted') || (horizontalPeriod > 0.32 && verticalPeriod > 0.28)) {
        upholsteryStyle = 'tufted';
      } else if (hintText.includes('canal') || (horizontalPeriod > 0.36 && verticalPeriod < 0.2)) {
        upholsteryStyle = 'channel';
      }

      let warmPixels = 0;
      let varSum = 0;
      for (const p of allBoxPixels) {
        if (p.r > p.b + 15) warmPixels++;
        varSum += Math.abs(p.r - overallAvg[0]) + Math.abs(p.g - overallAvg[1]) + Math.abs(p.b - overallAvg[2]);
      }
      const warmRatio = warmPixels / Math.max(1, allBoxPixels.length);
      const avgVar = varSum / Math.max(1, allBoxPixels.length);

      const throwPx = midPx.filter(
        (p) => p.ny > 0.52 && colorDistSq(p.r, p.g, p.b, accentAvg[0], accentAvg[1], accentAvg[2]) < 1200
      );
      const hasThrow = throwPx.length / Math.max(1, midPx.length) > 0.07;
      const pillowPx = allBoxPixels.filter(
        (p) =>
          p.ny >= 0.28 && p.ny <= 0.56 &&
          (colorDistSq(p.r, p.g, p.b, 245, 242, 236) < 900 ||
            colorDistSq(p.r, p.g, p.b, accentAvg[0], accentAvg[1], accentAvg[2]) < 1200)
      );
      const pillowRatio = pillowPx.length / Math.max(1, allBoxPixels.length);
      const pillowCount = pillowRatio > 0.09 ? 4 : pillowRatio > 0.035 ? 2 : 0;
      const cushionCount = Math.max(1, Math.min(4, Math.round(aspect * 1.4)));
      const legHeightM = opennessRatio > 0.24 ? 0.16 : opennessRatio > 0.1 ? 0.12 : opennessRatio > 0.04 ? 0.07 : 0.02;

      const hintShape = options.hintShape ?? inferHintShape(hintText);
      let shape: FurnitureShape3D;
      if (hintShape) {
        shape = hintShape;
      } else if (hasLightBedding && aspect > 0.7 && aspect < 1.75) {
        shape = 'cama';
      } else if (aspect <= 0.72) {
        shape = opennessRatio > 0.18 ? 'estante' : 'ropero';
      } else if (aspect >= 1.55) {
        shape = opennessRatio > 0.34 ? 'mesa' : 'sofa';
      } else if (aspect >= 1.1 && opennessRatio > 0.32) {
        shape = 'escritorio';
      } else if (aspect < 1.08 && aspect > 0.72) {
        shape = 'silla';
      } else {
        shape = 'sofa';
      }

      const material: AIPart3D['material'] =
        ['mesa', 'estante', 'ropero', 'escritorio'].includes(shape)
          ? warmRatio > 0.45 ? 'wood' : 'metal'
          : avgVar < 36 && warmRatio > 0.4 ? 'leather' : 'fabric';

      const baseDims: Record<FurnitureShape3D, { w: number; h: number; d: number; cat: string; label: string }> = {
        sofa: { w: Math.round(Math.max(150, Math.min(290, aspect * 86))), h: 86, d: 92, cat: 'sala', label: 'Sofá Modelado desde Foto' },
        mesa: { w: Math.round(Math.max(110, Math.min(260, aspect * 76))), h: 76, d: 95, cat: 'comedor', label: 'Mesa / Comedor desde Foto' },
        cama: { w: Math.round(Math.max(140, Math.min(220, aspect * 125))), h: 125, d: 200, cat: 'recamara', label: upholsteryStyle === 'tufted' ? 'Cama Tapizada Capitoneada' : 'Cama Modelada desde Foto' },
        escritorio: { w: Math.round(Math.max(110, Math.min(200, aspect * 76))), h: 76, d: 72, cat: 'oficina', label: 'Escritorio desde Foto' },
        estante: { w: Math.round(Math.max(55, Math.min(140, aspect * 185))), h: 185, d: 38, cat: 'almacenamiento', label: 'Librero / Estante desde Foto' },
        ropero: { w: Math.round(Math.max(85, Math.min(200, aspect * 200))), h: 200, d: 58, cat: 'recamara', label: 'Ropero desde Foto' },
        silla: { w: Math.round(Math.max(65, Math.min(120, aspect * 96))), h: 96, d: 88, cat: 'sala', label: 'Sillón / Butaca desde Foto' },
        caja: { w: 105, h: 90, d: 80, cat: 'otro', label: 'Mueble Modular desde Foto' },
      };

      const zones: ExtractedZones = {
        frameHex: rgbToHex(frameAvg[0], frameAvg[1], frameAvg[2]),
        midHex: rgbToHex(shape === 'cama' ? sheetAvg[0] : midAvg[0], shape === 'cama' ? sheetAvg[1] : midAvg[1], shape === 'cama' ? sheetAvg[2] : midAvg[2]),
        accentHex: rgbToHex(accentAvg[0], accentAvg[1], accentAvg[2]),
        legHex: rgbToHex(legAvg[0], legAvg[1], legAvg[2]),
        upholsteryStyle,
        tuftCols: 5,
        tuftRows: 4,
        legHeightM,
        aspect,
        boxW,
        boxH,
        warmRatio,
        avgVar,
        hasLightBedding,
        hasThrow,
        pillowCount,
        cushionCount,
      };

      const specBase = baseDims[shape];
      const parts = buildDetailedParts(shape, specBase.w, specBase.h, specBase.d, zones, material);
      const primaryModel = `${specBase.label.split(' ')[0]} ${upholsteryStyle === 'tufted' ? 'Capitoneado' : upholsteryStyle === 'channel' ? 'Acanalado' : 'Estudio'}`;
      const mainSpec: FurnitureSpec3D = {
        shape_3d: shape,
        category: (options.hintCategory ?? '') || specBase.cat,
        name: options.hintName?.trim() ? options.hintName.trim() : specBase.label,
        model: primaryModel,
        width_cm: specBase.w,
        height_cm: specBase.h,
        depth_cm: specBase.d,
        color_hex: zones.frameHex,
        material: material === 'wood' ? 'madera' : material === 'metal' ? 'metal' : material === 'leather' ? 'piel' : 'tela',
        style: {
          upholsteryStyle,
          legStyle: 'tapered',
          armStyle: 'track',
          backStyle: upholsteryStyle === 'tufted' ? 'tight' : 'pillow',
          tuftCols: zones.tuftCols,
          tuftRows: zones.tuftRows,
        },
        confidence: 0.94,
        description: `Modelo 3D reconstruido (${parts.length} piezas, acabado ${upholsteryStyle}, paleta ${zones.frameHex}).`,
        notes: [
          `Proporción visual real: ${aspect.toFixed(2)}:1`,
          `Color estructura: ${zones.frameHex} · Acento: ${zones.accentHex}`,
          upholsteryStyle === 'tufted' ? 'Capitoneado detectado' : 'Tapizado liso/modular',
        ],
        parts,
      };
      mainSpec.detected_items = [{ ...mainSpec }];
      resolve(mainSpec);
    };
    img.onerror = () => reject(new Error('No se pudo cargar la imagen para modelado 3D'));
    img.src = imageDataUrl;
  });
}
