import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { BUSINESS } from '../../business';

export interface SpreadsheetExportOptions {
  title?: string;
  subtitle?: string;
  summary?: string[];
  sheetName?: string;
  logoBytes?: Uint8Array | null;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const encoder = new TextEncoder();

function buildStoreZip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE compression
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    locals.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of locals) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centrals) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

function xmlEscape(val: string | number | boolean | null | undefined): string {
  const s = typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean' ? String(val) : '';
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(indexZero: number): string {
  let n = indexZero + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

type ColumnKind = 'currency' | 'integer' | 'date' | 'code' | 'text';

function classifyColumn(header: string): ColumnKind {
  const h = header.toLowerCase().trim();
  if (/^(folio|clave|sku|recibo|no\.?|id)$/.test(h) || /tel[eé]fono|rfc|curp|medidas/.test(h)) {
    return 'code';
  }
  if (/fecha|vencimiento/.test(h)) {
    return 'date';
  }
  if (/(total|pagado|saldo|atraso|monto|contado|cr[eé]dito|ingreso|egreso|costo|abono|precio)/.test(h)) {
    return 'currency';
  }
  if (/^(unidades|vendidos|existencia|apartado|disponible|piezas|cantidad)$/.test(h)) {
    return 'integer';
  }
  return 'text';
}

function sanitizeSheetName(name: string): string {
  const clean = name.replace(/[:\\/?*[\]]/g, ' ').trim();
  return (clean || 'Reporte').slice(0, 31);
}

const NOVA_FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500" width="1200" height="500" fill="none" stroke="#1C1A18" stroke-linecap="round" stroke-linejoin="round">
  <g stroke-width="5">
    <path d="M235 90 Q235 112 257 112 Q235 112 235 134 Q235 112 213 112 Q235 112 235 90 Z" />
    <path d="M335 118 Q335 140 357 140 Q335 140 335 162 Q335 140 313 140 Q335 140 335 118 Z" />
    <path d="M235 332 Q235 352 255 352 Q235 352 235 372 Q235 352 215 352 Q235 352 235 332 Z" />
  </g>
  <g stroke-width="6">
    <path d="M122 228 L122 208 C122 193 135 186 155 186 L315 186 C335 186 348 193 348 208 L348 228" />
    <path d="M122 222 C102 222 92 238 95 262 C98 286 112 300 135 300 L335 300 C358 300 372 286 375 262 C378 238 368 222 348 222" />
    <path d="M122 222 C132 232 135 250 138 265 C140 275 146 280 158 280 L312 280 C324 280 330 275 332 265 C335 250 338 232 348 222" />
    <path d="M137 254 L333 254" />
    <path d="M134 236 C165 230 205 230 235 236 C265 230 305 230 336 236" />
    <path d="M135 300 L118 320 L165 300" />
    <path d="M335 300 L352 320 L305 300" />
  </g>
  <g stroke-width="14">
    <path d="M472 260 L472 180 C472 162 490 158 502 170 L578 250 C590 262 608 258 608 240 L608 160" />
    <rect x="642" y="160" width="128" height="100" rx="50" />
    <path d="M798 160 L852 246 C860 258 876 258 884 246 L938 160" />
    <path d="M948 260 L1002 174 C1010 162 1026 162 1034 174 L1088 260" />
    <path d="M998 226 L1068 226" />
  </g>
  <g stroke-width="7">
    <path d="M472 322 L472 302 C472 292 480 288 490 288 L528 288" />
    <path d="M472 305 L518 305" />
    <path d="M548 288 L548 308 C548 318 556 322 566 322 L592 322 C602 322 610 318 610 308 L610 288" />
    <path d="M632 322 L632 288 L672 288 C682 288 688 294 688 300 C688 306 682 310 672 310 L632 310" />
    <path d="M668 310 L688 322" />
    <path d="M710 322 L710 293 C710 287 716 286 721 290 L755 320 C760 324 766 323 766 317 L766 288" />
    <path d="M788 288 L788 322" />
    <path d="M810 288 L866 288" />
    <path d="M838 288 L838 322" />
    <path d="M888 288 L888 308 C888 318 896 322 906 322 L932 322 C942 322 950 318 950 308 L950 288" />
    <path d="M972 322 L972 288 L1012 288 C1022 288 1028 294 1028 300 C1028 306 1022 310 1012 310 L972 310" />
    <path d="M1008 310 L1028 322" />
    <path d="M1098 288 L1062 288 C1052 288 1048 295 1048 305 C1048 315 1052 322 1062 322 L1098 322" />
    <path d="M1048 305 L1092 305" />
  </g>
</svg>`;

let cachedLogoBytes: Uint8Array | null = null;
let logoLoadAttempted = false;

async function rasterizeFallbackSvgLogo(): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  try {
    const svgBlob = new Blob([NOVA_FALLBACK_SVG], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const pngBytes = await new Promise<Uint8Array | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 600;
          canvas.height = 250;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, 600, 250);
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(null);
                return;
              }
              void blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)), () => resolve(null));
            },
            'image/png',
          );
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
    URL.revokeObjectURL(url);
    return pngBytes;
  } catch {
    return null;
  }
}

async function resolveLogoBytes(provided?: Uint8Array | null): Promise<Uint8Array | null> {
  if (provided && provided.length > 0) return provided;
  if (logoLoadAttempted) return cachedLogoBytes;
  logoLoadAttempted = true;
  if (typeof window === 'undefined') {
    return null;
  }
  const basePath = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  const candidates = [
    new URL(`${basePath}logo-nova.png`, window.location.href).href,
    './logo-nova.png',
    '/logo-nova.png',
  ];
  if (typeof fetch === 'function') {
    for (const url of candidates) {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) {
          cachedLogoBytes = new Uint8Array(buf);
          return cachedLogoBytes;
        }
      } catch {
        // Probar siguiente ruta o rasterizador SVG
      }
    }
  }
  const svgPng = await rasterizeFallbackSvgLogo();
  if (svgPng && svgPng.byteLength > 0) {
    cachedLogoBytes = svgPng;
    return cachedLogoBytes;
  }
  return null;
}

/*
 * Style index map in xl/styles.xml (cellXfs):
 * 0  - default body
 * 1  - banner brand title (bold 13pt, ink #1C1A18, fill cream #FBF7F3)
 * 2  - banner subtitle (9.5pt, muted #6B5F55, fill cream #FBF7F3)
 * 3  - banner report name (bold 11.5pt, terracotta #B4532A, fill cream #FBF7F3)
 * 4  - terracotta solid rule strip (fill #B4532A)
 * 5  - meta bar (9.5pt #404040, fill tint #F5EFE8, border bottom #E4D9CF)
 * 6  - table header left (bold 10.5pt white, fill #1C1A18, gold bottom border #E6AF62)
 * 7  - table header right (bold 10.5pt white, fill #1C1A18, gold bottom border #E6AF62)
 * 8  - table header center (bold 10.5pt white, fill #1C1A18, gold bottom border #E6AF62)
 * 9  - cell text even (10pt #231D18, fill #FFFFFF, border #E4D9CF)
 * 10 - cell text odd (10pt #231D18, fill #FAF6F2, border #E4D9CF)
 * 11 - cell code/center even
 * 12 - cell code/center odd
 * 13 - cell currency even ($#,##0.00)
 * 14 - cell currency odd ($#,##0.00)
 * 15 - cell integer even (#,##0)
 * 16 - cell integer odd (#,##0)
 * 17 - summary label (bold 10pt #231D18, fill #F5EFE8, border #E2C5B0)
 * 18 - summary value (bold 10.5pt #B4532A, fill #F5EFE8, border #E2C5B0)
 * 19 - footer note (italic 9pt #6B5F55)
 */
function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/>
    <numFmt numFmtId="165" formatCode="#,##0"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><color rgb="FF231D18"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1C1A18"/><name val="Calibri"/></font>
    <font><sz val="9.5"/><color rgb="FF6B5F55"/><name val="Calibri"/></font>
    <font><b/><sz val="11.5"/><color rgb="FFB4532A"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFB4532A"/><name val="Calibri"/></font>
    <font><i/><sz val="9"/><color rgb="FF6B5F55"/><name val="Calibri"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFBF7F3"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFB4532A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF5EFE8"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1C1A18"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFAF6F2"/></patternFill></fill>
  </fills>
  <borders count="5">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left/><right/><top/>
      <bottom style="thin"><color rgb="FFE4D9CF"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF2F2A26"/></left>
      <right style="thin"><color rgb="FF2F2A26"/></right>
      <top style="thin"><color rgb="FF1C1A18"/></top>
      <bottom style="medium"><color rgb="FFE6AF62"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFE4D9CF"/></left>
      <right style="thin"><color rgb="FFE4D9CF"/></right>
      <top style="thin"><color rgb="FFE4D9CF"/></top>
      <bottom style="thin"><color rgb="FFE4D9CF"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFE2C5B0"/></left>
      <right style="thin"><color rgb="FFE2C5B0"/></right>
      <top style="thin"><color rgb="FFE2C5B0"/></top>
      <bottom style="thin"><color rgb="FFE2C5B0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="20">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="6" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="7" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="6" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="7" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="4" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function buildDrawingXml(): string {
  // 1200x500 PNG -> exact 12:5 aspect ratio inside header rows 1..3 (66pt height = 838200 EMU)
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <xdr:oneCellAnchor>
    <xdr:from>
      <xdr:col>0</xdr:col>
      <xdr:colOff>114300</xdr:colOff>
      <xdr:row>0</xdr:row>
      <xdr:rowOff>66675</xdr:rowOff>
    </xdr:from>
    <xdr:ext cx="1714500" cy="714375"/>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="2" name="Nova Furniture Logo"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId1"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="1714500" cy="714375"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:oneCellAnchor>
</xdr:wsDr>`;
}

export function buildSpreadsheetWorkbook(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
  options: SpreadsheetExportOptions = {},
): Uint8Array {
  const safeHeaders = headers.length > 0 ? headers : ['Dato'];
  const colKinds = safeHeaders.map(classifyColumn);
  const totalCols = Math.max(4, safeHeaders.length);
  const generatedAt = format(new Date(), "dd/MM/yyyy 'a las' HH:mm", { locale: es });
  const title =
    options.title ??
    filename
      .replace(/\.(csv|xlsx)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  // Calculate generous column widths so Excel never shows "########"
  const colWidths: number[] = Array.from({ length: totalCols }, (_, c) => {
    const headerText = safeHeaders[c] ?? '';
    const kind = colKinds[c] ?? 'text';
    let maxLen = headerText.length + 3;
    for (const r of rows) {
      const val = r[c];
      if (val === null || val === undefined) continue;
      const len = String(val).length + (kind === 'currency' ? 5 : 2);
      if (len > maxLen) maxLen = len;
    }
    const minByKind =
      kind === 'currency' ? 15 : kind === 'date' ? 14 : kind === 'code' ? 15 : kind === 'integer' ? 13 : 14;
    return Math.min(48, Math.max(minByKind, maxLen + 2));
  });

  // Determine which column index (~215px right of col 0) starts header text next to logo
  let textStartCol = 2;
  let accumWidth = 0;
  for (let i = 0; i < totalCols - 2; i++) {
    accumWidth += colWidths[i] ?? 14;
    if (accumWidth >= 27) {
      textStartCol = i + 1;
      break;
    }
  }
  textStartCol = Math.min(textStartCol, totalCols - 2);

  const hasLogo = Boolean(options.logoBytes && options.logoBytes.length > 0);
  const sheetTitle = sanitizeSheetName(options.sheetName ?? title);
  const lastCol = colLetter(totalCols - 1);
  const textStartLetter = colLetter(textStartCol);

  const merges: string[] = [];
  if (hasLogo) {
    merges.push(`A1:${colLetter(textStartCol - 1)}3`);
  }
  const effectiveTextStart = hasLogo ? textStartLetter : 'A';
  merges.push(`${effectiveTextStart}1:${lastCol}1`);
  merges.push(`${effectiveTextStart}2:${lastCol}2`);
  merges.push(`${effectiveTextStart}3:${lastCol}3`);
  merges.push(`A4:${lastCol}4`);
  merges.push(`A5:${lastCol}5`);

  const strCell = (ref: string, style: number, val: string | number | boolean | null | undefined) =>
    `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(val)}</t></is></c>`;
  const numCell = (ref: string, style: number, val: number) =>
    `<c r="${ref}" s="${style}" t="n"><v>${val}</v></c>`;
  const blankCell = (ref: string, style: number) => `<c r="${ref}" s="${style}"/>`;

  const rowXmls: string[] = [];

  // Banner rows 1..3
  const buildBannerRow = (rIdx: number, textColStyle: number, text: string) => {
    const cells: string[] = [];
    const startIdx = hasLogo ? textStartCol : 0;
    for (let c = 0; c < totalCols; c++) {
      const ref = `${colLetter(c)}${rIdx}`;
      if (c === startIdx) {
        cells.push(strCell(ref, textColStyle, text));
      } else {
        cells.push(blankCell(ref, textColStyle));
      }
    }
    return `<row r="${rIdx}" ht="22" customHeight="1">${cells.join('')}</row>`;
  };

  rowXmls.push(buildBannerRow(1, 1, `${BUSINESS.name.toUpperCase()} · GESTIÓN MUEBLERA`));
  rowXmls.push(buildBannerRow(2, 2, `${BUSINESS.legalName} · ${BUSINESS.address}, ${BUSINESS.city} · Tel. ${BUSINESS.phone}`));
  rowXmls.push(buildBannerRow(3, 3, `REPORTE: ${title.toUpperCase()}`));

  // Row 4: Terracotta divider bar
  const dividerCells = Array.from({ length: totalCols }, (_, c) => blankCell(`${colLetter(c)}4`, 4)).join('');
  rowXmls.push(`<row r="4" ht="5" customHeight="1">${dividerCells}</row>`);

  // Row 5: Filter/metadata bar
  const metaText = [
    options.subtitle ? `Detalle: ${options.subtitle}` : null,
    `Generado: ${generatedAt}`,
    `Registros: ${rows.length}`,
  ]
    .filter(Boolean)
    .join('   |   ');
  const metaCells = Array.from({ length: totalCols }, (_, c) =>
    c === 0 ? strCell(`A5`, 5, metaText) : blankCell(`${colLetter(c)}5`, 5),
  ).join('');
  rowXmls.push(`<row r="5" ht="22" customHeight="1">${metaCells}</row>`);

  // Row 6: Spacer
  rowXmls.push(`<row r="6" ht="8" customHeight="1"/>`);

  // Row 7: Table Headers
  const headerRowNum = 7;
  const headerCells = safeHeaders.map((h, c) => {
    const kind = colKinds[c] ?? 'text';
    const style = kind === 'currency' || kind === 'integer' ? 7 : kind === 'code' || kind === 'date' ? 8 : 6;
    return strCell(`${colLetter(c)}${headerRowNum}`, style, h);
  });
  rowXmls.push(`<row r="${headerRowNum}" ht="24" customHeight="1">${headerCells.join('')}</row>`);

  // Data rows
  rows.forEach((row, rIdx) => {
    const excelRow = headerRowNum + 1 + rIdx;
    const isOdd = rIdx % 2 === 1;
    const cells = safeHeaders.map((_, c) => {
      const ref = `${colLetter(c)}${excelRow}`;
      const raw = row[c];
      const kind = colKinds[c] ?? 'text';

      if (raw === null || raw === undefined || raw === '') {
        const emptyStyle = kind === 'currency' ? (isOdd ? 14 : 13) : kind === 'integer' ? (isOdd ? 16 : 15) : kind === 'code' || kind === 'date' ? (isOdd ? 12 : 11) : isOdd ? 10 : 9;
        return strCell(ref, emptyStyle, '');
      }

      if (kind === 'currency' || kind === 'integer') {
        const num = typeof raw === 'number' ? raw : Number(raw);
        if (Number.isFinite(num) && String(raw).trim() !== '') {
          const style = kind === 'currency' ? (isOdd ? 14 : 13) : isOdd ? 16 : 15;
          return numCell(ref, style, num);
        }
      }

      const style = kind === 'code' || kind === 'date' ? (isOdd ? 12 : 11) : isOdd ? 10 : 9;
      return strCell(ref, style, raw);
    });
    rowXmls.push(`<row r="${excelRow}" ht="20" customHeight="1">${cells.join('')}</row>`);
  });

  const lastDataRow = Math.max(headerRowNum, headerRowNum + rows.length);
  let curRow = lastDataRow + 1;

  // Spacer before summary
  rowXmls.push(`<row r="${curRow}" ht="8" customHeight="1"/>`);
  curRow++;

  const summaryItems = options.summary ?? [];
  for (const item of summaryItems) {
    const colonIdx = item.indexOf(':');
    if (colonIdx > 0 && colonIdx < item.length - 1 && !item.includes('·')) {
      const label = item.slice(0, colonIdx).trim();
      const value = item.slice(colonIdx + 1).trim();
      merges.push(`A${curRow}:B${curRow}`);
      merges.push(`C${curRow}:${lastCol}${curRow}`);
      const sCells = Array.from({ length: totalCols }, (_, c) => {
        const ref = `${colLetter(c)}${curRow}`;
        if (c === 0) return strCell(ref, 17, label);
        if (c === 2) return strCell(ref, 18, value);
        return blankCell(ref, c < 2 ? 17 : 18);
      }).join('');
      rowXmls.push(`<row r="${curRow}" ht="20" customHeight="1">${sCells}</row>`);
    } else {
      merges.push(`A${curRow}:${lastCol}${curRow}`);
      const sCells = Array.from({ length: totalCols }, (_, c) =>
        c === 0 ? strCell(`${colLetter(c)}${curRow}`, 18, item) : blankCell(`${colLetter(c)}${curRow}`, 18),
      ).join('');
      rowXmls.push(`<row r="${curRow}" ht="20" customHeight="1">${sCells}</row>`);
    }
    curRow++;
  }

  // Footer institutional note
  merges.push(`A${curRow}:${lastCol}${curRow}`);
  rowXmls.push(
    `<row r="${curRow}" ht="18" customHeight="1">${strCell(
      `A${curRow}`,
      19,
      `Documento emitido por ${BUSINESS.name} · Moneda MXN · Zona horaria America/Matamoros · Uso administrativo interno`,
    )}</row>`,
  );

  const colsXml = colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" bestFit="1" customWidth="1"/>`,
    )
    .join('');

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowXmls.join('')}</sheetData>
  <autoFilter ref="A${headerRowNum}:${colLetter(safeHeaders.length - 1)}${lastDataRow}"/>
  <mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>
  <pageMargins left="0.5" right="0.5" top="0.55" bottom="0.55" header="0.25" footer="0.25"/>
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="1"/>
  ${hasLogo ? '<drawing r:id="rId1"/>' : ''}
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${hasLogo ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${xmlEscape(sheetTitle)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries: { name: string; data: Uint8Array }[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(buildStylesXml()) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(sheetXml) },
  ];

  if (hasLogo && options.logoBytes) {
    const sheetRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`;
    const drawingRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>
</Relationships>`;
    entries.push(
      { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: encoder.encode(sheetRelsXml) },
      { name: 'xl/drawings/drawing1.xml', data: encoder.encode(buildDrawingXml()) },
      { name: 'xl/drawings/_rels/drawing1.xml.rels', data: encoder.encode(drawingRelsXml) },
      { name: 'xl/media/logo.png', data: options.logoBytes },
    );
  }

  return buildStoreZip(entries);
}

export async function downloadSpreadsheet(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
  options: SpreadsheetExportOptions = {},
): Promise<void> {
  const logoBytes = await resolveLogoBytes(options.logoBytes);
  const bytes = buildSpreadsheetWorkbook(filename, headers, rows, {
    ...options,
    logoBytes,
  });
  const outName = /\.xlsx$/i.test(filename) ? filename : `${filename.replace(/\.csv$/i, '')}.xlsx`;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = outName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
