import type { ProductRecord, QuoteRecord, SaleDetail, SaleSummary } from '@lib/types';
import { day, formatFolio, mxn } from './format';

export function buildWhatsAppUrl(phone: string | null | undefined, message: string, prefix = '52'): string | null {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.length === 10 ? `${prefix}${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function formatQuoteWhatsApp(quote: QuoteRecord, businessName: string): string {
  const lines = quote.items.map((i) => `• ${i.qty}× ${i.name}`);
  return [
    `Hola ${quote.customer ?? ''}, te compartimos tu cotización #${String(quote.id).padStart(3, '0')} de *${businessName}*:`,
    '',
    ...lines,
    '',
    `💵 *Precio de contado:* ${mxn(quote.total_cash)}`,
    `💳 *Precio a crédito:* ${mxn(quote.total_credit)}`,
    `📅 *Vigencia:* hasta el ${day(quote.valid_until)}`,
    '',
    'Quedamos a tus órdenes para programar tu compra o resolver cualquier duda.',
  ].join('\n');
}

export function formatSaleWhatsApp(sale: SaleDetail, businessName: string): string {
  const items = sale.items.map((i) => `• ${i.qty}× ${i.name}`);
  return [
    `Hola ${sale.customer ?? ''}, resumen de tu compra #${formatFolio(sale.id)} en *${businessName}*:`,
    '',
    ...items,
    '',
    `Total: ${mxn(sale.total)}`,
    `Pagado a la fecha: ${mxn(sale.paid)}`,
    `Saldo pendiente: *${mxn(sale.balance)}*`,
    sale.overdue > 0 ? `⚠️ Saldo vencido: ${mxn(sale.overdue)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatOverdueWhatsApp(sale: SaleSummary, businessName: string): string {
  const days = sale.days_overdue ?? 0;
  const late = sale.late_fee ?? 0;
  return [
    `Hola ${sale.customer ?? ''}, te saludamos de *${businessName}*.`,
    days > 0
      ? `Te recordamos amablemente que tu cuenta folio *#${formatFolio(sale.id)}* tiene *${days} días de atraso* con un monto vencido de *${mxn(sale.overdue)}* (saldo total: ${mxn(sale.balance)}).`
      : `Te recordamos amablemente que tu cuenta folio *#${formatFolio(sale.id)}* presenta un saldo vencido de *${mxn(sale.overdue)}* (saldo total: ${mxn(sale.balance)}).`,
    late > 0 && !sale.late_fee_condoned ? `⚠️ Moratorio acumulado al día: *${mxn(late)}*.` : '',
    sale.promised_date ? `📅 Promesa registrada: ${day(sale.promised_date)}${sale.promised_amount ? ` por ${mxn(sale.promised_amount)}` : ''}.` : '',
    'Agradecemos tu pago o confirmación de fecha por este medio. ¡Muchas gracias!',
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatStatementWhatsApp(sale: SaleSummary | SaleDetail, businessName: string): string {
  const late = sale.late_fee ?? 0;
  return [
    `📋 *Estado de cuenta — ${businessName}*`,
    `Cliente: ${sale.customer ?? 'Cliente'} · Folio *#${formatFolio(sale.id)}*`,
    `Modalidad: ${sale.type === 'apartado' ? 'Apartado' : sale.type === 'credito' ? 'Crédito' : 'Contado'}`,
    `Total: ${mxn(sale.total)}`,
    `Pagado: ${mxn(sale.paid)}`,
    `Saldo pendiente: *${mxn(sale.balance)}*`,
    sale.overdue > 0 ? `Vencido: ${mxn(sale.overdue)}${sale.days_overdue ? ` (${sale.days_overdue} días)` : ''}` : '',
    late > 0 && !sale.late_fee_condoned ? `Moratorio estimado: ${mxn(late)}` : '',
    sale.apartado_expires_at && sale.status === 'apartado' ? `Vigencia apartado: ${day(sale.apartado_expires_at)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatProductWhatsApp(product: ProductRecord, businessName: string): string {
  const dims =
    product.width_cm && product.height_cm && product.depth_cm
      ? `${product.width_cm} × ${product.height_cm} × ${product.depth_cm} cm`
      : product.size ?? 'Estándar';
  return [
    `🪑 *${product.name}* (${product.sku}) — *${businessName}*`,
    product.material ? `Material: ${product.material}` : '',
    `Medidas: ${dims}`,
    `Contado: ${mxn(product.price_cash)} | Crédito: ${mxn(product.price_credit)}`,
    `Disponibilidad: ${product.available > 0 ? `${product.available} en existencia` : 'Sobre pedido'}`,
  ]
    .filter(Boolean)
    .join('\n');
}
