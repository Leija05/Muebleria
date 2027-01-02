import type { BusinessSettings, PurchaseRecord, QuoteRecord, SaleDetail, SupplierRecord } from '@lib/types';
import { BUSINESS } from '../../business';
import { day, formatFolio, mxn } from '@lib/utils/format';
import { encodeQrMatrix } from '@lib/utils/qrMatrix';

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 36;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 540 pt

function toWinAnsiHex(raw: string): string {
  const normalized = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, '-')
    .trim();
  let hex = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code >= 0x20 && code <= 0xff) {
      hex += code.toString(16).padStart(2, '0');
    } else if (code === 0x20ac) {
      hex += '80';
    } else {
      hex += '20';
    }
  }
  return `<${hex}>`;
}

function rgbStroke(hex: string): string {
  const c = hex.replace('#', '');
  return `${(parseInt(c.slice(0, 2), 16) / 255).toFixed(3)} ${(parseInt(c.slice(2, 4), 16) / 255).toFixed(3)} ${(parseInt(c.slice(4, 6), 16) / 255).toFixed(3)} RG`;
}

function rgbFill(hex: string): string {
  const c = hex.replace('#', '');
  return `${(parseInt(c.slice(0, 2), 16) / 255).toFixed(3)} ${(parseInt(c.slice(2, 4), 16) / 255).toFixed(3)} ${(parseInt(c.slice(4, 6), 16) / 255).toFixed(3)} rg`;
}

function wrapText(raw: string, maxPt: number, fontSize: number): string[] {
  const words = String(raw || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const maxChars = Math.max(12, Math.floor(maxPt / (fontSize * 0.51)));
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function buildSinglePagePdf(ops: string[]): Uint8Array<ArrayBuffer> {
  const streamContent = ops.join('\n');
  const objects = [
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

class PdfPainter {
  ops: string[] = [];
  py = (topPt: number) => (PAGE_H - topPt).toFixed(2);

  line(x1: number, top1: number, x2: number, top2: number, width = 0.65, color = '#CBD5E1') {
    this.ops.push(`${width.toFixed(2)} w ${rgbStroke(color)} ${x1.toFixed(2)} ${this.py(top1)} m ${x2.toFixed(2)} ${this.py(top2)} l S`);
  }

  rect(x: number, top: number, w: number, h: number, fill?: string, stroke?: string, lineWidth = 0.6) {
    const bottom = PAGE_H - (top + h);
    if (fill) this.ops.push(`${rgbFill(fill)} ${x.toFixed(2)} ${bottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    if (stroke) this.ops.push(`${lineWidth.toFixed(2)} w ${rgbStroke(stroke)} ${x.toFixed(2)} ${bottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
  }

  text(x: number, topBaseline: number, txt: string, size = 9, bold = false, color = '#0F172A', italic = false) {
    if (!txt) return;
    const font = italic ? 'F3' : bold ? 'F2' : 'F1';
    this.ops.push(`BT /${font} ${size.toFixed(1)} Tf ${rgbFill(color)} 1 0 0 1 ${x.toFixed(2)} ${this.py(topBaseline)} Tm ${toWinAnsiHex(txt)} Tj ET`);
  }

  drawQr(payload: string, x: number, top: number, boxSize = 54) {
    const matrix = encodeQrMatrix(payload);
    const n = matrix.length;
    const mod = boxSize / n;
    this.rect(x - 3, top - 3, boxSize + 6, boxSize + 6, '#FFFFFF', '#E2E8F0', 0.6);
    this.ops.push(rgbFill('#0F172A'));
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (!matrix[r]?.[c]) continue;
        const rx = x + c * mod;
        const ry = PAGE_H - (top + (r + 1) * mod);
        this.ops.push(`${rx.toFixed(2)} ${ry.toFixed(2)} ${mod.toFixed(2)} ${mod.toFixed(2)} re f`);
      }
    }
  }

  drawHeader(bizName: string, bizSub: string, docTitle: string, folioStr: string, dateStr: string, qrPayload: string) {
    this.rect(MARGIN_X, 28, CONTENT_W, 74, '#F8FAFC', '#1E293B', 1.0);
    this.rect(MARGIN_X + 10, 39, 44, 44, '#1E293B');
    this.text(MARGIN_X + 20, 67, 'NF', 18, true, '#E6AF62');
    this.text(MARGIN_X + 64, 52, bizName.toUpperCase(), 13, true, '#0F172A');
    this.text(MARGIN_X + 64, 65, bizSub, 8, false, '#475569');
    this.text(MARGIN_X + 64, 83, docTitle.toUpperCase(), 11, true, '#B4532A');
    this.text(PAGE_W - MARGIN_X - 140, 52, `Folio ${folioStr}`, 10, true, '#0F172A');
    this.text(PAGE_W - MARGIN_X - 140, 65, `Fecha: ${dateStr}`, 8, false, '#475569');
    this.drawQr(qrPayload, PAGE_W - MARGIN_X - 64, 37, 50);
  }
}

export function buildSaleDocumentPdfBytes(
  sale: SaleDetail,
  docType: string,
  settings?: Partial<BusinessSettings> | null
): Uint8Array<ArrayBuffer> {
  const p = new PdfPainter();
  const biz = {
    name: settings?.name ?? BUSINESS.name,
    legalName: settings?.legalName ?? BUSINESS.legalName,
    address: settings?.address ?? BUSINESS.address,
    city: settings?.city ?? BUSINESS.city,
    phone: settings?.phone ?? BUSINESS.phone,
    lateInterest: settings?.lateInterest ?? BUSINESS.lateInterest,
    creditTerms: settings?.creditTerms ?? BUSINESS.creditTerms,
    warranty: settings?.warranty ?? BUSINESS.warranty,
    privacy: settings?.privacy ?? BUSINESS.privacy,
  };
  const folioStr = `#${formatFolio(sale.id)}`;
  const receipt = sale.payments.find((pay) => `recibo-${pay.id}` === docType && !pay.voided);
  const titleMap: Record<string, string> = {
    nota: 'Nota de Venta y Remisión',
    contrato: 'Contrato de Venta a Crédito',
    pagare: 'Pagaré Mercantil',
    garantia: 'Póliza de Garantía',
    privacidad: 'Aviso de Privacidad',
  };
  const docTitle = receipt ? `Recibo de Abono #${receipt.id}` : titleMap[docType] ?? 'Comprobante Comercial';
  const qrPayload = `NF|V:${sale.id}|D:${docType}|T:${sale.total.toFixed(2)}|F:${sale.day}`;
  p.drawHeader(biz.name, `${biz.address}, ${biz.city} · Tel. ${biz.phone}`, docTitle, folioStr, day(sale.created_at), qrPayload);

  let y = 116;
  const cust = sale.customerData;
  const custAddr = cust ? [cust.address, cust.neighborhood, cust.city].filter(Boolean).join(', ') : '';

  p.rect(MARGIN_X, y, CONTENT_W, 54, '#FFFFFF', '#CBD5E1', 0.7);
  p.text(MARGIN_X + 10, y + 14, `CLIENTE: ${cust?.name ?? sale.customer ?? 'Público en General'}`, 9.5, true);
  p.text(MARGIN_X + 10, y + 28, `Teléfono: ${cust?.phone ?? sale.phone ?? '—'}`, 8.5);
  p.text(MARGIN_X + 10, y + 41, `Domicilio: ${custAddr || 'Mostrador'}`, 8.5);
  p.text(MARGIN_X + 350, y + 14, `Modalidad: ${sale.type.toUpperCase()}`, 8.5, true, '#B4532A');
  p.text(MARGIN_X + 350, y + 28, `Total operación: ${mxn(sale.total)}`, 8.5, true);
  p.text(MARGIN_X + 350, y + 41, `Pagado: ${mxn(sale.paid)}  ·  Saldo: ${mxn(sale.balance)}`, 8.5);
  y += 66;

  if (receipt) {
    const before = receipt.balance_before ?? Math.max(0, sale.total - sale.paid + receipt.amount);
    const after = receipt.balance_after ?? Math.max(0, before - receipt.amount);
    p.rect(MARGIN_X, y, CONTENT_W, 110, '#F8FAFC', '#1E293B', 0.8);
    p.text(MARGIN_X + 14, y + 22, `RECIBO DE PAGO FOLIO #${receipt.id}`, 11, true);
    p.text(MARGIN_X + 14, y + 42, `Importe recibido: ${mxn(receipt.amount)} MXN`, 13, true, '#15803D');
    p.text(MARGIN_X + 14, y + 60, `Concepto: ${receipt.concept} · Forma de pago: ${receipt.method.toUpperCase()}`, 9);
    p.text(MARGIN_X + 14, y + 76, `Saldo anterior: ${mxn(before)}   |   Saldo actual después del abono: ${mxn(after)}`, 9, true);
    p.text(MARGIN_X + 14, y + 94, `Capturado por: ${receipt.user_name ?? 'Caja'} el ${day(receipt.day)}`, 8, false, '#475569');
    y += 126;
  } else if (docType === 'pagare') {
    const principal = Math.max(0, sale.total - sale.down_payment);
    p.rect(MARGIN_X, y, CONTENT_W, 128, '#FFFDF9', '#1E293B', 0.8);
    p.text(MARGIN_X + 12, y + 18, `BUENO POR: ${mxn(principal)} MXN`, 11, true, '#B4532A');
    const legal = `Por este PAGARE prometo incondicionalmente pagar a la orden de ${biz.legalName} en ${biz.city} la cantidad de ${mxn(principal)} mediante ${sale.num_payments ?? 1} parcialidades de frecuencia ${sale.frequency ?? 'quincenal'}. Interés moratorio aplicable: ${biz.lateInterest}.`;
    const wrapped = wrapText(legal, CONTENT_W - 24, 9);
    wrapped.forEach((lineTxt, idx) => p.text(MARGIN_X + 12, y + 36 + idx * 14, lineTxt, 9));
    y += 140;
  } else if (docType === 'garantia' || docType === 'privacidad') {
    const bodyTxt = docType === 'garantia' ? biz.warranty : biz.privacy;
    p.rect(MARGIN_X, y, CONTENT_W, 110, '#F8FAFC', '#CBD5E1', 0.7);
    p.text(MARGIN_X + 12, y + 18, docType === 'garantia' ? 'COBERTURA DE GARANTIA' : 'AVISO DE PRIVACIDAD', 10, true);
    wrapText(bodyTxt, CONTENT_W - 24, 9).forEach((ln, idx) => p.text(MARGIN_X + 12, y + 36 + idx * 14, ln, 9));
    y += 124;
  }

  if (sale.items.length > 0 && !receipt) {
    p.rect(MARGIN_X, y, CONTENT_W, 18, '#1E293B');
    p.text(MARGIN_X + 8, y + 13, 'CANT.', 8, true, '#FFFFFF');
    p.text(MARGIN_X + 52, y + 13, 'SKU / ARTICULO', 8, true, '#FFFFFF');
    p.text(MARGIN_X + 380, y + 13, 'P. UNITARIO', 8, true, '#FFFFFF');
    p.text(MARGIN_X + 465, y + 13, 'IMPORTE', 8, true, '#FFFFFF');
    y += 18;
    for (const item of sale.items.slice(0, 14)) {
      p.rect(MARGIN_X, y, CONTENT_W, 18, '#FFFFFF', '#E2E8F0', 0.5);
      p.text(MARGIN_X + 10, y + 13, String(item.qty), 8.5, true);
      p.text(MARGIN_X + 52, y + 13, `${item.sku} · ${item.name}`.slice(0, 56), 8.5);
      p.text(MARGIN_X + 380, y + 13, mxn(item.unit_price), 8.5);
      p.text(MARGIN_X + 465, y + 13, mxn(item.qty * item.unit_price), 8.5, true);
      y += 18;
    }
    y += 10;
  }

  if (sale.installments.length > 0 && (docType === 'contrato' || docType === 'pagare')) {
    p.text(MARGIN_X, y + 10, 'CALENDARIO DE PARCIALIDADES', 9, true, '#1E293B');
    y += 16;
    const cols = 3;
    const colW = CONTENT_W / cols;
    const showList = sale.installments.slice(0, 24);
    showList.forEach((inst, idx) => {
      const colIdx = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      const rx = MARGIN_X + colIdx * colW;
      const ry = y + rowIdx * 16;
      p.rect(rx, ry, colW - 4, 14, '#F8FAFC', '#E2E8F0', 0.4);
      p.text(rx + 6, ry + 10, `#${inst.number} · ${day(inst.due_date)} · ${mxn(inst.amount)}`, 7.5);
    });
    y += Math.ceil(showList.length / cols) * 16 + 14;
  }

  const signY = Math.max(y + 44, PAGE_H - 96);
  p.line(MARGIN_X + 20, signY, MARGIN_X + 220, signY, 0.8, '#475569');
  p.text(MARGIN_X + 70, signY + 13, 'Firma del Cliente', 8.5, false, '#475569');
  p.line(PAGE_W - MARGIN_X - 220, signY, PAGE_W - MARGIN_X - 20, signY, 0.8, '#475569');
  p.text(PAGE_W - MARGIN_X - 180, signY + 13, `Por ${biz.name}`, 8.5, false, '#475569');
  p.text(MARGIN_X, PAGE_H - 28, `${biz.legalName} · Documento vectorial generado por el sistema comercial`, 7.5, false, '#64748B', true);

  return buildSinglePagePdf(p.ops);
}

export function buildQuotePdfBytes(quote: QuoteRecord, settings?: Partial<BusinessSettings> | null): Uint8Array<ArrayBuffer> {
  const p = new PdfPainter();
  const biz = {
    name: settings?.name ?? BUSINESS.name,
    legalName: settings?.legalName ?? BUSINESS.legalName,
    address: settings?.address ?? BUSINESS.address,
    city: settings?.city ?? BUSINESS.city,
    phone: settings?.phone ?? BUSINESS.phone,
  };
  const folio = `#${String(quote.id).padStart(3, '0')}`;
  p.drawHeader(biz.name, `${biz.address}, ${biz.city} · Tel. ${biz.phone}`, 'Cotización Comercial', folio, day(quote.created_at), `NF|Q:${quote.id}|C:${quote.total_cash.toFixed(2)}|V:${quote.valid_until}`);

  let y = 120;
  p.rect(MARGIN_X, y, CONTENT_W, 44, '#F8FAFC', '#CBD5E1', 0.7);
  p.text(MARGIN_X + 10, y + 16, `Cliente: ${quote.customer ?? 'Cliente'}`, 9.5, true);
  p.text(MARGIN_X + 10, y + 31, `Atendió: ${quote.seller ?? 'Asesor de ventas'}`, 8.5);
  p.text(MARGIN_X + 340, y + 16, `Vigencia hasta: ${day(quote.valid_until)}`, 9, true, '#B4532A');
  p.text(MARGIN_X + 340, y + 31, `Contado: ${mxn(quote.total_cash)}  |  Crédito: ${mxn(quote.total_credit)}`, 8.5, true);
  y += 58;

  p.rect(MARGIN_X, y, CONTENT_W, 18, '#1E293B');
  p.text(MARGIN_X + 8, y + 13, 'CANT.', 8, true, '#FFFFFF');
  p.text(MARGIN_X + 52, y + 13, 'SKU / MUEBLE', 8, true, '#FFFFFF');
  p.text(MARGIN_X + 360, y + 13, 'CONTADO', 8, true, '#FFFFFF');
  p.text(MARGIN_X + 455, y + 13, 'CREDITO', 8, true, '#FFFFFF');
  y += 18;
  for (const it of quote.items.slice(0, 18)) {
    p.rect(MARGIN_X, y, CONTENT_W, 18, '#FFFFFF', '#E2E8F0', 0.5);
    p.text(MARGIN_X + 12, y + 13, String(it.qty), 8.5, true);
    p.text(MARGIN_X + 52, y + 13, `${it.sku} · ${it.name}`.slice(0, 52), 8.5);
    p.text(MARGIN_X + 360, y + 13, mxn(it.price_cash * it.qty), 8.5);
    p.text(MARGIN_X + 455, y + 13, mxn(it.price_credit * it.qty), 8.5, true);
    y += 18;
  }

  p.rect(MARGIN_X, y + 12, CONTENT_W, 42, '#FFFDF9', '#1E293B', 0.8);
  p.text(MARGIN_X + 14, y + 30, `TOTAL CONTADO: ${mxn(quote.total_cash)} MXN`, 10, true, '#15803D');
  p.text(MARGIN_X + 275, y + 30, `TOTAL A CREDITO: ${mxn(quote.total_credit)} MXN`, 10, true, '#B4532A');
  p.text(MARGIN_X + 14, y + 45, 'Precios sujetos a disponibilidad hasta la fecha de vigencia indicada.', 8, false, '#475569', true);

  return buildSinglePagePdf(p.ops);
}

function triggerBytesDownload(bytes: Uint8Array<ArrayBuffer>, fileName: string): void {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadSaleDocumentPdf(sale: SaleDetail, docType: string, settings?: Partial<BusinessSettings> | null): void {
  const bytes = buildSaleDocumentPdfBytes(sale, docType, settings);
  triggerBytesDownload(bytes, `venta-${formatFolio(sale.id)}-${docType}.pdf`);
}

export function downloadQuotePdf(quote: QuoteRecord, settings?: Partial<BusinessSettings> | null): void {
  const bytes = buildQuotePdfBytes(quote, settings);
  triggerBytesDownload(bytes, `cotizacion-${String(quote.id).padStart(3, '0')}.pdf`);
}

export function buildPurchaseOrderPdfBytes(
  purchase: PurchaseRecord,
  supplier?: SupplierRecord | null,
  settings?: Partial<BusinessSettings> | null
): Uint8Array<ArrayBuffer> {
  const p = new PdfPainter();
  const biz = {
    name: settings?.name ?? BUSINESS.name,
    address: settings?.address ?? BUSINESS.address,
    city: settings?.city ?? BUSINESS.city,
    phone: settings?.phone ?? BUSINESS.phone,
  };
  const poFolio = `OC-${String(purchase.id).padStart(3, '0')}`;
  p.drawHeader(
    biz.name,
    `${biz.address} · ${biz.city} · Tel. ${biz.phone}`,
    'Orden de compra a proveedor',
    `#${poFolio}`,
    day(purchase.created_at),
    `NF-PO-${purchase.id}`
  );

  let y = 114;
  p.rect(MARGIN_X, y, CONTENT_W, 50, '#F8FAFC', '#CBD5E1', 0.7);
  p.text(MARGIN_X + 10, y + 16, `Proveedor: ${supplier?.name ?? purchase.supplier ?? 'Proveedor'}`, 10, true);
  p.text(
    MARGIN_X + 10,
    y + 30,
    `Tel: ${supplier?.phone ?? '—'} · RFC: ${supplier?.rfc ?? '—'}`,
    8.5
  );
  p.text(
    MARGIN_X + 10,
    y + 42,
    `Entrega esperada: ${purchase.expected_date ? day(purchase.expected_date) : 'Por confirmar'} · Vence CPP: ${purchase.due_date ? day(purchase.due_date) : 'Contado'}`,
    8.5,
    true,
    '#B4532A'
  );
  y += 64;

  p.rect(MARGIN_X, y, CONTENT_W, 18, '#1E293B');
  p.text(MARGIN_X + 8, y + 13, 'CANT.', 8, true, '#FFFFFF');
  p.text(MARGIN_X + 52, y + 13, 'ARTÍCULO', 8, true, '#FFFFFF');
  p.text(MARGIN_X + 355, y + 13, 'COSTO UNIT.', 8, true, '#FFFFFF');
  p.text(MARGIN_X + 465, y + 13, 'IMPORTE', 8, true, '#FFFFFF');
  y += 18;
  for (const it of (purchase.items ?? []).slice(0, 18)) {
    p.rect(MARGIN_X, y, CONTENT_W, 18, '#FFFFFF', '#E2E8F0', 0.5);
    p.text(MARGIN_X + 12, y + 13, String(it.qty), 8.5, true);
    p.text(MARGIN_X + 52, y + 13, String(it.name || `Producto #${it.product_id}`).slice(0, 50), 8.5);
    p.text(MARGIN_X + 355, y + 13, mxn(it.cost), 8.5);
    p.text(MARGIN_X + 465, y + 13, mxn(it.cost * it.qty), 8.5, true);
    y += 18;
  }

  y += 12;
  const owed = Math.max(0, purchase.total - purchase.paid);
  p.rect(MARGIN_X, y, CONTENT_W, 46, '#FFFDF9', '#1E293B', 0.8);
  p.text(MARGIN_X + 14, y + 19, `TOTAL DEL PEDIDO: ${mxn(purchase.total)} MXN`, 10.5, true, '#1E293B');
  p.text(MARGIN_X + 14, y + 35, `Pagado: ${mxn(purchase.paid)}  ·  Saldo CPP pendiente: ${mxn(owed)}`, 8.8, true, '#B4532A');
  if (purchase.notes) {
    p.text(MARGIN_X, y + 64, `Notas: ${purchase.notes.slice(0, 95)}`, 8.2, false, '#475569', true);
  }
  return buildSinglePagePdf(p.ops);
}

export function downloadPurchaseOrderPdf(
  purchase: PurchaseRecord,
  supplier?: SupplierRecord | null,
  settings?: Partial<BusinessSettings> | null
): void {
  const bytes = buildPurchaseOrderPdfBytes(purchase, supplier, settings);
  triggerBytesDownload(bytes, `orden-compra-${String(purchase.id).padStart(3, '0')}.pdf`);
}
