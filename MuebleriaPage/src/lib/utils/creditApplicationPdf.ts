import type { BusinessSettings, CustomerRecord } from '@lib/types';
import { BUSINESS } from '../../business';
import { mxn } from '@lib/utils/format';

const PAGE_W = 612; // 8.5 in * 72 pt
const PAGE_H = 792; // 11 in * 72 pt
const MARGIN_X = 18;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 576 pt (hoja completa)

function toPdfWinAnsiLiteral(raw: string): string {
  const normalized = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/—/g, '-')
    .trim();

  let hex = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code >= 0x20 && code <= 0xff) {
      hex += code.toString(16).padStart(2, '0');
    } else if (code === 0x20ac) {
      hex += '80'; // Euro en WinAnsi
    } else {
      hex += '20';
    }
  }
  return `<${hex}>`;
}

function fitText(raw: string | number | null | undefined, maxPt: number, fontSize: number): string {
  if (raw === null || raw === undefined) return '';
  const text = String(raw).trim();
  if (!text) return '';
  const avgCharW = fontSize * 0.52;
  const maxChars = Math.max(4, Math.floor(maxPt / avgCharW));
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

function rgbStroke(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`;
}

function rgbFill(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`;
}

/** Convierte coordenada Y medida desde arriba (pt) a coordenada PDF (desde abajo). */
const py = (topPt: number) => (PAGE_H - topPt).toFixed(2);

/**
 * Genera un archivo PDF 100% vectorial y estructurado (1 página Carta exacta)
 * para "SOLICITUD DE CREDITO" con texto seleccionable, líneas vectoriales y logotipo vectorial.
 */
export function buildCreditApplicationPdfBytes(
  customer?: CustomerRecord | null,
  settings?: Partial<BusinessSettings> | null,
  blank = false
): Uint8Array<ArrayBuffer> {
  const ops: string[] = [];
  const bizName = (settings?.name ?? BUSINESS.name).trim();
  const c = blank ? null : (customer ?? null);
  const fullAddress = c ? [c.address, c.neighborhood, c.city].filter(Boolean).join(', ') : '';
  const housing = (c?.housing_type ?? '').toLowerCase();
  const isOwner = housing.includes('prop');
  const isRent = housing.includes('rent');
  const isOther = Boolean(housing) && !isOwner && !isRent;

  const personalRefs = [0, 1, 2].map((i) => c?.personal_refs?.[i] ?? {});
  const commercialRefs = [0, 1].map((i) => c?.commercial_refs?.[i] ?? {});
  const rental = c?.rental_info ?? {};

  const line = (x1: number, top1: number, x2: number, top2: number, width = 0.65, color = '#64748B') => {
    ops.push(`${width.toFixed(2)} w ${rgbStroke(color)} ${x1.toFixed(2)} ${py(top1)} m ${x2.toFixed(2)} ${py(top2)} l S`);
  };

  const rect = (x: number, top: number, w: number, h: number, fill?: string, stroke?: string, lineWidth = 0.6) => {
    const bottom = PAGE_H - (top + h);
    if (fill) ops.push(`${rgbFill(fill)} ${x.toFixed(2)} ${bottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    if (stroke) ops.push(`${lineWidth.toFixed(2)} w ${rgbStroke(stroke)} ${x.toFixed(2)} ${bottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
  };

  const textAt = (
    x: number,
    topBaseline: number,
    txt: string,
    { font = 'F1', size = 9, color = '#0F172A' }: { font?: 'F1' | 'F2' | 'F3'; size?: number; color?: string } = {}
  ) => {
    if (!txt) return;
    ops.push(`BT /${font} ${size.toFixed(1)} Tf ${rgbFill(color)} 1 0 0 1 ${x.toFixed(2)} ${py(topBaseline)} Tm ${toPdfWinAnsiLiteral(txt)} Tj ET`);
  };

  const drawVectorLogo = (ox: number, oyTop: number, scale = 0.038) => {
    // Emblema vectorial del sofá + palabra NOVA del logotipo oficial (coordenadas 1200x500 escaladas)
    const tx = (vx: number) => (ox + vx * scale).toFixed(2);
    const ty = (vy: number) => py(oyTop + vy * scale);
    ops.push(`q 0.90 w 1 J 1 j ${rgbStroke('#1E293B')}`);
    // Respaldo sofá
    ops.push(`${tx(122)} ${ty(228)} m ${tx(122)} ${ty(208)} l ${tx(122)} ${ty(193)} ${tx(135)} ${ty(186)} ${tx(155)} ${ty(186)} c ${tx(315)} ${ty(186)} l ${tx(335)} ${ty(186)} ${tx(348)} ${ty(193)} ${tx(348)} ${ty(208)} c ${tx(348)} ${ty(228)} l S`);
    // Cuerpo y descansabrazos sofá
    ops.push(`${tx(122)} ${ty(222)} m ${tx(102)} ${ty(222)} ${tx(92)} ${ty(238)} ${tx(95)} ${ty(262)} c ${tx(98)} ${ty(286)} ${tx(112)} ${ty(300)} ${tx(135)} ${ty(300)} c ${tx(335)} ${ty(300)} l ${tx(358)} ${ty(300)} ${tx(372)} ${ty(286)} ${tx(375)} ${ty(262)} c ${tx(378)} ${ty(238)} ${tx(368)} ${ty(222)} ${tx(348)} ${ty(222)} c S`);
    // Cojín interior + patas
    ops.push(`${tx(137)} ${ty(254)} m ${tx(333)} ${ty(254)} l S`);
    ops.push(`${tx(135)} ${ty(300)} m ${tx(118)} ${ty(320)} l ${tx(165)} ${ty(300)} l S`);
    ops.push(`${tx(335)} ${ty(300)} m ${tx(352)} ${ty(320)} l ${tx(305)} ${ty(300)} l S`);
    // 3 destellos
    ops.push(`${tx(235)} ${ty(96)} m ${tx(235)} ${ty(128)} l ${tx(219)} ${ty(112)} m ${tx(251)} ${ty(112)} l S`);
    ops.push(`${tx(335)} ${ty(124)} m ${tx(335)} ${ty(156)} l ${tx(319)} ${ty(140)} m ${tx(351)} ${ty(140)} l S`);
    ops.push(`Q`);
  };

  const drawField = (x: number, top: number, w: number, label: string, value?: string | number | null) => {
    const valStr = fitText(value, w - 4, 9);
    if (valStr) {
      textAt(x + 2, top + 10.5, valStr, { font: 'F1', size: 9, color: '#0F172A' });
    }
    line(x, top + 13, x + w, top + 13, 0.55, '#64748B');
    textAt(x, top + 20.5, label, { font: 'F2', size: 7.2, color: '#475569' });
  };

  const drawCheckRow = (x: number, top: number, w: number, label: string, checkedYes: boolean, checkedNo: boolean) => {
    const boxY = top + 3;
    const drawBox = (bx: number, mark: boolean, caption: string) => {
      rect(bx, boxY, 8.5, 8.5, undefined, '#475569', 0.65);
      if (mark) {
        line(bx + 1.8, boxY + 1.8, bx + 6.7, boxY + 6.7, 0.9, '#1E293B');
        line(bx + 6.7, boxY + 1.8, bx + 1.8, boxY + 6.7, 0.9, '#1E293B');
      }
      textAt(bx + 12, top + 10.2, caption, { font: 'F1', size: 8.4, color: '#1E293B' });
    };
    drawBox(x + 4, checkedYes, 'Sí');
    drawBox(x + 44, checkedNo, 'No');
    line(x, top + 13, x + w, top + 13, 0.55, '#64748B');
    textAt(x, top + 20.5, label, { font: 'F2', size: 7.2, color: '#475569' });
  };

  const drawSectionBand = (top: number, title: string) => {
    rect(MARGIN_X, top, CONTENT_W, 14.5, '#F1F5F9');
    line(MARGIN_X, top, PAGE_W - MARGIN_X, top, 0.55, '#CBD5E1');
    line(MARGIN_X, top + 14.5, PAGE_W - MARGIN_X, top + 14.5, 0.55, '#CBD5E1');
    textAt(MARGIN_X + 6, top + 10.3, title, { font: 'F2', size: 8.2, color: '#1E293B' });
  };

  // === ENCABEZADO ===
  drawVectorLogo(MARGIN_X - 2, 17, 0.056);
  textAt(MARGIN_X + 28, 30, 'SOLICITUD DE CREDITO', { font: 'F2', size: 15, color: '#1E293B' });
  textAt(MARGIN_X + 28, 41, bizName, { font: 'F1', size: 8.5, color: '#64748B' });

  if (c?.id) {
    textAt(PAGE_W - MARGIN_X - 180, 29, `Folio: #${c.id}`, { font: 'F2', size: 8.8, color: '#1E293B' });
  }
  textAt(PAGE_W - MARGIN_X - 128, 39, 'Fecha:', { font: 'F2', size: 9.2, color: '#1E293B' });
  const dateText = c?.created_at ? new Date(c.created_at).toLocaleDateString('es-MX') : '';
  if (dateText) {
    textAt(PAGE_W - MARGIN_X - 92, 39, dateText, { font: 'F1', size: 9.2, color: '#0F172A' });
  }
  line(PAGE_W - MARGIN_X - 96, 41, PAGE_W - MARGIN_X, 41, 0.75, '#64748B');
  line(MARGIN_X, 49, PAGE_W - MARGIN_X, 49, 1.6, '#1E293B');

  // === SECCIÓN 1: DATOS GENERALES DEL SOLICITANTE ===
  let curY = 55;
  drawSectionBand(curY, 'SECCIÓN 1 · DATOS GENERALES DEL SOLICITANTE');
  curY += 16;
  const rowH = 22.2;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Nombre completo', c?.name);
  curY += rowH;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Domicilio', fullAddress);
  curY += rowH;

  const col3W = (CONTENT_W - 24) / 3;
  drawCheckRow(MARGIN_X + 2, curY, col3W, '¿Es propietario?', Boolean(c && isOwner), Boolean(c && !isOwner));
  drawCheckRow(MARGIN_X + 2 + col3W + 10, curY, col3W, '¿Renta?', Boolean(c && isRent), Boolean(c && !isRent));
  drawField(MARGIN_X + 2 + (col3W + 10) * 2, curY, col3W, 'Otro', isOther ? c?.housing_type : '');
  curY += rowH;

  const col2W = (CONTENT_W - 14) / 2;
  drawField(MARGIN_X + 2, curY, col2W, 'Teléfono', c?.phone);
  drawField(MARGIN_X + 2 + col2W + 10, curY, col2W, 'Correo electrónico', c?.email);
  curY += rowH;

  drawField(MARGIN_X + 2, curY, col2W, 'Estado Civil', c?.marital_status);
  drawField(MARGIN_X + 2 + col2W + 10, curY, col2W, 'Ocupación', c?.occupation);
  curY += rowH;

  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Nombre de la empresa', c?.workplace);
  curY += rowH;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Domicilio del trabajo', c?.work_address);
  curY += rowH;

  drawField(MARGIN_X + 2, curY, col3W, 'Teléfono', c?.work_phone);
  drawField(MARGIN_X + 2 + col3W + 10, curY, col3W, 'Puesto', c?.job_position);
  drawField(
    MARGIN_X + 2 + (col3W + 10) * 2,
    curY,
    col3W,
    'Salario Mensual Neto $',
    c?.monthly_income ? mxn(c.monthly_income) : ''
  );
  curY += rowH + 4;

  // === SECCIÓN 2: CÓNYUGE ===
  drawSectionBand(curY, 'SECCIÓN 2 · CÓNYUGUE');
  curY += 16;
  const rowH2 = 21.5;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Nombre completo', c?.spouse_name);
  curY += rowH2;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Domicilio', c?.spouse_address);
  curY += rowH2;
  drawField(MARGIN_X + 2, curY, col2W, 'Teléfono', c?.spouse_phone);
  drawField(MARGIN_X + 2 + col2W + 10, curY, col2W, 'Correo electrónico', c?.spouse_email);
  curY += rowH2;
  drawField(MARGIN_X + 2, curY, col2W, 'Estado Civil', c?.spouse_marital_status);
  drawField(MARGIN_X + 2 + col2W + 10, curY, col2W, 'Ocupación', c?.spouse_occupation);
  curY += rowH2;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Nombre de la empresa', c?.spouse_company);
  curY += rowH2;
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Domicilio del trabajo', c?.spouse_work_address);
  curY += rowH2;
  drawField(MARGIN_X + 2, curY, col3W, 'Teléfono', c?.spouse_work_phone);
  drawField(MARGIN_X + 2 + col3W + 10, curY, col3W, 'Puesto', c?.spouse_position);
  drawField(MARGIN_X + 2 + (col3W + 10) * 2, curY, col3W, 'Salario Mensual Neto $', c?.spouse_income);
  curY += rowH2 + 4;

  // === SECCIÓN 3: REFERENCIAS PERSONALES / FAMILIARES ===
  drawSectionBand(curY, 'SECCIÓN 3 · REFERENCIAS PERSONALES / FAMILIARES');
  curY += 16;

  // Cada referencia: Fila 1 (Nombre completo), Fila 2 (Domicilio), Fila 3 (Teléfono | Parentesco)
  personalRefs.forEach((refItem, idx) => {
    const boxTop = curY;
    const boxH = 44;
    rect(MARGIN_X, boxTop, CONTENT_W, boxH, undefined, '#CBD5E1', 0.55);
    textAt(MARGIN_X + 6, boxTop + 11.5, `${idx + 1}.`, { font: 'F2', size: 8.5, color: '#1E293B' });

    const innerX = MARGIN_X + 18;
    const innerW = CONTENT_W - 24;
    // Nombre completo
    drawField(innerX, boxTop + 1, innerW, 'Nombre completo', refItem.name);
    // Domicilio | Teléfono | Parentesco en disposición ultra limpia o 2 filas compactas
    const halfLeft = innerW * 0.52;
    const midTel = innerW * 0.24;
    const rightRel = innerW - halfLeft - midTel - 16;
    drawField(innerX, boxTop + 21.5, halfLeft, 'Domicilio', refItem.address);
    drawField(innerX + halfLeft + 8, boxTop + 21.5, midTel, 'Teléfono', refItem.phone);
    drawField(innerX + halfLeft + midTel + 16, boxTop + 21.5, rightRel, 'Parentesco', refItem.relation);

    curY += boxH + 3.5;
  });

  // Arrendamiento
  drawField(MARGIN_X + 2, curY, CONTENT_W - 4, 'Arrendador (en caso de rentar casa)', rental.landlord_name);
  curY += 21.5;
  const rentText = rental.rent_years ? `${rental.rent_years} años` : '';
  drawField(MARGIN_X + 2, curY, col3W, 'Tiempo de renta (años)', rentText);
  if (!rental.rent_years) {
    textAt(MARGIN_X + col3W - 22, curY + 10.5, 'años', { font: 'F1', size: 8.2, color: '#64748B' });
  }
  drawField(MARGIN_X + 2 + col3W + 10, curY, col3W, 'Monto de renta $', rental.rent_amount);
  drawField(MARGIN_X + 2 + (col3W + 10) * 2, curY, col3W, 'Tel. Arrendador', rental.landlord_phone);
  curY += 25;

  // === SECCIÓN 4: REFERENCIAS COMERCIALES ===
  drawSectionBand(curY, 'SECCIÓN 4 · REFERENCIAS COMERCIALES');
  curY += 16;

  const comCardW = (CONTENT_W - 10) / 2;
  const comCardH = 66;
  commercialRefs.forEach((cref, idx) => {
    const cx = MARGIN_X + idx * (comCardW + 10);
    rect(cx, curY, comCardW, comCardH, undefined, '#CBD5E1', 0.55);
    textAt(cx + 6, curY + 11.5, `${idx + 1}.`, { font: 'F2', size: 8.5, color: '#1E293B' });
    drawField(cx + 18, curY + 1, comCardW - 24, 'Empresa', cref.company);

    const c3W = (comCardW - 22) / 3;
    drawField(cx + 6, curY + 22, c3W, 'Tiempo cliente', cref.client_time);
    drawField(cx + 6 + c3W + 5, curY + 22, c3W, '¿Cta Activa? (Sí/No)', cref.active_account);
    drawField(cx + 6 + (c3W + 5) * 2, curY + 22, c3W, 'Cta Saldada (Sí/No)', cref.paid_account);
    drawField(cx + 6, curY + 43, comCardW - 12, 'Monto de crédito autorizado $', cref.authorized_amount);
  });
  curY += comCardH + 14;

  // === CIERRE Y PIE ===
  const sigTop = Math.max(curY + 4, 728);
  const sigHalf = 105;
  line(PAGE_W / 2 - sigHalf, sigTop, PAGE_W / 2 + sigHalf, sigTop, 0.9, '#1E293B');
  textAt(PAGE_W / 2 - 12, sigTop + 10.5, 'Firma', { font: 'F2', size: 8.8, color: '#1E293B' });

  const noteTop = sigTop + 18;
  rect(MARGIN_X, noteTop, CONTENT_W, 24, '#F8FAFC', '#CBD5E1', 0.55);
  textAt(
    MARGIN_X + 26,
    noteTop + 14.5,
    'Nota: Adjuntar INE del solicitante y cónyuge, comprobante de domicilio reciente (máximo 3 meses) y comprobante de ingresos.',
    { font: 'F3', size: 7.5, color: '#1E293B' }
  );

  // Construir objetos PDF 1.4 válidos (sin dependencias ni imágenes)
  const streamContent = ops.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>\nendobj\n',
    `7 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  let body = '';
  const offsets: number[] = [0];
  let cursor = header.length;

  for (const obj of objects) {
    offsets.push(cursor);
    body += obj;
    cursor += obj.length;
  }

  const xrefStart = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  const fullStr = header + body + xref + trailer;
  const bytes = new Uint8Array(new ArrayBuffer(fullStr.length));
  for (let i = 0; i < fullStr.length; i += 1) {
    bytes[i] = fullStr.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function downloadCreditApplicationPdf(
  customer?: CustomerRecord | null,
  settings?: Partial<BusinessSettings> | null,
  blank = false
): void {
  const bytes = buildCreditApplicationPdfBytes(customer, settings, blank);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const fileName = blank || !customer?.id
    ? 'solicitud-credito-en-blanco.pdf'
    : `solicitud-credito-${customer.id}.pdf`;

  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
