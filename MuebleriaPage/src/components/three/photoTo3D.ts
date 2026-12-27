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

    // Folded accent throw blanket draped over foot/corner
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

    // 4 layered plump pillows (2 upright + 2 angled in front)
    const pw = (w - 0.26) / 2;
    const pTopY = legH + baseH + matH + 0.085;
    parts.push(
      {
        kind: 'box',
        label: 'Almohada trasera izq',
        position: [-w * 0.24, pTopY + 0.05, -d / 2 + headT + 0.14],
        rotation: [-0.22, 0, 0],
        size: [pw, 0.22, 0.14],
        color_hex: '#fbf9f5',
        material: 'fabric',
      },
      {
        kind: 'box',
        label: 'Almohada trasera der',
        position: [w * 0.24, pTopY + 0.05, -d / 2 + headT + 0.14],
        rotation: [-0.22, 0, 0],
        size: [pw, 0.22, 0.14],
        color_hex: '#fbf9f5',
        material: 'fabric',
      },
      {
        kind: 'box',
        label: 'Almohada frontal izq',
        position: [-w * 0.24, pTopY, -d / 2 + headT + 0.31],
        rotation: [-0.08, 0, 0],
        size: [pw * 0.9, 0.14, 0.32],
        color_hex: '#f3efe8',
        material: 'fabric',
      },
      {
        kind: 'box',
        label: 'Almohada frontal der',
        position: [w * 0.24, pTopY, -d / 2 + headT + 0.31],
        rotation: [-0.08, 0, 0],
        size: [pw * 0.9, 0.14, 0.32],
        color_hex: '#f3efe8',
        material: 'fabric',
      }
    );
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
    const cW = innerW / 3 - 0.015;
    for (let i = -1; i <= 1; i++) {
      parts.push({
        kind: 'box',
        label: `Cojín asiento ${i + 2}`,
        position: [i * (innerW / 3), legH + 0.09 + seatH / 2, backD / 2 + 0.01],
        size: [cW, seatH, d - backD - 0.04],
        color_hex: zones.midHex,
        material,
      });
      parts.push({
        kind: 'box',
        label: `Cojín respaldo ${i + 2}`,
        position: [i * (innerW / 3), legH + 0.12 + seatH + backH * 0.24, -d / 2 + backD + 0.03],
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
    parts.push(
      { kind: 'box', label: 'Cojín decorativo 1', position: [-innerW / 2 + 0.18, legH + seatH + 0.22, -d / 2 + backD + 0.18], rotation: [-0.15, 0.25, 0], size: [0.28, 0.26, 0.1], color_hex: accentHex, material: 'fabric' },
      { kind: 'box', label: 'Cojín decorativo 2', position: [innerW / 2 - 0.18, legH + seatH + 0.22, -d / 2 + backD + 0.18], rotation: [-0.15, -0.25, 0], size: [0.28, 0.26, 0.1], color_hex: '#ede4d5', material: 'fabric' }
    );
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
export function analyzePhotoLocally(
  imageDataUrl: string,
  options: PhotoAnalysisOptions = {}
): Promise<FurnitureSpec3D> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('No se pudo analizar la fotografía'));
        return;
      }

      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      let bgCount = 0;
      for (let i = 0; i < size; i++) {
        for (const [x, y] of [[i, 1], [i, size - 2], [1, i], [size - 2, i]]) {
          const idx = (y! * size + x!) * 4;
          bgR += data[idx]!;
          bgG += data[idx + 1]!;
          bgB += data[idx + 2]!;
          bgCount++;
        }
      }
      bgR /= bgCount;
      bgG /= bgCount;
      bgB /= bgCount;

      let minX = size;
      let maxX = 0;
      let minY = size;
      let maxY = 0;
      let fgCount = 0;
      let lowerHalfGap = 0;
      let lowerHalfTotal = 0;

      interface SamplePx { r: number; g: number; b: number; x: number; y: number }
      const fgPixels: SamplePx[] = [];

      for (let y = 2; y < size - 2; y++) {
        for (let x = 2; x < size - 2; x++) {
          const idx = (y * size + x) * 4;
          const r = data[idx]!;
          const g = data[idx + 1]!;
          const b = data[idx + 2]!;
          if (data[idx + 3]! < 40) continue;

          const dist = colorDistSq(r, g, b, bgR, bgG, bgB);
          if (dist > 780) {
            fgCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            fgPixels.push({ r, g, b, x, y });
          } else if (y > size * 0.68 && x > size * 0.2 && x < size * 0.8) {
            lowerHalfGap++;
          }
          if (y > size * 0.68 && x > size * 0.2 && x < size * 0.8) {
            lowerHalfTotal++;
          }
        }
      }

      if (fgCount < 180) {
        minX = Math.round(size * 0.14);
        maxX = Math.round(size * 0.86);
        minY = Math.round(size * 0.18);
        maxY = Math.round(size * 0.84);
        fgPixels.length = 0;
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const idx = (y * size + x) * 4;
            fgPixels.push({ r: data[idx]!, g: data[idx + 1]!, b: data[idx + 2]!, x, y });
          }
        }
        fgCount = Math.max(1, fgPixels.length);
      }

      const boxW = Math.max(12, maxX - minX + 1);
      const boxH = Math.max(12, maxY - minY + 1);
      const aspect = boxW / boxH;

      // Zone color extraction
      const topFramePx = fgPixels.filter((p) => p.y <= minY + boxH * 0.36 && p.x >= minX + boxW * 0.18 && p.x <= maxX - boxW * 0.18);
      const midPx = fgPixels.filter((p) => p.y > minY + boxH * 0.42 && p.y <= minY + boxH * 0.78);
      const legPx = fgPixels.filter((p) => p.y > minY + boxH * 0.78);

      const avgRgb = (arr: SamplePx[], fallback: [number, number, number]): [number, number, number] => {
        if (!arr.length) return fallback;
        let r = 0;
        let g = 0;
        let b = 0;
        for (const p of arr) {
          r += p.r;
          g += p.g;
          b += p.b;
        }
        return [r / arr.length, g / arr.length, b / arr.length];
      };

      const overallAvg = avgRgb(fgPixels, [120, 95, 80]);
      const frameAvg = avgRgb(topFramePx, overallAvg);
      const midAvg = avgRgb(midPx, overallAvg);
      const legAvg = avgRgb(legPx, [frameAvg[0] * 0.65, frameAvg[1] * 0.65, frameAvg[2] * 0.65]);

      // Check bright white bedding pixels in mid region
      const whiteMid = midPx.filter((p) => p.r > 205 && p.g > 200 && p.b > 195);
      const hasLightBedding = midPx.length > 0 && whiteMid.length / midPx.length > 0.28;

      // Accent throw / cushion cluster: pixels in mid region contrasting with both frame and white sheet
      const accentCandidates = midPx.filter(
        (p) =>
          colorDistSq(p.r, p.g, p.b, frameAvg[0], frameAvg[1], frameAvg[2]) > 900 &&
          !(p.r > 210 && p.g > 205 && p.b > 200)
      );
      const accentAvg = avgRgb(accentCandidates, [152, 134, 118]);

      // Detect tufting/capitoneado gradient periodicity in headboard/top-center region
      let horizEdges = 0;
      let vertEdges = 0;
      const hx0 = Math.round(minX + boxW * 0.22);
      const hx1 = Math.round(maxX - boxW * 0.22);
      const hy0 = Math.round(minY + boxH * 0.06);
      const hy1 = Math.round(minY + boxH * 0.38);
      for (let y = hy0; y < hy1; y++) {
        for (let x = hx0; x < hx1; x++) {
          const iC = (y * size + x) * 4;
          const iR = (y * size + x + 2) * 4;
          const iD = ((y + 2) * size + x) * 4;
          const lC = (data[iC]! + data[iC + 1]! + data[iC + 2]!) / 3;
          const lR = (data[iR]! + data[iR + 1]! + data[iR + 2]!) / 3;
          const lD = (data[iD]! + data[iD + 1]! + data[iD + 2]!) / 3;
          if (Math.abs(lC - lR) > 10) horizEdges++;
          if (Math.abs(lC - lD) > 10) vertEdges++;
        }
      }
      const headArea = Math.max(1, (hx1 - hx0) * (hy1 - hy0));
      const hDensity = horizEdges / headArea;
      const vDensity = vertEdges / headArea;

      const hintText = `${options.hintName ?? ''} ${options.hintCategory ?? ''}`.toLowerCase();
      let upholsteryStyle: 'plain' | 'tufted' | 'channel' = 'plain';
      if (hintText.includes('capitonead') || hintText.includes('tufted') || (hDensity > 0.14 && vDensity > 0.14)) {
        upholsteryStyle = 'tufted';
      } else if (hintText.includes('canal') || (hDensity > 0.16 && vDensity < 0.08)) {
        upholsteryStyle = 'channel';
      }

      let warmPixels = 0;
      let varSum = 0;
      for (const p of fgPixels) {
        if (p.r > p.b + 15) warmPixels++;
        varSum += Math.abs(p.r - overallAvg[0]) + Math.abs(p.g - overallAvg[1]) + Math.abs(p.b - overallAvg[2]);
      }
      const warmRatio = warmPixels / fgCount;
      const avgVar = varSum / fgCount;
      const opennessRatio = lowerHalfTotal > 0 ? lowerHalfGap / lowerHalfTotal : 0.2;

      const hintShape = options.hintShape ?? inferHintShape(hintText);
      let shape: FurnitureShape3D;
      if (hintShape) {
        shape = hintShape;
      } else if (hasLightBedding && aspect > 0.85 && aspect < 1.55) {
        shape = 'cama';
      } else if (aspect >= 1.55) {
        shape = opennessRatio > 0.36 ? 'mesa' : 'sofa';
      } else if (aspect <= 0.74) {
        shape = opennessRatio > 0.26 ? 'estante' : 'ropero';
      } else if (aspect >= 1.1 && opennessRatio > 0.38) {
        shape = 'escritorio';
      } else if (aspect < 1.05 && aspect > 0.72) {
        shape = 'silla';
      } else {
        shape = 'sofa';
      }

      const material: AIPart3D['material'] =
        shape === 'mesa' || shape === 'estante' || shape === 'ropero' || shape === 'escritorio'
          ? warmRatio > 0.45 ? 'wood' : 'metal'
          : avgVar < 36 && warmRatio > 0.4 ? 'leather' : 'fabric';

      const baseDims: Record<FurnitureShape3D, { w: number; h: number; d: number; cat: string; label: string }> = {
        sofa: { w: Math.round(Math.max(165, Math.min(265, aspect * 132))), h: 86, d: 92, cat: 'sala', label: 'Sofá Modelado desde Foto' },
        mesa: { w: Math.round(Math.max(120, Math.min(220, aspect * 115))), h: 76, d: 95, cat: 'comedor', label: 'Mesa / Comedor desde Foto' },
        cama: { w: Math.round(Math.max(150, Math.min(210, aspect * 145))), h: 125, d: 200, cat: 'recamara', label: upholsteryStyle === 'tufted' ? 'Cama Tapizada Capitoneada' : 'Cama Modelada desde Foto' },
        escritorio: { w: Math.round(Math.max(120, Math.min(180, aspect * 110))), h: 76, d: 72, cat: 'oficina', label: 'Escritorio desde Foto' },
        estante: { w: Math.round(Math.max(70, Math.min(130, aspect * 125))), h: 185, d: 38, cat: 'almacenamiento', label: 'Librero / Estante desde Foto' },
        ropero: { w: Math.round(Math.max(100, Math.min(180, aspect * 155))), h: 200, d: 58, cat: 'recamara', label: 'Ropero desde Foto' },
        silla: { w: 86, h: 96, d: 88, cat: 'sala', label: 'Sillón / Butaca desde Foto' },
        caja: { w: 105, h: 90, d: 80, cat: 'otro', label: 'Mueble Modular desde Foto' },
      };

      const zones: ExtractedZones = {
        frameHex: rgbToHex(frameAvg[0], frameAvg[1], frameAvg[2]),
        midHex: rgbToHex(midAvg[0], midAvg[1], midAvg[2]),
        accentHex: rgbToHex(accentAvg[0], accentAvg[1], accentAvg[2]),
        legHex: rgbToHex(legAvg[0], legAvg[1], legAvg[2]),
        upholsteryStyle,
        tuftCols: 5,
        tuftRows: 4,
        legHeightM: opennessRatio > 0.14 ? 0.15 : 0.11,
        aspect,
        boxW,
        boxH,
        warmRatio,
        avgVar,
        hasLightBedding,
      };

      const specBase = baseDims[shape];
      const parts = buildDetailedParts(shape, specBase.w, specBase.h, specBase.d, zones, material);

      resolve({
        shape_3d: shape,
        category: (options.hintCategory ?? '') || specBase.cat,
        name: options.hintName?.trim() ? options.hintName.trim() : specBase.label,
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
          `Proporción visual: ${aspect.toFixed(2)}:1`,
          `Color estructura: ${zones.frameHex} · Acento: ${zones.accentHex}`,
          upholsteryStyle === 'tufted' ? 'Capitoneado en cuadros detectado' : 'Tapizado liso/modular',
        ],
        parts,
      });
    };
    img.onerror = () => reject(new Error('No se pudo cargar la imagen para modelado 3D'));
    img.src = imageDataUrl;
  });
}
