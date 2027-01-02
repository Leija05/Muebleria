/**
 * Codificador QR estándar (ISO/IEC 18004, modo Byte, corrección nivel M, versiones 1 a 10).
 * Sin dependencias externas; soporta hasta 213 bytes sin truncamiento para URLs largas.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(ecCount: number): number[] {
  let poly: number[] = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j] = (next[j] ?? 0) ^ poly[j]!;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = [...data, ...new Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i] ?? 0;
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] = (res[i + j] ?? 0) ^ gfMul(gen[j]!, coef);
      }
    }
  }
  return res.slice(data.length);
}

interface QrVersionSpec {
  version: number;
  size: number;
  blocks1: number;
  data1: number;
  blocks2: number;
  data2: number;
  ecPerBlock: number;
  alignment: number[];
}

const VERSIONS_M: QrVersionSpec[] = [
  { version: 1, size: 21, blocks1: 1, data1: 16, blocks2: 0, data2: 0, ecPerBlock: 10, alignment: [] },
  { version: 2, size: 25, blocks1: 1, data1: 28, blocks2: 0, data2: 0, ecPerBlock: 16, alignment: [6, 18] },
  { version: 3, size: 29, blocks1: 1, data1: 44, blocks2: 0, data2: 0, ecPerBlock: 26, alignment: [6, 22] },
  { version: 4, size: 33, blocks1: 2, data1: 32, blocks2: 0, data2: 0, ecPerBlock: 18, alignment: [6, 26] },
  { version: 5, size: 37, blocks1: 2, data1: 43, blocks2: 0, data2: 0, ecPerBlock: 24, alignment: [6, 30] },
  { version: 6, size: 41, blocks1: 4, data1: 27, blocks2: 0, data2: 0, ecPerBlock: 16, alignment: [6, 34] },
  { version: 7, size: 45, blocks1: 4, data1: 31, blocks2: 0, data2: 0, ecPerBlock: 18, alignment: [6, 22, 38] },
  { version: 8, size: 49, blocks1: 2, data1: 38, blocks2: 2, data2: 39, ecPerBlock: 22, alignment: [6, 24, 42] },
  { version: 9, size: 53, blocks1: 3, data1: 36, blocks2: 2, data2: 37, ecPerBlock: 22, alignment: [6, 26, 46] },
  { version: 10, size: 57, blocks1: 4, data1: 43, blocks2: 1, data2: 44, ecPerBlock: 26, alignment: [6, 28, 50] },
];

const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

const FORMAT_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

function buildCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const totalData = spec.blocks1 * spec.data1 + spec.blocks2 * spec.data2;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalData * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < terminator; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | (bits[i + j] ?? 0);
    dataWords.push(byte);
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (dataWords.length < totalData) {
    dataWords.push(pads[padIdx % 2]!);
    padIdx += 1;
  }

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (let b = 0; b < spec.blocks1; b += 1) {
    const blockData = dataWords.slice(cursor, cursor + spec.data1);
    cursor += spec.data1;
    dataBlocks.push(blockData);
    ecBlocks.push(rsEncode(blockData, spec.ecPerBlock));
  }
  for (let b = 0; b < spec.blocks2; b += 1) {
    const blockData = dataWords.slice(cursor, cursor + spec.data2);
    cursor += spec.data2;
    dataBlocks.push(blockData);
    ecBlocks.push(rsEncode(blockData, spec.ecPerBlock));
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(spec.data1, spec.data2);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]!);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) interleaved.push(ec[i]!);
  }
  return interleaved;
}

function makeBaseMatrix(spec: QrVersionSpec): { grid: (boolean | null)[][]; reserved: boolean[][] } {
  const n = spec.size;
  const grid: (boolean | null)[][] = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));
  const reserved: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));

  const setModule = (r: number, c: number, val: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    grid[r]![c] = val;
    reserved[r]![c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, inOuter && (border || core));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  for (let i = 8; i < n - 8; i += 1) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }

  const pos = spec.alignment;
  for (const ar of pos) {
    for (const ac of pos) {
      if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= n - 9) || (ar >= n - 9 && ac <= 8)) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setModule(ar + dr, ac + dc, val);
        }
      }
    }
  }

  setModule(n - 8, 8, true);
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8]![i]) reserved[8]![i] = true;
    if (!reserved[i]![8]) reserved[i]![8] = true;
  }
  for (let i = n - 8; i < n; i += 1) {
    reserved[8]![i] = true;
    reserved[i]![8] = true;
  }

  const verBits = VERSION_INFO_BITS[spec.version];
  if (verBits !== undefined) {
    for (let i = 0; i < 18; i += 1) {
      const bit = ((verBits >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = n - 11 + (i % 3);
      setModule(a, b, bit);
      setModule(b, a, bit);
    }
  }

  return { grid, reserved };
}

function applyFormatAndMask(
  baseGrid: (boolean | null)[][],
  reserved: boolean[][],
  codewords: number[],
  maskId: number
): boolean[][] {
  const n = baseGrid.length;
  const grid = baseGrid.map((row) => row.map((v) => v ?? false));

  const maskFn = (r: number, c: number): boolean => {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let col = n - 1;
  let dir = -1;
  while (col > 0) {
    if (col === 6) col -= 1;
    for (let step = 0; step < n; step += 1) {
      const r = dir === -1 ? n - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (reserved[r]![c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          const byte = codewords[bitIdx >> 3] ?? 0;
          bit = ((byte >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
        grid[r]![c] = maskFn(r, c) ? !bit : bit;
      }
    }
    col -= 2;
    dir *= -1;
  }

  const fmt = FORMAT_M[maskId] ?? FORMAT_M[0]!;
  const getFmtBit = (i: number) => ((fmt >> i) & 1) === 1;
  for (let i = 0; i <= 5; i += 1) grid[8]![i] = getFmtBit(14 - i);
  grid[8]![7] = getFmtBit(8);
  grid[8]![8] = getFmtBit(7);
  grid[7]![8] = getFmtBit(6);
  for (let i = 0; i <= 5; i += 1) grid[5 - i]![8] = getFmtBit(5 - i);
  for (let i = 0; i < 7; i += 1) grid[n - 1 - i]![8] = getFmtBit(14 - i);
  for (let i = 0; i < 8; i += 1) grid[8]![n - 8 + i] = getFmtBit(7 - i);

  return grid;
}

function penaltyScore(grid: boolean[][]): number {
  const n = grid.length;
  let score = 0;
  for (let r = 0; r < n; r += 1) {
    let run = 1;
    for (let c = 1; c < n; c += 1) {
      if (grid[r]![c] === grid[r]![c - 1]) {
        run += 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c += 1) {
    let run = 1;
    for (let r = 1; r < n; r += 1) {
      if (grid[r]![c] === grid[r - 1]![c]) {
        run += 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = grid[r]![c];
      if (v === grid[r]![c + 1] && v === grid[r + 1]![c] && v === grid[r + 1]![c + 1]) {
        score += 3;
      }
    }
  }
  return score;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const encoder = new TextEncoder();
  let bytes = encoder.encode(text);
  if (bytes.length > 213) {
    bytes = bytes.slice(0, 213);
  }
  const spec =
    VERSIONS_M.find((v) => bytes.length <= v.blocks1 * v.data1 + v.blocks2 * v.data2 - 2) ??
    VERSIONS_M[VERSIONS_M.length - 1]!;
  const codewords = buildCodewords(bytes, spec);
  const { grid, reserved } = makeBaseMatrix(spec);

  let bestGrid: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = applyFormatAndMask(grid, reserved, codewords, mask);
    const sc = penaltyScore(candidate);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = candidate;
    }
  }
  return bestGrid ?? applyFormatAndMask(grid, reserved, codewords, 0);
}
