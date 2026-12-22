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
  return [
    `Hola ${sale.customer ?? ''}, te saludamos de *${businessName}*.`,
    `Te recordamos amablemente que tu cuenta folio *#${formatFolio(sale.id)}* presenta un saldo vencido de *${mxn(sale.overdue)}* (saldo total: ${mxn(sale.balance)}).`,
    'Agradecemos tu pago o confirmación por este medio. ¡Muchas gracias!',
  ].join('\n');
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
